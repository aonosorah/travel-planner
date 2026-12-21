import {readFileSync} from 'node:fs';

const failures=[];
const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8')).expo;
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const eas=JSON.parse(readFileSync(new URL('../eas.json',import.meta.url),'utf8'));
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
const key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
try {
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/') throw Error();
} catch { failures.push('Set EXPO_PUBLIC_SUPABASE_URL to the HTTPS project origin.'); }
if(!key||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||key==='sb_publishable_test_only') failures.push('Set a real public Supabase publishable key (never a service_role or secret).');
if(app.version!==pkg.version)failures.push('App and package versions do not match.');
if(!app.ios?.bundleIdentifier||!app.android?.package)failures.push('Missing native app identifiers.');
if(eas.build.preview.android.buildType!=='apk'||eas.build.production.android.buildType!=='app-bundle')failures.push('Expected APK preview and AAB production profile.');
for(const [path,size] of [[app.icon,1024],[app.android.adaptiveIcon.foregroundImage,1024],[app.web.favicon,64]]){
  try{
    const png=readFileSync(new URL('../'+path.replace(/^\.\//,''),import.meta.url));
    if(png.toString('hex',0,8)!=='89504e470d0a1a0a'||png.readUInt32BE(16)!==size||png.readUInt32BE(20)!==size)throw Error();
  }catch{failures.push('Invalid PNG asset: '+path);}
}
if(failures.length){for(const failure of failures)console.error('FAIL: '+failure);process.exitCode=1;}
else console.log('PASS: beta client configuration and build assets. This does not verify live backend, store policies, or publish readiness.');
