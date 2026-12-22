// Private scheduled endpoint, never call from any app client.
import {createClient} from 'npm:@supabase/supabase-js@2.121.0';
Deno.serve(async req=>{
  const secret=Deno.env.get('GACHI_PUSH_SECRET');
  if(req.method!=='POST'||!secret||req.headers.get('Authorization')!=='Bearer '+secret)return new Response('Unauthorized',{status:401});
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const batch=await admin.rpc('claim_push_batch');
  if(batch.error)return new Response('Queue unavailable',{status:500});
  const rows=batch.data??[];
  if(!rows.length)return Response.json({sent:0});
  try{
    const headers:Record<string,string>={'Content-Type':'application/json'};
    const token=Deno.env.get('EXPO_ACCESS_TOKEN');if(token)headers.Authorization='Bearer '+token;
    const r=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers,body:JSON.stringify(rows.map(row=>({to:row.token,title:'Gachi',body:'You have a new notification. / Você tem uma nova notificação.',channelId:'gachi',sound:'default'})))});
    if(!r.ok)return new Response('Push provider unavailable',{status:502});
    const result=await r.json();
    if(!Array.isArray(result.data)||result.data.length!==rows.length)return new Response('Unexpected provider response',{status:502});
    let sent=0;
    for(let i=0;i<rows.length;i++){
      const ticket=result.data[i],row=rows[i];
      if(ticket.status==='ok'){
        const deleted=await admin.from('push_outbox').delete().eq('id',row.id);
        if(!deleted.error)sent++;
      }else if(ticket.details?.error==='DeviceNotRegistered'){
        await admin.from('push_devices').delete().eq('token',row.token);
      }
    }
    return Response.json({sent,claimed:rows.length});
  }catch{return new Response('Push dispatch failed',{status:502});}
});
