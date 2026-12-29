import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../../components/ui';
import { expenseDebts, budgetTotals, categories, currencies, formatMoney, inputAmount, parseMinor, scale, loadBudget, removeExpense, savePersonal, saveShared, type BudgetData, type Currency, type Expense, type SharedExpense, type ExpenseForm } from '../../lib/budget';

const blank: ExpenseForm = { title:'', category:'other',currency:'BRL',planned:'',actual:'' };
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function errorText(cause:unknown) {
  return cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : 'Unable to load or save the budget.';
}
function Action({ label,onPress,disabled=false,danger=false,active=false,radio=false }: {label:string;onPress:()=>void;disabled?:boolean;danger?:boolean;active?:boolean;radio?:boolean}) {
  const {theme}=useTheme();
  return <Pressable accessibilityRole={radio?'radio':'button'} accessibilityState={radio?{checked:active,disabled}:{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({
    backgroundColor:active?theme.accent:theme.background,borderColor:active?theme.accent:theme.border,borderWidth:1,
    paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,opacity:(disabled||pressed)?0.6:1,
  })}><Text style={{fontSize:13,fontWeight:'700',color:active?theme.onAccent:danger?theme.danger:theme.ink}}>{label}</Text></Pressable>;
}
export default function BudgetRoute() {
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading) return <Screen><EmptyState title={tr("Loading your account")} description={tr("Please wait.")} /></Screen>;
  if(!session||typeof tripId!=='string'||!uuid.test(tripId)) return <Screen><EmptyState title={tr("Budget unavailable")} description={tr("Sign in and open a budget from your trips.")} /><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')} /></Screen>;
  return <Budget key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}

function Budget({tripId,userId}:{tripId:string;userId:string}) {
  const {t:tr}=useLocale();
  const {theme}=useTheme();
  const styles=useAppStyles();
  const [data,setData]=useState<BudgetData|null>(null);
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState(false);
  const [mode,setMode]=useState<'personal'|'shared'>('personal');
  const [form,setForm]=useState<ExpenseForm>(blank);
  const [editing,setEditing]=useState<string|null>(null);
  const [payer,setPayer]=useState<string|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [confirm,setConfirm]=useState<string|null>(null);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const generation=useRef(0), lock=useRef(false);
  const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh=useCallback(async()=>{
    const version=++generation.current;setLoading(true);
    try{const next=await loadBudget(tripId,userId);if(version===generation.current)setData(next);}
    catch(cause){if(version===generation.current){setData(null);setError(errorText(cause));}}
    finally{if(version===generation.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{generation.current++;};},[refresh]));
  const busy=loading||working;
  async function act(task:()=>Promise<void>,message:string,after?:()=>void){
    if(lock.current)return;lock.current=true;setWorking(true);setError('');setNotice('');setConfirm(null);
    try{await task();after?.();setNotice(message);await refresh();}
    catch(cause){setError(errorText(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  const name=(id:string|null)=>{
    if(!id)return 'Former participant';
    if(id===userId)return 'You';
    const p=data?.people.get(id);
    return p?.display_name||(p?.username?'@'+p.username:'Traveler');
  };
  function reset(){
    setEditing(null);setForm(blank);setPayer(null);setSelected(data?.participantIds??[]);
  }
  function changeMode(next:'personal'|'shared'){
    setMode(next);reset();
  }
  function save(){
    if(!data||busy)return;
    void act(()=>mode==='personal'?savePersonal(tripId,userId,form,editing):saveShared(tripId,form,payer,selected,editing),editing?'Expense updated.':'Expense saved.',reset);
  }
  function edit(item:Expense,shared:boolean){
    setMode(shared?'shared':'personal');setEditing(item.id);
    setForm({title:item.title,category:item.category,currency:item.currency,planned:inputAmount(item.planned_minor,item.currency),actual:inputAmount(item.actual_minor,item.currency)});
    if(shared){
      const original=item as SharedExpense;
      setPayer(original.paid_by&&data?.participantIds.includes(original.paid_by)?original.paid_by:null);
      setSelected(data?.shares.filter(s=>s.expense_id===item.id&&s.user_id&&data.participantIds.includes(s.user_id)).map(s=>s.user_id as string)??[]);
    }
    scrollRef.current?.scrollTo({y:0,animated:true});
  }
  function expenseCard(item:Expense,shared:boolean){
    const original=shared?item as SharedExpense:null;
    const shares=shared?data?.shares.filter(x=>x.expense_id===item.id)??[]:[];
    const editable=!shared||data?.isOwner||original?.created_by===userId;
    return <Card key={item.id}>
      <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',gap:12}}>
        <View style={{flex:1,gap:4}}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.subtitle}>{item.category} · {item.currency}</Text>
        </View>
        <Feather name={shared?'users':'lock'} color={theme.accent} size={21}/>
      </View>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>
        <View style={{flex:1,minWidth:125,gap:4}}><Text style={styles.subtitle}>{tr("Planned")}</Text><Text style={{fontWeight:'700',fontSize:18,color:theme.ink}}>{formatMoney(item.planned_minor,item.currency)}</Text></View>
        <View style={{flex:1,minWidth:125,gap:4}}><Text style={styles.subtitle}>{tr("Actual")}</Text><Text style={{fontWeight:'700',fontSize:18,color:theme.ink}}>{formatMoney(item.actual_minor,item.currency)}</Text></View>
      </View>
      {original&&<>
        {Boolean(original.paid_by)&&<Text style={styles.subtitle}>{tr("Paid by")} {name(original.paid_by)}</Text>}
        <Text style={styles.label}>{tr("Equal split (")}{shares.length})</Text>
        {shares.map((share,index)=><View key={share.user_id??'former-'+index} style={{borderTopWidth:1,borderTopColor:theme.border,paddingTop:8,flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:6}}>
          <Text style={styles.label}>{name(share.user_id)}</Text>
          <Text style={styles.subtitle}>{formatMoney(share.planned_minor,item.currency)} {tr("plan ·")} {formatMoney(share.actual_minor,item.currency)} {tr("actual")}</Text>
        </View>)}
      </>}
      {editable&&<View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
        <Action label={tr("Edit")} disabled={busy} onPress={()=>edit(item,shared)}/>
        {confirm===item.id?<><Action label={tr("Confirm delete")} danger disabled={busy} onPress={()=>act(()=>removeExpense(tripId,item.id,shared),'Expense removed.',()=>{if(editing===item.id)reset();})}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Delete")} danger disabled={busy} onPress={()=>setConfirm(item.id)}/>}
      </View>}
    </Card>;
  }

  return <Screen scrollRef={scrollRef}>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Action label={tr("← Trips")} onPress={()=>router.navigate('/trips')}/><Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/></View>
    <Heading title={data?.trip.destination??'Trip budget'} subtitle={tr("Plan your costs, keep personal spending private, and split shared expenses.")}/>
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
    {notice?<Text accessibilityRole="alert" style={{color:theme.accent,fontWeight:'700'}}>{notice}</Text>:null}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Budget is private")} description={tr("Join and be accepted to access the trip budget.")}/>}
    {data&&<>
      <Text style={styles.cardTitle}>{tr("Your budget")}</Text>
      {budgetTotals(data,userId).length===0&&<EmptyState title={tr("Start planning")} description={tr("Add a planned or actual expense to see your totals.")}/>}
      {budgetTotals(data,userId).map(([currency,t])=>{
        const planned=t.personalPlanned+t.mySharePlanned, actual=t.personalActual+t.myShareActual;
        return <Card key={currency}>
          <Text style={styles.label}>{currency} {tr("· your estimated & actual costs")}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>
            <View style={{flex:1,minWidth:135,gap:4}}><Text style={styles.subtitle}>{tr("Planned")}</Text><Text style={{fontSize:25,fontWeight:'700',color:theme.ink}}>{formatMoney(planned,currency)}</Text></View>
            <View style={{flex:1,minWidth:135,gap:4}}><Text style={styles.subtitle}>{tr("Actual")}</Text><Text style={{fontSize:25,fontWeight:'700',color:theme.ink}}>{formatMoney(actual,currency)}</Text></View>
          </View>
          {planned>0&&<View style={{gap:5}}>
            <View style={{height:7,borderRadius:4,backgroundColor:theme.accentSoft,overflow:'hidden'}}><View style={{height:7,width:`${Math.min(100,actual/planned*100)}%`,backgroundColor:actual>planned?theme.danger:theme.accent}}/></View>
            <Text style={{color:actual>planned?theme.danger:theme.muted,fontSize:13}}>{actual>planned?'Over planned by ':'Remaining planned amount: '}{formatMoney(Math.abs(planned-actual),currency)}</Text>
          </View>}
          <Text style={styles.subtitle}>{tr("Personal actual:")} {formatMoney(t.personalActual,currency)} {tr("· your actual shared portion:")} {formatMoney(t.myShareActual,currency)}</Text>
          <Text style={styles.subtitle}>{tr("Total shared actual:")} {formatMoney(t.sharedActual,currency)} {tr("· paid by you:")} {formatMoney(t.paidByMe,currency)}</Text>
        </Card>;
      })}
      <SavingsCalculator data={data} userId={userId}/>
      <Card><Text style={styles.cardTitle}>{tr('Who owes whom')}</Text><Text style={styles.subtitle}>{tr('Actual shared expenses with a known payer, before any repayments. Currencies are kept separate.')}</Text>
      {!expenseDebts(data).length&&<Text style={styles.subtitle}>{tr('No balances to show yet.')}</Text>}
      {expenseDebts(data).map(d=><View key={d.currency+d.from+d.to} style={{padding:12,backgroundColor:theme.accentSoft,borderRadius:12,gap:4}}><Text style={styles.label}>{name(d.from)} → {name(d.to)}</Text><Text style={{color:theme.accent,fontSize:22,fontWeight:'700'}}>{formatMoney(d.minor,d.currency)}</Text></View>)}
      </Card>
      <Card>
        <Text style={styles.cardTitle}>{editing?'Edit expense':tr("Add expense")}</Text>
        <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
          <Action label={tr("Personal")} radio active={mode==='personal'} disabled={busy} onPress={()=>changeMode('personal')}/>
          <Action label={tr("Shared")} radio active={mode==='shared'} disabled={busy} onPress={()=>changeMode('shared')}/>
        </View>
        <Text style={styles.subtitle}>{mode==='personal'?'Only you can see these entries.':'Accepted trip participants can see this record and its split.'}</Text>
        <Text style={styles.label}>{tr("Expense")}</Text>
        <TextInput accessibilityLabel={tr("Expense title")} style={styles.input} value={form.title} maxLength={100} placeholder={tr("e.g. Hotel reservation")} placeholderTextColor={theme.muted} onChangeText={title=>setForm(f=>({...f,title}))}/>
        <Text style={styles.label}>{tr("Category")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
          {categories.map(category=><Action key={category} label={category} radio active={form.category===category} disabled={busy} onPress={()=>setForm(f=>({...f,category}))}/>)}
        </View>
        <Text style={styles.label}>{tr("Currency")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
          {currencies.map(currency=><Action key={currency} label={currency} radio active={form.currency===currency} disabled={busy} onPress={()=>setForm(f=>({...f,currency}))}/>)}
        </View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <View style={{flexGrow:1,flexBasis:135,gap:6}}>
            <Text style={styles.label}>{tr("Planned amount")}</Text>
            <TextInput accessibilityLabel={tr("Planned amount")} style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.muted} maxLength={16} value={form.planned} onChangeText={planned=>setForm(f=>({...f,planned}))}/>
          </View>
          <View style={{flexGrow:1,flexBasis:135,gap:6}}>
            <Text style={styles.label}>{tr("Actual amount")}</Text>
            <TextInput accessibilityLabel={tr("Actual amount")} style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.muted} maxLength={16} value={form.actual} onChangeText={actual=>setForm(f=>({...f,actual}))}/>
          </View>
        </View>
        {mode==='shared'&&<>
          <Text style={styles.label}>{tr("Split equally between")}</Text>
          {data.participantIds.map(id=><Pressable key={id} accessibilityRole="checkbox" accessibilityState={{checked:selected.includes(id),disabled:busy}} disabled={busy} onPress={()=>setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:7}}>
            <Feather name={selected.includes(id)?'check-square':'square'} color={theme.accent} size={20}/><Text style={styles.label}>{name(id)}</Text>
          </Pressable>)}
          <Text style={styles.label}>{tr("Paid by (required for actual spending)")}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
            <Action label={tr("Not paid yet")} radio active={payer===null} disabled={busy} onPress={()=>setPayer(null)}/>
            {data.participantIds.map(id=><Action key={id} label={name(id)} radio active={payer===id} disabled={busy} onPress={()=>setPayer(id)}/>)}
          </View>
          {editing!==null&&<Text style={styles.subtitle}>{tr("Saving an edit updates the split for the participants selected above.")}</Text>}
        </>}
        <Button label={working?tr("Saving…"):editing?tr("Save changes"):'Save expense'} onPress={save} disabled={busy||!form.title.trim()||(mode==='shared'&&!selected.length)}/>
        {editing!==null&&<Action label={tr("Cancel edit")} onPress={reset} disabled={working}/>}
      </Card>
      <Text style={styles.cardTitle}>{tr("Private expenses (")}{data.personal.length})</Text>
      {data.personal.map(item=>expenseCard(item,false))}
      {!data.personal.length&&<Text style={styles.subtitle}>{tr("Personal expenses stay visible only to you.")}</Text>}
      <Text style={styles.cardTitle}>{tr("Shared expenses (")}{data.shared.length})</Text>
      {data.shared.map(item=>expenseCard(item,true))}
      {!data.shared.length&&<Text style={styles.subtitle}>{tr("Split accommodation, transport and other shared costs with your travel friends.")}</Text>}
    </>}
  </Screen>;
}

// Savings estimates are separate from the expense ledger and never mix currencies.
const savingLabels={
  title:['Savings calculator','Calculadora de economia'],
  subtitle:['Your expenses and your share of group costs, in one savings goal.','Suas despesas e sua parte dos custos em grupo, em uma única meta.'],
  estimated:['Budget estimate','Estimativa do orçamento'],
  additional:['Extra amount (not in budget)','Valor extra (fora do orçamento)'],
  saved:['Already saved or covered','Já guardado ou pago'],
  months:['Months left to save','Meses restantes para economizar'],
  goal:['Total savings goal','Meta total da viagem'],
  missing:['Still to save','Falta guardar'],
  monthly:['Save per month','Guardar por mês'],
  progress:['Goal progress','Progresso da meta'],
  explanation:['Uses the higher of planned or actual cost for each expense and your own shared portion. Include only amounts not already in the budget as extras; count money saved or already paid just once.','Usa o maior valor entre planejado e real de cada despesa e somente a sua parte dos custos divididos. Inclua como extras apenas valores fora do orçamento; conte o dinheiro guardado ou já pago uma única vez.'],
  currencies:['Currencies are calculated separately.','Cada moeda é calculada separadamente.'],
  save:['Save savings plan','Salvar meta de economia'],
  clear:['Clear savings plan','Limpar meta de economia'],
  local:['Private on this device; does not sync to your friends or other devices.','Privado neste dispositivo; não sincroniza com amigos nem outros aparelhos.'],
  invalid:['Use valid non-negative amounts and 1–120 whole months (or leave months blank).','Use valores não negativos e de 1 a 120 meses inteiros (ou deixe os meses em branco).'],
  success:['Savings plan saved.','Meta de economia salva.'],
  cleared:['Savings plan cleared.','Meta de economia limpa.'],
  error:['Unable to access savings storage on this device.','Não foi possível acessar o armazenamento da meta neste dispositivo.'],
} as const;
type SavingLabel=keyof typeof savingLabels;
type SavingInputs={extra:string;saved:string;months:string};
const emptySavings:SavingInputs={extra:'',saved:'',months:''};

function SavingsCalculator({data,userId}:{data:BudgetData;userId:string}){
  const {locale}=useLocale();
  const {theme}=useTheme();
  const styles=useAppStyles();
  const [currency,setCurrency]=useState<Currency>('BRL');
  const t=(key:SavingLabel)=>savingLabels[key][locale==='pt-BR'?1:0];
  const estimate=data.personal.filter(e=>e.currency===currency).reduce((n,e)=>n+Math.max(e.planned_minor,e.actual_minor),0)
    +data.shared.filter(e=>e.currency===currency).reduce((n,e)=>{
      const share=data.shares.find(s=>s.expense_id===e.id&&s.user_id===userId);
      return n+(share?Math.max(share.planned_minor,share.actual_minor):0);
    },0);
  return <Card>
    <View style={{flexDirection:'row',gap:10,alignItems:'center'}}>
      <Feather name="target" size={24} color={theme.accent}/>
      <Text style={[styles.cardTitle,{flex:1}]}>{t('title')}</Text>
      <Feather name="lock" size={17} color={theme.muted}/>
    </View>
    <Text style={styles.subtitle}>{t('subtitle')}</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
      {currencies.map(c=><Action key={c} label={c} active={c===currency} radio onPress={()=>setCurrency(c)}/>)}
    </View>
    <Text style={styles.subtitle}>{t('currencies')}</Text>
    <SavingPlan key={currency} currency={currency} estimate={estimate} storageKey={'gachi:savings-v1:'+userId+':'+data.trip.id+':'+currency}/>
  </Card>;
}

function SavingPlan({currency,estimate,storageKey}:{currency:Currency;estimate:number;storageKey:string}){
  const {locale}=useLocale();
  const {theme}=useTheme();
  const styles=useAppStyles();
  const [inputs,setInputs]=useState<SavingInputs>(emptySavings);
  const [ready,setReady]=useState(false);
  const [working,setWorking]=useState(false);
  const [status,setStatus]=useState<SavingLabel|null>(null);
  const lock=useRef(false);
  const t=(key:SavingLabel)=>savingLabels[key][locale==='pt-BR'?1:0];
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(storageKey).then(value=>{
      if(!active||!value)return;
      const parsed=JSON.parse(value) as Partial<SavingInputs>;
      if(parsed&&typeof parsed.extra==='string'&&typeof parsed.saved==='string'&&typeof parsed.months==='string'){
        setInputs({extra:parsed.extra.slice(0,16),saved:parsed.saved.slice(0,16),months:parsed.months.slice(0,3)});
      }
    }).catch(()=>{if(active)setStatus('error');}).finally(()=>{if(active)setReady(true);});
    return()=>{active=false;};
  },[storageKey]);
  const money=(minor:number)=>new Intl.NumberFormat(locale,{style:'currency',currency,currencyDisplay:'code'}).format(minor/scale(currency));
  let extra=0,saved=0,months=0,valid=true;
  try{
    extra=parseMinor(inputs.extra,currency);
    saved=parseMinor(inputs.saved,currency);
    if(inputs.months.trim()){
      months=Number(inputs.months);
      if(!/^\d+$/.test(inputs.months)||!Number.isInteger(months)||months<1||months>120)valid=false;
    }
  }catch{valid=false;}
  const goal=estimate+extra,remaining=Math.max(0,goal-saved),progress=goal>0?Math.min(100,saved/goal*100):0;
  function change(key:keyof SavingInputs,value:string){setInputs(old=>({...old,[key]:value}));setStatus(null);}
  async function persist(clear=false){
    if(lock.current||!ready||(!valid&&!clear))return;
    lock.current=true;setWorking(true);setStatus(null);
    try{
      if(clear){await AsyncStorage.removeItem(storageKey);setInputs(emptySavings);setStatus('cleared');}
      else{await AsyncStorage.setItem(storageKey,JSON.stringify(inputs));setStatus('success');}
    }catch{setStatus('error');}
    finally{lock.current=false;setWorking(false);}
  }
  return <View style={{gap:12}}>
    <View style={{gap:3}}>
      <Text style={styles.label}>{t('estimated')}</Text>
      <Text style={{color:theme.ink,fontSize:19,fontWeight:'700'}}>{money(estimate)}</Text>
    </View>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
      {(['extra','saved','months'] as const).map(key=>{
        const label=t(key==='extra'?'additional':key==='saved'?'saved':'months');
        return <View key={key} style={{flex:1,flexBasis:150,gap:6}}>
          <Text style={styles.label}>{label}</Text>
          <TextInput style={styles.input} accessibilityLabel={label} keyboardType={key==='months'?'number-pad':'decimal-pad'} editable={ready&&!working} value={inputs[key]} maxLength={key==='months'?3:16} placeholder={key==='months'?'12':'0'} placeholderTextColor={theme.muted} onChangeText={v=>change(key,v)}/>
        </View>;
      })}
    </View>
    {!valid?<Text accessibilityRole="alert" style={{color:theme.danger}}>{t('invalid')}</Text>:<View style={{backgroundColor:theme.accentSoft,borderRadius:theme.radius,padding:16,gap:12}}>
      <View style={{gap:3}}>
        <Text style={styles.label}>{t('goal')}</Text>
        <Text style={{color:theme.ink,fontSize:29,fontWeight:'700'}}>{money(goal)}</Text>
      </View>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
        <View style={{flex:1,flexBasis:125,gap:4}}><Text style={styles.label}>{t('missing')}</Text><Text style={{color:theme.ink,fontSize:20,fontWeight:'700'}}>{money(remaining)}</Text></View>
        {months>0&&<View style={{flex:1,flexBasis:125,gap:4}}><Text style={styles.label}>{t('monthly')}</Text><Text style={{color:theme.ink,fontSize:20,fontWeight:'700'}}>{money(Math.ceil(remaining/months))}</Text></View>}
      </View>
      <View style={{gap:5}}>
        <Text style={styles.label}>{t('progress')} · {Math.floor(progress)}%</Text>
        <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.floor(progress)}} style={{height:9,backgroundColor:theme.surface,borderRadius:9,overflow:'hidden'}}><View style={{height:9,width:`${progress}%`,backgroundColor:theme.accent}}/></View>
      </View>
    </View>}
    <Text style={styles.subtitle}>{t('explanation')}</Text>
    <Button label={t('save')} onPress={()=>void persist()} disabled={!ready||working||!valid}/>
    <Action label={t('clear')} onPress={()=>void persist(true)} disabled={!ready||working}/>
    {status&&<Text accessibilityRole="alert" style={{color:status==='error'?theme.danger:theme.accent}}>{t(status)}</Text>}
    <Text style={styles.subtitle}>{t('local')}</Text>
  </View>;
}
