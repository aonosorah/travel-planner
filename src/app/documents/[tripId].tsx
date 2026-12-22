import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import * as DocumentPicker from 'expo-document-picker';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import { useCallback,useRef,useState,type ComponentRef } from 'react';
import { ActivityIndicator,Linking,Pressable,ScrollView,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../../components/ui';
import { categories,documentDownload,fileLimit,inspectDocument,loadDocuments,removeDocument,renameDocument,uploadDocument,type Category,type DocumentData,type SelectedDocument,type TripDocument } from '../../lib/documents';
import { readDocument } from '../../lib/document-file';

const labels:Record<Category,string>={ticket:'Pass / ticket',voucher:'Voucher',insurance:'Insurance',receipt:'Receipt',other:'Other'};
function Action({label,onPress,disabled=false,active=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean;danger?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}} onPress={onPress} disabled={disabled} style={({pressed})=>({paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:active?theme.accent:theme.border,backgroundColor:active?theme.accent:theme.background,opacity:disabled||pressed?0.6:1})}><Text style={{fontSize:13,fontWeight:'700',color:active?theme.onAccent:danger?theme.danger:theme.ink}}>{label}</Text></Pressable>;
}
function message(cause:unknown){return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load or save documents.';}
function sizeLabel(bytes:number){return bytes===0?'0 KB':bytes>=1024*1024?(bytes/(1024*1024)).toFixed(1)+' MB':Math.max(1,Math.ceil(bytes/1024))+' KB';}
export default function DocumentsRoute(){
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("My documents")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Documents unavailable")} description={tr("Sign in and open a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Documents key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}
function Documents({tripId,userId}:{tripId:string;userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<DocumentData|null>(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [selected,setSelected]=useState<SelectedDocument|null>(null),[title,setTitle]=useState(''),[category,setCategory]=useState<Category>('other'),[editing,setEditing]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null);
  const [download,setDownload]=useState<{id:string;url:string;expires:number}|null>(null);
  const [preparing,setPreparing]=useState(false);
  const gen=useRef(0),lock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);
    try{const next=await loadDocuments(tripId,userId);if(current===gen.current)setData(next);}
    catch(cause){if(current===gen.current){setData(null);setError(message(cause));}}
    finally{if(current===gen.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{gen.current++;setDownload(null);setSelected(null);setEditing(null);};},[refresh]));
  const busy=loading||working||preparing;
  async function act(task:()=>Promise<void>,success:string,after?:()=>void){
    if(lock.current)return;lock.current=true;setWorking(true);setError('');setNotice('');setConfirm(null);setDownload(null);
    try{await task();after?.();setNotice(success);await refresh();}
    catch(cause){setError(message(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  function close(){setSelected(null);setEditing(null);setTitle('');setCategory('other');}
  async function choose(){
    setError('');
    try{
      const result=await DocumentPicker.getDocumentAsync({type:['application/pdf','image/jpeg','image/png'],multiple:false,copyToCacheDirectory:true,base64:false});
      if(result.canceled)return;
      const asset=result.assets[0];
      const buf=await readDocument(asset,fileLimit);
      const file=inspectDocument(buf,asset.name);
      setSelected(file);setEditing(null);setTitle(file.title);setCategory('other');
    }catch(cause){setError(message(cause));}
  }
  async function prepare(doc:TripDocument){
    if(lock.current||preparing)return;setPreparing(true);setError('');setDownload(null);
    const current=gen.current;
    try{const link=await documentDownload(doc);if(current===gen.current)setDownload({id:doc.id,...link});}
    catch(cause){setError(message(cause));}
    finally{setPreparing(false);}
  }
  function openDownload(){
    if(!download)return;
    const link=download;setDownload(null);
    if(Date.now()>=link.expires){setError('Download link expired. Prepare a new one.');return;}
    void Linking.openURL(link.url).catch(cause=>setError(message(cause)));
  }
  function edit(doc:TripDocument){setSelected(null);setEditing(doc.id);setTitle(doc.title);setCategory(doc.category);scroll.current?.scrollTo({y:0,animated:true});}
  return <Screen scrollRef={scroll}>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}><Action label={tr("← Trips")} onPress={()=>router.navigate('/trips')}/><Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');setDownload(null);void refresh();}}/></View>
    <Heading title={tr("My documents")} subtitle={data?data.trip.destination+' · Personal travel files':'Keep your travel paperwork together.'}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {notice!==''&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Documents unavailable")} description={tr("Open one of your trips to access this folder.")}/>}
    {data&&<>
      <Card>
        <View style={{flexDirection:'row',gap:10,alignItems:'center'}}><Feather name="lock" size={22} color={theme.accent}/><Text style={styles.cardTitle}>{tr("Only for you")}</Text></View>
        <Text style={styles.subtitle}>{tr("Your travel companions cannot access these files. Upload tickets, vouchers and receipts as PDF, JPG or PNG (up to 5 MB each). Not an encrypted vault: avoid passports, identity documents, payment cards and passwords.")}</Text>
        <Text style={styles.subtitle}>{data.documents.length} {tr("files ·")} {sizeLabel(data.documents.reduce((sum,d)=>sum+d.size_bytes,0))} {tr("stored")}</Text>
        {!selected&&editing===null&&<Button label={tr("+ Choose document")} disabled={busy} onPress={()=>void choose()}/>}
      </Card>
      {(selected!==null||editing!==null)&&<Card>
        <Text style={styles.cardTitle}>{editing?'Edit document':'Save document'}</Text>
        {selected!==null&&<View style={{flexDirection:'row',gap:8,alignItems:'center'}}><Feather name="file-text" color={theme.accent} size={22}/><Text style={styles.subtitle}>{selected.ext.toUpperCase()} · {sizeLabel(selected.buf.byteLength)}</Text></View>}
        <Text style={styles.label}>{tr("Title")}</Text><TextInput accessibilityLabel={tr("Document title")} style={styles.input} maxLength={150} value={title} onChangeText={setTitle} placeholder={tr("e.g. Hotel voucher")} placeholderTextColor={theme.muted}/>
        <Text style={styles.label}>{tr("Category")}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{categories.map(c=><Action key={c} label={labels[c]} disabled={working} active={category===c} onPress={()=>setCategory(c)}/>)}</View>
        <Button label={working?tr("Saving…"):'Save document'} disabled={busy||!title.trim()} onPress={()=>{if(editing)void act(()=>renameDocument(tripId,editing,title,category),'Document updated.',close);else if(selected)void act(()=>uploadDocument(tripId,userId,selected,title,category),'Document saved.',close);}}/>
        <Action label={tr("Cancel")} disabled={working} onPress={close}/>
      </Card>}
      <Text style={styles.cardTitle}>{tr("Your files")}</Text>
      {!data.documents.length&&<EmptyState title={tr("Nothing filed yet")} description={tr("Add your first travel voucher or ticket.")}/>}
      {data.documents.map(doc=><Card key={doc.id}>
        <View style={{flexDirection:'row',gap:11,alignItems:'center'}}>
          <View style={{width:49,height:49,borderRadius:14,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center'}}><Feather name="file-text" size={25} color={theme.accent}/></View>
          <View style={{flex:1,gap:4}}><Text style={styles.cardTitle}>{doc.title}</Text><Text style={styles.subtitle}>{labels[doc.category]} · {doc.mime_type==='application/pdf'?'PDF':doc.mime_type==='image/png'?'PNG':'JPG'} · {sizeLabel(doc.size_bytes)}</Text></View>
        </View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          {download?.id===doc.id?<Action label={tr("Download now ↗")} active onPress={openDownload}/>:<Action label={tr("Prepare download")} disabled={busy} onPress={()=>void prepare(doc)}/>}
          <Action label={tr("Edit")} disabled={busy} onPress={()=>edit(doc)}/>
          {confirm===doc.id?<><Action label={tr("Confirm removal")} danger disabled={busy} onPress={()=>void act(()=>removeDocument(tripId,doc),'Document removed.',()=>{if(editing===doc.id)close();})}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Remove")} danger disabled={busy} onPress={()=>setConfirm(doc.id)}/>}
        </View>
        {download?.id===doc.id&&<Text style={styles.subtitle}>{tr("Temporary download link · expires within one minute. Do not share it.")}</Text>}
      </Card>)}
    </>}
  </Screen>;
}
