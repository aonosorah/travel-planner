export async function printPdf(html:string){
  const win=window.open('','_blank');
  if(!win)throw new Error('Allow popups to print the itinerary.');
  win.opener=null;
  win.document.open();win.document.write(html);win.document.close();
  win.focus();win.print();
}
export async function shareCalendar(content:string){
  const url=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='gachi-itinerary.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
