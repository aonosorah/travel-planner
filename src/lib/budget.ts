import { supabase } from './supabase';
import type { PublicProfile } from './friends';

export const currencies = ['BRL','USD','EUR','KRW','JPY','GBP','CAD','AUD','CHF'] as const;
export const categories = ['transport','accommodation','food','activities','shopping','other'] as const;
export type Currency = typeof currencies[number];
export type Category = typeof categories[number];
export type Expense = { id: string; trip_id: string; title: string; category: Category; currency: Currency; planned_minor: number; actual_minor: number; created_at: string };
export type SharedExpense = Expense & { created_by: string | null; paid_by: string | null };
export type Share = { expense_id: string; user_id: string | null; planned_minor: number; actual_minor: number };
export type ExpenseForm = { title: string; category: Category; currency: Currency; planned: string; actual: string };

const fields = 'id,trip_id,title,category,currency,planned_minor,actual_minor,created_at';
function client() {
  if (!supabase) throw new Error('Connect Supabase first.');
  return supabase;
}

export const scale = (currency: Currency) => currency === 'KRW' || currency === 'JPY' ? 1 : 100;
export function parseMinor(value: string, currency: Currency) {
  const text = value.trim();
  if (!text) return 0;
  const pattern = scale(currency) === 1 ? /^\d+$/ : /^\d+([.,]\d{1,2})?$/;
  if (!pattern.test(text)) throw new Error(scale(currency) === 1 ? 'Enter a whole-number amount for this currency.' : 'Enter an amount without thousands separators (e.g. 120.50).');
  const normalized = text.replace(',', '.').split('.');
  const amount = Number(normalized[0]) * scale(currency) + (scale(currency) === 100 ? Number((normalized[1] ?? '').padEnd(2,'0')) : 0);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 10000000000) throw new Error('Amount is outside the supported range.');
  return amount;
}
export function formatMoney(value: number, currency: Currency) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(value / scale(currency));
}
export function inputAmount(value: number, currency: Currency) {
  return (value / scale(currency)).toFixed(scale(currency) === 1 ? 0 : 2);
}
function normalize(form: ExpenseForm) {
  const title = form.title.trim();
  if (!title || title.length > 100) throw new Error('Enter an expense title (1–100 characters).');
  const planned_minor = parseMinor(form.planned, form.currency);
  const actual_minor = parseMinor(form.actual, form.currency);
  if (!planned_minor && !actual_minor) throw new Error('Enter a planned or actual amount.');
  return { title, category: form.category, currency: form.currency, planned_minor, actual_minor };
}

export async function loadBudget(tripId: string, userId: string) {
  const db = client();
  const result = await db.from('trips').select('id,owner_id,destination').eq('id', tripId).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) return null;
  const trip = result.data;
  const isOwner = trip.owner_id === userId;
  const members = await db.from('trip_members').select('user_id').eq('trip_id', tripId);
  if (members.error) throw members.error;
  const participantIds = [trip.owner_id, ...(members.data ?? []).map(m => m.user_id)].filter((id, i, a) => a.indexOf(id) === i);
  if (!isOwner && !participantIds.includes(userId)) return null;
  const [personal, shared, shares] = await Promise.all([
    db.from('trip_personal_expenses').select(fields).eq('trip_id', tripId).eq('user_id',userId).order('created_at',{ascending:false}),
    db.from('trip_shared_expenses').select(fields+',created_by,paid_by').eq('trip_id',tripId).order('created_at',{ascending:false}),
    db.from('trip_expense_shares').select('expense_id,user_id,planned_minor,actual_minor').eq('trip_id',tripId),
  ]);
  for (const r of [personal,shared,shares]) if (r.error) throw r.error;
  const sharedRows = (shared.data ?? []) as unknown as SharedExpense[];
  const shareRows = (shares.data ?? []) as Share[];
  const ids = [...new Set([...participantIds,...sharedRows.flatMap(e=>[e.created_by,e.paid_by].filter((x): x is string => !!x)),...shareRows.map(s=>s.user_id).filter((x): x is string => !!x)])];
  const people = new Map<string, PublicProfile>();
  for (let i=0; i<ids.length; i+=50) {
    const r=await db.from('profiles').select('id,username,display_name').in('id',ids.slice(i,i+50));
    if (r.error) throw r.error;
    for (const person of r.data??[]) people.set(person.id,person);
  }
  return { trip,isOwner,participantIds,people,personal:(personal.data??[]) as Expense[],shared:sharedRows,shares:shareRows };
}
export type BudgetData = NonNullable<Awaited<ReturnType<typeof loadBudget>>>;

export async function savePersonal(tripId:string,userId:string,form:ExpenseForm,id:string|null) {
  const db=client();
  const values=normalize(form);
  const result=id ? await db.from('trip_personal_expenses').update(values).eq('id',id).eq('trip_id',tripId).eq('user_id',userId).select('id').single()
    : await db.from('trip_personal_expenses').insert({...values,trip_id:tripId,user_id:userId});
  if(result.error)throw result.error;
}
export async function saveShared(tripId:string,form:ExpenseForm,payer:string|null,participants:string[],id:string|null) {
  const value=normalize(form);
  const result=await client().rpc('save_shared_expense',{
    p_trip_id:tripId,p_title:value.title,p_category:value.category,p_currency:value.currency,
    p_planned_minor:value.planned_minor,p_actual_minor:value.actual_minor,
    p_paid_by:payer,p_participant_ids:participants,p_expense_id:id,
  });
  if(result.error)throw result.error;
}
export async function removeExpense(tripId:string,id:string,shared:boolean) {
  const result=await client().from(shared?'trip_shared_expenses':'trip_personal_expenses').delete().eq('trip_id',tripId).eq('id',id).select('id').single();
  if(result.error)throw result.error;
}

export function budgetTotals(data: BudgetData, userId:string) {
  const totals=new Map<Currency,{personalPlanned:number;personalActual:number;mySharePlanned:number;myShareActual:number;sharedPlanned:number;sharedActual:number;paidByMe:number}>();
  const get=(currency:Currency)=>{
    let value=totals.get(currency);
    if(!value){value={personalPlanned:0,personalActual:0,mySharePlanned:0,myShareActual:0,sharedPlanned:0,sharedActual:0,paidByMe:0};totals.set(currency,value);}
    return value;
  };
  for(const item of data.personal){const t=get(item.currency);t.personalPlanned+=item.planned_minor;t.personalActual+=item.actual_minor;}
  for(const item of data.shared){
    const t=get(item.currency);t.sharedPlanned+=item.planned_minor;t.sharedActual+=item.actual_minor;
    if(item.paid_by===userId)t.paidByMe+=item.actual_minor;
    const share=data.shares.find(s=>s.expense_id===item.id&&s.user_id===userId);
    if(share){t.mySharePlanned+=share.planned_minor;t.myShareActual+=share.actual_minor;}
  }
  return [...totals.entries()];
}

export function expenseDebts(data:BudgetData){
  const pairs=new Map<string,{from:string;to:string;currency:Currency;minor:number}>();
  for(const expense of data.shared){
    if(!expense.paid_by||expense.actual_minor<=0)continue;
    for(const share of data.shares.filter(s=>s.expense_id===expense.id)){
      if(!share.user_id||share.user_id===expense.paid_by||share.actual_minor<=0)continue;
      const [a,b]=[share.user_id,expense.paid_by].sort(),key=expense.currency+':'+a+':'+b;
      const row=pairs.get(key)??{from:a,to:b,currency:expense.currency,minor:0};
      row.minor+=share.user_id===a?share.actual_minor:-share.actual_minor;pairs.set(key,row);
    }
  }
  return [...pairs.values()].filter(x=>x.minor!==0).map(x=>x.minor>0?x:{...x,from:x.to,to:x.from,minor:-x.minor});
}
