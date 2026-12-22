import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {File,Paths} from 'expo-file-system';
export async function printPdf(html:string){
  if(!await Sharing.isAvailableAsync())throw new Error('Sharing unavailable on this device.');
  const result=await Print.printToFileAsync({html});
  try{await Sharing.shareAsync(result.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf'});}
  finally{try{new File(result.uri).delete();}catch{}}
}
export async function shareCalendar(content:string){
  if(!await Sharing.isAvailableAsync())throw new Error('Sharing unavailable on this device.');
  const file=new File(Paths.cache,'gachi-'+Date.now()+'.ics');
  file.create();file.write(content);
  try{await Sharing.shareAsync(file.uri,{mimeType:'text/calendar',UTI:'com.apple.ical.ics'});}
  finally{try{file.delete();}catch{}}
}
