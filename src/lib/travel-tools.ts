import type {City} from './trip-map';
export const currencies=['BRL','USD','EUR','GBP','KRW','JPY','CAD','AUD','CHF','MXN','RON','CNY','INR','THB','ARS','CLP','COP','PEN','ZAR','TRY','SGD','HKD','NZD'] as const;
export async function getRate(from:string,to:string){
  if(!currencies.some(c=>c===from)||!currencies.some(c=>c===to))throw new Error('Choose a supported currency.');
  if(from===to)return {rate:1,date:new Date().toISOString().slice(0,10)};
  const r=await fetch('https://api.frankfurter.dev/v2/rates?base='+encodeURIComponent(from)+'&quotes='+encodeURIComponent(to));
  if(!r.ok)throw new Error('Exchange rates unavailable. Try again later.');
  const rows=await r.json() as {base:string;quote:string;date:string;rate:number}[];
  const row=Array.isArray(rows)?rows.find(x=>x.base===from&&x.quote===to):undefined;
  if(!row||!Number.isFinite(row.rate)||row.rate<=0)throw new Error('Exchange rate unavailable.');
  return {rate:row.rate,date:row.date};
}
export type ForecastDay={date:string;min:number;max:number;rain:number};
export async function getForecast(city:City):Promise<ForecastDay[]>{
  const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+city.lat+'&longitude='+city.lon+'&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=7');
  if(!r.ok)throw new Error('Weather forecast unavailable.');
  const d=(await r.json()).daily;
  if(!d||!Array.isArray(d.time))throw new Error('Weather forecast unavailable.');
  return d.time.map((date:string,i:number)=>({date,min:d.temperature_2m_min[i],max:d.temperature_2m_max[i],rain:d.precipitation_probability_max[i]})).filter((x:ForecastDay)=>Number.isFinite(x.min)&&Number.isFinite(x.max)&&Number.isFinite(x.rain));
}
