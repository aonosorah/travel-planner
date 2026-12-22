import { useLocale } from "./locale";
import { useEffect, useState } from 'react';
import { Text, TextInput, View, Pressable, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { TravelerAvatar } from './traveler-avatar';
import { getTraveler, replaceAvatar, travelStyles, message } from '../lib/profiles';
import { decodePhoto } from '../lib/memories';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { Button, Card, useAppStyles } from './ui';
import { supabase, temporaryAuthClient } from '../lib/supabase';

export default function AccountCard() {
  const { session } = useAuth();
  return <AccountContent key={session?.user.id ?? "guest"} />;
}

function AccountContent() {
  const {t:tr}=useLocale();
  const { configured, loading, session } = useAuth();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [bio,setBio]=useState('');
  const [base,setBase]=useState('');
  const [dream,setDream]=useState('');
  const [style,setStyle]=useState<string|null>(null);
  const [avatar,setAvatar]=useState<string|null>(null);
  const [asset,setAsset]=useState<ImagePicker.ImagePickerAsset|null>(null);
  const [removePhoto,setRemovePhoto]=useState(false);
  const [code,setCode]=useState('');
  const [sent,setSent]=useState(false);
  const [repeat,setRepeat]=useState('');
  const [working, setWorking] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const userId = session?.user.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    getTraveler(userId).then(data=>{
      if(!active)return;
      if(!data){setError('Profile unavailable.');return;}
      setUsername(data.username??'');setName(data.display_name??'');
      setBio(data.bio??'');setBase(data.home_base??'');setDream(data.dream_destination??'');
      setStyle(data.travel_style??null);setAvatar(data.avatar_path??null);setProfileLoaded(true);
    }).catch(()=>{if(active)setError('Could not load your profile. Check that the database migration was applied.');});
    return () => { active = false; };
  }, [userId]);

  async function authenticate() {
    if (!supabase || working || !email.trim() || password.length < 8) return;
    setError(''); setNotice(''); setWorking(true);
    try {
      const result = mode === 'signup'
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) { setError(result.error.message); return; }
      setPassword('');
      if (mode === 'signup' && !result.data.session) {
        setMode('signin');
        setNotice('Check your inbox to confirm your email, then return here and sign in.');
      }
    } catch { setError('Unable to reach the authentication service. Please try again.'); }
    finally { setWorking(false); }
  }

  async function saveProfile() {
    if (!supabase || !userId || !profileLoaded || working) return;
    const handle = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
      setError('Use 3–24 lowercase letters, numbers or underscores.'); return;
    }
    setWorking(true); setError(''); setNotice('');
    try {
      const result = await supabase.from('profiles').update({ username: handle, display_name: name.trim() || null, bio:bio.trim()||null,home_base:base.trim()||null,dream_destination:dream.trim()||null,travel_style:style }).eq('id', userId).select('id').single();
      if (result.error) setError(result.error.code === '23505' ? 'That username is taken.' : result.error.message);
      else { setUsername(handle); setNotice('Profile saved.'); }
    } catch { setError('Unable to save your profile. Please try again.'); }
    finally { setWorking(false); }
  }

  async function choosePhoto(){
    setError('');
    try{
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:.75,base64:true,exif:false});
      if(!result.canceled){const picked=result.assets[0];if(!picked.base64)throw new Error('Image unavailable.');decodePhoto(picked.base64);setAsset(picked);setRemovePhoto(false);}
    }catch(cause){setError(message(cause));}
  }
  async function savePhoto(){
    if(!userId||working)return;
    setWorking(true);setError('');setNotice('');
    try{setAvatar(await replaceAvatar(userId,avatar,removePhoto?null:asset?.base64??null));setNotice(removePhoto?'Photo removed.':'Photo updated.');}
    catch(cause){setError(message(cause));try{setAvatar((await getTraveler(userId))?.avatar_path??null);}catch{}}
    finally{setAsset(null);setRemovePhoto(false);setWorking(false);}
  }
  async function sendCode(){
    if(!supabase||working||!email.trim())return;
    setWorking(true);setError('');setNotice('');
    try{
      const result=await supabase.auth.resetPasswordForEmail(email.trim());
      if(result.error)throw result.error;
      setSent(true);setNotice('If the address is registered, a recovery code will arrive by email.');
    }catch(cause){setError(message(cause));}finally{setWorking(false);}
  }
  async function recover(){
    if(working||!sent||!code.trim()||password.length<8||password!==repeat)return;
    setWorking(true);setError('');setNotice('');
    try{
      const client=temporaryAuthClient();
      const verified=await client.auth.verifyOtp({email:email.trim(),token:code.trim(),type:'recovery'});
      if(verified.error)throw verified.error;
      const changed=await client.auth.updateUser({password});
      await client.auth.signOut({scope:'local'});
      if(changed.error)throw changed.error;
      setMode('signin');setSent(false);setCode('');setPassword('');setRepeat('');setNotice('Password reset. Sign in with your new password.');
    }catch(cause){setError(message(cause));}finally{setWorking(false);}
  }

  if (!configured) return <Card>
    <Text style={styles.cardTitle}>{tr("Your account")}</Text>
    <Text style={styles.subtitle}>{tr("Local preview. Connect a Supabase project to enable accounts. Nothing is published or shared yet.")}</Text>
  </Card>;
  if (loading) return <Card><Text style={styles.subtitle}>{tr("Loading your account…")}</Text></Card>;
  const feedback = <>
    {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={styles.subtitle}>{notice}</Text> : null}
  </>;
  if (session) return <Card>
    <View style={{backgroundColor:theme.accentSoft,borderRadius:theme.radius,padding:20,alignItems:'center',gap:8}}>
      {asset?<Image accessibilityLabel={tr("New profile photo preview")} source={{uri:asset.uri}} style={{width:96,height:96,borderRadius:48}}/>:<TravelerAvatar name={name||username||'Traveler'} path={avatar} size={96}/>}
      <Text style={[styles.cardTitle,{textAlign:'center'}]}>{name||username||'Your traveler profile'}</Text>
      {username?<Text style={{color:theme.accent,fontWeight:'700'}}>@{username}</Text>:null}
      {style?<Text style={styles.subtitle}>{style} {tr("traveler")}</Text>:null}
      <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8}}>
        <Button label={tr("Choose photo")} onPress={choosePhoto} disabled={!profileLoaded||working}/>
        {avatar&&!asset?<Button label={tr("Remove photo")} onPress={()=>setRemovePhoto(true)} disabled={working}/>:null}
      </View>
      {(asset||removePhoto)&&<View style={{gap:8,width:'100%'}}>
        {removePhoto&&<Text style={styles.subtitle}>{tr("Remove your current profile photo?")}</Text>}
        <Button label={removePhoto?tr("Confirm removal"):tr("Save photo")} disabled={working} onPress={savePhoto}/>
        <Button label={tr("Cancel photo change")} disabled={working} onPress={()=>{setAsset(null);setRemovePhoto(false);}}/>
      </View>}
    </View>
    <Text style={styles.cardTitle}>{tr("About you")}</Text>
    <Text style={styles.subtitle}>{tr("Your photo and traveler details are visible to signed-in travelers, except blocked accounts. Leave optional fields blank if you prefer.")}</Text>
    <Text style={styles.label}>{tr("Username")}</Text>
    <TextInput accessibilityLabel={tr("Username")} autoCapitalize="none" autoCorrect={false} style={styles.input} value={username} onChangeText={setUsername} maxLength={24} editable={profileLoaded && !working} placeholder={tr("your_username")} placeholderTextColor={theme.muted} />
    <Text style={styles.label}>{tr("Display name")}</Text>
    <TextInput accessibilityLabel={tr("Display name")} style={styles.input} value={name} onChangeText={setName} maxLength={80} editable={profileLoaded && !working} placeholder={tr("Your name")} placeholderTextColor={theme.muted} />
    <Text style={styles.label}>{tr("Bio ·")} {bio.length}/300</Text>
    <TextInput accessibilityLabel={tr("Bio")} multiline style={[styles.input,{minHeight:88,textAlignVertical:'top'}]} value={bio} onChangeText={setBio} maxLength={300} editable={profileLoaded&&!working} placeholder={tr("Tell your travel story…")} placeholderTextColor={theme.muted}/>
    <Text style={styles.label}>{tr("Home base (optional)")}</Text>
    <TextInput accessibilityLabel={tr("Home base")} style={styles.input} value={base} onChangeText={setBase} maxLength={80} editable={profileLoaded&&!working} placeholder={tr("City or country")} placeholderTextColor={theme.muted}/>
    <Text style={styles.label}>{tr("Dream destination")}</Text>
    <TextInput accessibilityLabel={tr("Dream destination")} style={styles.input} value={dream} onChangeText={setDream} maxLength={100} editable={profileLoaded&&!working} placeholder={tr("Where to next?")} placeholderTextColor={theme.muted}/>
    <Text style={styles.label}>{tr("Travel style")}</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      {travelStyles.map(option=><Pressable key={option} accessibilityRole="radio" accessibilityState={{checked:style===option}} disabled={!profileLoaded||working} onPress={()=>setStyle(style===option?null:option)} style={{padding:12,borderRadius:20,backgroundColor:style===option?theme.accentSoft:theme.background,borderWidth:1,borderColor:style===option?theme.accent:theme.border}}>
        <Text style={{color:style===option?theme.accent:theme.ink,fontWeight:'600'}}>{option}</Text>
      </Pressable>)}
    </View>
    <Button label={tr("Save profile")} onPress={saveProfile} disabled={!profileLoaded || working} />
    {feedback}
  </Card>;
  if(mode==='recover')return <Card>
    <Text style={styles.cardTitle}>{tr("Reset your password")}</Text>
    <Text style={styles.subtitle}>{tr("Enter your account email and use the recovery code we send. No redirect required.")}</Text>
    <TextInput accessibilityLabel={tr("Recovery email")} style={styles.input} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={value=>{setEmail(value);setSent(false);setCode('');}} editable={!working} placeholder="you@example.com" placeholderTextColor={theme.muted}/>
    <Button label={sent?'Resend recovery code':tr("Send recovery code")} onPress={sendCode} disabled={working||!email.trim()}/>
    {sent&&<>
      <TextInput accessibilityLabel={tr("Recovery code")} style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={12} editable={!working} placeholder={tr("Code from your email")} placeholderTextColor={theme.muted}/>
      <TextInput accessibilityLabel={tr("New password")} style={styles.input} secureTextEntry value={password} onChangeText={setPassword} editable={!working} placeholder={tr("New password (8+ characters)")} placeholderTextColor={theme.muted}/>
      <TextInput accessibilityLabel={tr("Confirm new password")} style={styles.input} secureTextEntry value={repeat} onChangeText={setRepeat} editable={!working} placeholder={tr("Confirm new password")} placeholderTextColor={theme.muted}/>
      <Button label={tr("Reset password")} onPress={recover} disabled={working||code.trim().length<6||password.length<8||password!==repeat}/>
    </>}
    <Button label={tr("Back to sign in")} disabled={working} onPress={()=>{setMode('signin');setSent(false);setPassword('');setCode('');setRepeat('');setError('');setNotice('');}}/>
    {feedback}
  </Card>;
  return <Card>
    <Text style={styles.cardTitle}>{mode === 'signin' ? tr("Welcome back") : tr("Create your account")}</Text>
    <Text style={styles.subtitle}>{tr("Your local drafts stay on this device. New account trips are saved separately.")}</Text>
    <Text style={styles.label}>{tr("Email")}</Text>
    <TextInput accessibilityLabel={tr("Email")} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={styles.input} value={email} onChangeText={setEmail} editable={!working} placeholder="you@example.com" placeholderTextColor={theme.muted} />
    <Text style={styles.label}>{tr("Password (at least 8 characters)")}</Text>
    <TextInput accessibilityLabel={tr("Password")} secureTextEntry autoCapitalize="none" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} style={styles.input} value={password} onChangeText={setPassword} editable={!working} placeholder={tr("Your password")} placeholderTextColor={theme.muted} />
    <Button label={working ? tr("Please wait…") : mode === 'signin' ? tr("Sign in") : tr("Create account")} onPress={authenticate} disabled={working || !email.trim() || password.length < 8} />
    <Button label={mode === 'signin' ? tr("Create an account instead") : tr("Back to sign in")} onPress={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setNotice(''); }} disabled={working} />
    {mode==='signin'&&<Button label={tr("Forgot password?")} disabled={working} onPress={()=>{setMode('recover');setPassword('');setError('');setNotice('');}}/>}
    {feedback}
  </Card>;
}
