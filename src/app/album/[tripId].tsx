import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import * as ImagePicker from 'expo-image-picker';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import { useCallback,useRef,useState } from 'react';
import { ActivityIndicator,Image,Pressable,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,ResponsiveGrid,Screen,useAppStyles } from '../../components/ui';
import { decodePhoto,deleteMemory,editMemory,loadAlbum,uploadMemory,type AlbumData } from '../../lib/memories';

function message(cause:unknown){
  return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load or save the photo.';
}
function Action({label,onPress,disabled=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;danger?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({pressed})=>({paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:theme.border,backgroundColor:theme.background,opacity:(disabled||pressed)?0.6:1})}>
    <Text style={{fontSize:13,fontWeight:'700',color:danger?theme.danger:theme.ink}}>{label}</Text>
  </Pressable>;
}
export default function AlbumRoute(){
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("Memories")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Album unavailable")} description={tr("Sign in and choose a trip.")}/><Button label={tr("Back to memories")} onPress={()=>router.navigate('/memories')}/></Screen>;
  return <Album key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}
function Album({tripId,userId}:{tripId:string;userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<AlbumData|null>(null);
  const [loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [asset,setAsset]=useState<ImagePicker.ImagePickerAsset|null>(null),[caption,setCaption]=useState('');
  const [editing,setEditing]=useState<string|null>(null),[editCaption,setEditCaption]=useState('');
  const [confirm,setConfirm]=useState<string|null>(null);
  const gen=useRef(0), lock=useRef(false);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);
    try{const next=await loadAlbum(tripId,userId);if(current===gen.current)setData(next);}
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
  async function choose(){
    setError('');
    try{
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],base64:true,quality:.7,allowsMultipleSelection:false,exif:false});
      if(!result.canceled){
        const a=result.assets[0];if(!a.base64)throw new Error('Could not read this photo. Choose another image.');
        decodePhoto(a.base64);setAsset(a);setCaption('');
      }
    }catch(cause){setError(message(cause));}
  }
  return <Screen>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:10}}>
      <Action label={tr("← Memories")} onPress={()=>router.navigate('/memories')}/>
      <Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/>
    </View>
    <Heading title={data?.trip.destination??'Travel album'} subtitle={data?.trip.travel_window??'Your little collection of moments.'}/>
    {Boolean(error)&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {Boolean(notice)&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("This album is private")} description={tr("Only the organizer and accepted trip members can access it.")}/>}
    {data&&<>
      <View style={{flexDirection:'row',gap:9,alignItems:'center'}}>
        <Feather name="lock" color={theme.accent} size={15}/><Text style={styles.subtitle}>{tr("Private to your travel companions ·")} {data.photos.length} {tr("photos")}</Text>
      </View>
      {asset?<Card>
        <Text style={styles.cardTitle}>{tr("A moment to remember")}</Text>
        <Image accessibilityLabel={tr("Selected photo preview")} source={{uri:asset.uri}} resizeMode="contain" style={{width:'100%',height:220,borderRadius:12,backgroundColor:theme.background}}/>
        <TextInput accessibilityLabel={tr("Photo caption")} style={[styles.input,{minHeight:75,textAlignVertical:'top'}]} multiline maxLength={500} value={caption} onChangeText={setCaption} placeholder={tr("Write a little memory…")} placeholderTextColor={theme.muted}/>
        <Button label={working?'Uploading…':'Add to album'} disabled={busy} onPress={()=>{if(asset.base64)void act(()=>uploadMemory(tripId,userId,asset.base64!,caption),'Memory saved.',()=>{setAsset(null);setCaption('');});}}/>
        <Action label={tr("Cancel")} disabled={working} onPress={()=>{setAsset(null);setCaption('');}}/>
      </Card>:<Button label={tr("+ Add a photo")} disabled={busy} onPress={()=>void choose()}/>}
      {!data.photos.length&&<EmptyState title={tr("The first page is blank")} description={tr("Add a photo to start your shared travel scrapbook. JPEG, PNG or WebP up to 3 MB.")}/>}
      <ResponsiveGrid minItemWidth={250} maxColumns={3}>
        {data.photos.map(photo=>{
          const editable=data.isOwner||photo.author_id===userId;
          return <View key={photo.id} style={{backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:theme.radius,padding:11,gap:12}}>
              {photo.url?<Image accessibilityLabel={photo.caption??'Travel memory'} source={{uri:photo.url}} resizeMode="contain" style={{width:'100%',aspectRatio:1.15,backgroundColor:theme.background,borderRadius:8}}/>:<View style={{height:150,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center'}}><Text style={styles.subtitle}>{tr("Photo unavailable · refresh album")}</Text></View>}
              {editing===photo.id?<><TextInput accessibilityLabel={tr("Edit caption")} style={styles.input} value={editCaption} onChangeText={setEditCaption} maxLength={500} multiline/><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}><Action label={tr("Save caption")} disabled={busy} onPress={()=>void act(()=>editMemory(tripId,photo.id,editCaption),'Caption saved.',()=>setEditing(null))}/><Action label={tr("Cancel")} disabled={working} onPress={()=>setEditing(null)}/></View></>:<>
                <Text style={{color:theme.ink,fontSize:16,fontFamily:theme.headingFont}}>{photo.caption||'A little moment'}</Text>
                <Text style={styles.subtitle}>{new Date(photo.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}{photo.author_id===userId?' · You':''}</Text>
                {editable&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
                  <Action label={tr("Edit caption")} disabled={busy} onPress={()=>{setEditing(photo.id);setEditCaption(photo.caption??'');}}/>
                  {confirm===photo.id?<><Action label={tr("Confirm removal")} danger disabled={busy} onPress={()=>void act(()=>deleteMemory(tripId,photo),'Photo removed.')}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Remove")} danger disabled={busy} onPress={()=>setConfirm(photo.id)}/>}
                </View>}
              </>}
          </View>;
        })}
      </ResponsiveGrid>
    </>}
  </Screen>;
}
