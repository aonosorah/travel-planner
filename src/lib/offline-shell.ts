// The production web build caches static resources only. Metro development is unchanged.
export function registerOfflineShell(){
  if(process.env.NODE_ENV==='production'&&typeof navigator!=='undefined'&&'serviceWorker' in navigator){
    void navigator.serviceWorker.register('/gachi-sw.js').catch(()=>{});
  }
}
