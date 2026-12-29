import {useEffect} from 'react';
import {Platform} from 'react-native';
import {useAuth} from './auth';
import {unreadCount} from '../lib/notifications';
import {unreadMessageCount} from '../lib/direct-messages';
import {unreadGroupCount} from '../lib/chat-extras';
import {UNREAD_CHANGED} from '../lib/unread-events';

export function BrowserTabBadge(){
  const userId=useAuth().session?.user.id;
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof document==='undefined')return;
    const title=(count:number)=>count>0?'('+count+') Gachi':'Gachi';
    document.title=title(0);
    if(!userId)return;
    let active=true,running=false,queued=false,notices=0,messages=0,groups=0;
    async function refresh(){
      if(!active)return;
      if(running){queued=true;return;}
      running=true;
      // Independent counts: if one endpoint is temporarily unavailable,
      // retain its last known value while the other can still update.
      const [n,m,g]=await Promise.allSettled([unreadCount(userId!),unreadMessageCount(userId!),unreadGroupCount()]);
      if(!active)return;
      if(n.status==='fulfilled')notices=n.value;
      if(m.status==='fulfilled')messages=m.value;
      if(g.status==='fulfilled')groups=g.value;
      document.title=title(notices+messages+groups);
      running=false;
      if(queued){queued=false;void refresh();}
    }
    void refresh();
    // Keep polling while the tab is open, including when it is not selected.
    // Browsers may throttle hidden tabs; refresh again upon returning.
    const timer=setInterval(refresh,15000);
    document.addEventListener(UNREAD_CHANGED,refresh);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return()=>{
      active=false;clearInterval(timer);
      document.removeEventListener(UNREAD_CHANGED,refresh);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('focus',refresh);
      document.title=title(0);
    };
  },[userId]);
  return null;
}
