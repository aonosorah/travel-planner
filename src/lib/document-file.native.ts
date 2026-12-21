import type { DocumentPickerAsset } from 'expo-document-picker';
import { File,Paths } from 'expo-file-system';
export async function readDocument(asset:DocumentPickerAsset,limit:number):Promise<ArrayBuffer>{
  const file=new File(asset.uri);
  try{
    if(file.size>limit)throw new Error('Choose a file no larger than 5 MB.');
    return await file.arrayBuffer();
  }finally{
    // DocumentPicker copies to the private app cache. Never delete an original.
    const prefix=Paths.cache.uri.replace(/\/$/,'')+'/';
    if(file.uri.startsWith(prefix)){try{file.delete();}catch{/* OS will eventually clear its cache. */}}
  }
}
