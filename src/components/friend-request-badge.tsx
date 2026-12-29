import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {usePathname} from 'expo-router';
import {AppState,Platform} from 'react-native';
import {useAuth} from './auth';
import {pendingFriendRequestCount} from '../lib/friends';

const Context=createContext({count:0,refresh:async()=>{}});
export function FriendRequestBadgeProvider({children}:{children:ReactNode}){
  const {session}=useAuth();
  const userId=session?.user.id;
  const pathname=usePathname();
  const [result,setResult]=useState<{userId:string;count:number}|null>(null);
  const generation=useRef(0);
  const activeUser=useRef<string|undefined>(undefined);
  const refresh=useCallback(async()=>{
    if(!userId||activeUser.current!==userId)return;
    if(Platform.OS==='web'?typeof document!=='undefined'&&document.hidden:AppState.currentState!=='active')return;
    const version=++generation.current;
    try{
      const count=await pendingFriendRequestCount(userId);
      if(version===generation.current&&activeUser.current===userId)setResult({userId,count});
    }catch{
      // Preserve the last successful count during transient network failures.
    }
  },[userId]);
  useEffect(()=>{
    activeUser.current=userId;generation.current++;
    if(!userId)return;
    const timer=setInterval(()=>void refresh(),20000);
    const onVisible=()=>void refresh();
    if(Platform.OS==='web')document.addEventListener('visibilitychange',onVisible);
    const sub=Platform.OS==='web'?null:AppState.addEventListener('change',state=>{if(state==='active')onVisible();});
    return()=>{
      activeUser.current=undefined;clearInterval(timer);
      if(Platform.OS==='web')document.removeEventListener('visibilitychange',onVisible);
      sub?.remove();
    };
  },[userId,refresh]);
  useEffect(()=>{const timer=setTimeout(()=>void refresh(),0);return()=>clearTimeout(timer);},[pathname,refresh]);
  return <Context.Provider value={{count:result&&result.userId===userId?result.count:0,refresh}}>{children}</Context.Provider>;
}
export function useFriendRequestBadge(){return useContext(Context);}
