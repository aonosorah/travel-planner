import type { DocumentPickerAsset } from 'expo-document-picker';

// Browser File from the picker; native implementation is in document-file.native.ts.
export async function readDocument(asset:DocumentPickerAsset,limit:number):Promise<ArrayBuffer>{
  if(!asset.file)throw new Error('The browser could not read the selected file.');
  if(asset.file.size>limit)throw new Error('Choose a file no larger than 5 MB.');
  return asset.file.arrayBuffer();
}
