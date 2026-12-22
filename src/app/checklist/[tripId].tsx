import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback,useRef,useState,type ComponentRef } from 'react';
import { ActivityIndicator,Pressable,ScrollView,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../../components/ui';
import { addStarter,categories,deleteChecklist,loadChecklist,saveChecklist,setCompleted,starter,type Category,type ChecklistData,type ChecklistForm,type ChecklistItem,type Scope } from '../../lib/checklist';
const labels:Record<Category,string>={documents:'Documents',packing:'Packing',transport:'Transport',accommodation:'Stays',essentials:'Essentials',other:'Other'};
const blank:ChecklistForm={title:'',category:'other',assigned_to:null};
function Action({label,onPress,disabled=false,active=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean;danger?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}} onPress={onPress} disabled={disabled} style={({pressed})=>({paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:active?theme.accent:theme.border,backgroundColor:active?theme.accent:theme.background,opacity:disabled||pressed?0.6:1})}>
    <Text style={{fontSize:13,fontWeight:'700',color:active?theme.onAccent:danger?theme.danger:theme.ink}}>{label}</Text>
  </Pressable>;
}
function message(cause:unknown){return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load or save the checklist.';}
export default function ChecklistRoute(){
  const {t:tr}=useLocale();
  const {tripId,view}=useLocalSearchParams<{tripId:string;view?:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title="Checklist" subtitle={tr("Loading your account…")}/></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Checklist unavailable")} description={tr("Sign in and open a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Checklist key={session.user.id+':'+tripId+':'+(view==='shared'?'shared':'personal')} tripId={tripId} userId={session.user.id} initialScope={view==='shared'?'shared':'personal'}/>;
}

function Checklist({tripId,userId,initialScope}:{tripId:string;userId:string;initialScope:Scope}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<ChecklistData|null>(null);
  const [loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [scope,setScope]=useState<Scope>(initialScope);
  const [form,setForm]=useState<ChecklistForm|null>(null),[editing,setEditing]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null);
  const [onlyOpen,setOnlyOpen]=useState(false);
  const gen=useRef(0),lock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);
    try{const next=await loadChecklist(tripId,userId);if(current===gen.current)setData(next);}
    catch(cause){if(current===gen.current){setData(null);setError(message(cause));}}
    finally{if(current===gen.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{gen.current++;};},[refresh]));
  const busy=loading||working;
  async function act(task:()=>Promise<void>,success:string,after?:()=>void){
    if(lock.current)return;lock.current=true;setWorking(true);setError('');setNotice('');setConfirm(null);
    try{await task();after?.();setNotice(success);await refresh();}
    catch(cause){setError(message(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  const items=data?.items.filter(i=>i.scope===scope)??[];
  const completed=items.filter(i=>i.completed).length;
  const progress=items.length?Math.round(100*completed/items.length):0;
  const shown=onlyOpen?items.filter(i=>!i.completed):items;
  const name=(id:string|null)=>{
    if(!id)return 'Anyone';
    if(id===userId)return 'You';
    const p=data?.people.get(id);return p?.display_name||(p?.username?'@'+p.username:'Traveler');
  };
  function close(){setForm(null);setEditing(null);}
  function change(next:Scope){if(next===scope)return;setScope(next);close();setConfirm(null);setOnlyOpen(false);}
  function edit(item:ChecklistItem){setEditing(item.id);setForm({title:item.title,category:item.category,assigned_to:item.assigned_to});scroll.current?.scrollTo({y:0,animated:true});}
  const templateMissing=starter.some(item=>!items.some(i=>i.title.toLowerCase()===item.title.toLowerCase()));
  return <Screen scrollRef={scroll}>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}><Action label={tr("← Trips")} onPress={()=>router.navigate('/trips')}/><Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/></View>
    <Heading title={tr("Ready for takeoff?")} subtitle={data?data.trip.destination+' · Trip checklist':'Get everything ready for your next trip.'}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {notice!==''&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Checklist is private")} description={tr("Only accepted trip participants can open it.")}/>}
    {data&&<>
      <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
        <Action label={tr("My checklist")} active={scope==='personal'} disabled={working} onPress={()=>change('personal')}/>
        <Action label={tr("Group checklist")} active={scope==='shared'} disabled={working} onPress={()=>change('shared')}/>
      </View>
      <Card>
        <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12}}>
          <View style={{flex:1,gap:5}}><Text style={styles.cardTitle}>{scope==='personal'?'My preparation':'Together we’re ready'}</Text><Text style={styles.subtitle}>{completed} {tr("of")} {items.length} {tr("tasks completed")}</Text></View>
          <Text style={{color:theme.accent,fontSize:32,fontWeight:'700'}}>{progress}%</Text>
        </View>
        <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:progress}} style={{height:12,borderRadius:10,backgroundColor:theme.accentSoft,overflow:'hidden'}}><View style={{width:`${progress}%`,height:12,backgroundColor:theme.accent,borderRadius:10}}/></View>
        <View style={{flexDirection:'row',alignItems:'center',gap:7}}><Feather name={scope==='personal'?'lock':'users'} size={16} color={theme.accent}/><Text style={[styles.subtitle,{flex:1}]}>{scope==='personal'?'Only you can see this list.':'Shared with confirmed trip participants.'}</Text></View>
        {!form&&<Button label={tr("+ Add a task")} disabled={busy} onPress={()=>{setEditing(null);setForm(blank);}}/>}
        {scope==='personal'&&templateMissing&&<Action label={tr("Add suggested travel tasks")} disabled={busy} onPress={()=>void act(()=>addStarter(tripId,userId,data.items),'Starter tasks added.')}/>}
      </Card>
      {form&&<Card>
        <Text style={styles.cardTitle}>{editing?'Edit task':'New task'}</Text>
        <Text style={styles.label}>{tr("Task")}</Text>
        <TextInput accessibilityLabel={tr("Task title")} style={styles.input} maxLength={150} value={form.title} onChangeText={title=>setForm(f=>f?{...f,title}:f)} placeholder={tr("e.g. Pack travel adapter")} placeholderTextColor={theme.muted}/>
        <Text style={styles.label}>{tr("Category")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{categories.map(category=><Action key={category} label={labels[category]} active={form.category===category} disabled={working} onPress={()=>setForm(f=>f?{...f,category}:f)}/>)}</View>
        {scope==='shared'&&<><Text style={styles.label}>{tr("Responsible traveler")}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
          <Action label={tr("Anyone")} active={form.assigned_to===null} disabled={working} onPress={()=>setForm(f=>f?{...f,assigned_to:null}:f)}/>
          {data.ids.map(id=><Action key={id} label={name(id)} active={form.assigned_to===id} disabled={working} onPress={()=>setForm(f=>f?{...f,assigned_to:id}:f)}/>)}
        </View></>}
        <Button label={working?tr("Saving…"):'Save task'} disabled={busy||!form.title.trim()} onPress={()=>void act(()=>saveChecklist(tripId,userId,scope,form,editing),'Task saved.',close)}/>
        <Action label={tr("Cancel")} disabled={working} onPress={close}/>
      </Card>}
      <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}}><Text style={styles.cardTitle}>{tr("Tasks")}</Text><Action label={onlyOpen?'Show all':'Hide completed'} active={onlyOpen} onPress={()=>setOnlyOpen(!onlyOpen)}/></View>
      {!shown.length&&<EmptyState title={items.length?'All done!':'Start your checklist'} description={items.length?'Every task is checked off.':'Add your own items or choose suggested travel tasks in your personal list.'}/>}
      {categories.filter(category=>shown.some(i=>i.category===category)).map(category=><Card key={category}>
        <Text style={styles.cardTitle}>{labels[category]}</Text>
        {shown.filter(i=>i.category===category).sort((a,b)=>Number(a.completed)-Number(b.completed)).map(item=>{
          const editable=item.author_id===userId||(scope==='shared'&&data.isOwner);
          const canComplete=editable||(scope==='shared'&&(item.assigned_to===null||item.assigned_to===userId));
          return <View key={item.id} style={{borderTopColor:theme.border,borderTopWidth:1,paddingTop:12,gap:9}}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={item.title} accessibilityState={{checked:item.completed,disabled:busy||!canComplete}} disabled={busy||!canComplete} onPress={()=>void act(()=>setCompleted(item.id,!item.completed),item.completed?'Task reopened.':'Task completed.')} style={{flexDirection:'row',alignItems:'center',gap:12,opacity:canComplete?1:0.65}}>
              <View style={{width:25,height:25,borderRadius:8,borderWidth:1,borderColor:theme.accent,backgroundColor:item.completed?theme.accent:theme.background,alignItems:'center',justifyContent:'center'}}>{item.completed&&<Feather name="check" color={theme.onAccent} size={18}/>}</View>
              <View style={{flex:1,gap:4}}><Text style={{color:item.completed?theme.muted:theme.ink,fontWeight:'600',fontSize:16,textDecorationLine:item.completed?'line-through':'none'}}>{item.title}</Text>{scope==='shared'&&<Text style={styles.subtitle}>{tr("Assigned to")} {name(item.assigned_to)}</Text>}</View>
            </Pressable>
            {editable&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:7,paddingLeft:37}}>
              <Action label={tr("Edit")} disabled={busy} onPress={()=>edit(item)}/>
              {confirm===item.id?<><Action label={tr("Confirm removal")} danger disabled={busy} onPress={()=>void act(()=>deleteChecklist(tripId,item.id),'Task removed.',()=>{if(editing===item.id)close();})}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Remove")} danger disabled={busy} onPress={()=>setConfirm(item.id)}/>}
            </View>}
          </View>;
        })}
      </Card>)}
    </>}
  </Screen>;
}
