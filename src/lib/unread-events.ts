// A successful read should update the browser tab immediately, without waiting
// for the next poll. Native builds do not use browser events.
export const UNREAD_CHANGED='gachi:unread-changed';
export function notifyUnreadChanged(){
  if(typeof document!=='undefined')document.dispatchEvent(new Event(UNREAD_CHANGED));
}
