import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../../components/ui';
import { budgetTotals, categories, currencies, formatMoney, inputAmount, loadBudget, removeExpense, savePersonal, saveShared, type BudgetData, type Expense, type SharedExpense, type ExpenseForm } from '../../lib/budget';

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
