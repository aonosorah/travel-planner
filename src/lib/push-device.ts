export const nativePushAvailable=false;
export async function enableDevicePush():Promise<void>{throw new Error('Push requires a configured native development or store build.');}
export async function disableDevicePush():Promise<void>{}
export async function devicePushEnabled():Promise<boolean>{return false;}
