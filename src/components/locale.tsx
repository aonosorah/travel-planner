import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext,useContext,useEffect,useRef,useState,type ReactNode } from 'react';
import { translations } from '../lib/pt-br';
export type Locale='en'|'pt-BR';
const KEY='gachi:locale-v1';
const Context=createContext<{locale:Locale;selectLocale:(l:Locale)=>void;t:(text:string)=>string;ready:boolean}>({locale:'en',selectLocale:()=>{},t:text=>text,ready:false});
export function LocaleProvider({children}:{children:ReactNode}){
  const [locale,setLocale]=useState<Locale>('en'),[ready,setReady]=useState(false);
  const writes=useRef(Promise.resolve());
  useEffect(()=>{let active=true;void AsyncStorage.getItem(KEY).then(v=>{if(active&&v==='pt-BR')setLocale(v);}).catch(()=>{}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
  function selectLocale(l:Locale){if(!ready)return;setLocale(l);writes.current=writes.current.then(()=>AsyncStorage.setItem(KEY,l)).catch(()=>{});}
  return <Context.Provider value={{locale,selectLocale,ready,t:text=>locale==='pt-BR'?(translations[text]??text):text}}>{children}</Context.Provider>;
}
export function useLocale(){return useContext(Context);}
