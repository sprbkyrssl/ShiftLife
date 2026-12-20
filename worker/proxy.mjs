const SERVICE='https://shiftlife-calendar-service.loyalatoll17.chatgpt.site';
const ORIGIN='https://shiftlife-yers.loyalatoll17.chatgpt.site';
const noCache={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...noCache,'Content-Type':'application/json'}});
export async function proxy(req,env,fetcher=fetch){
 if(req.method!=='POST'||req.headers.get('Origin')!==ORIGIN||!req.headers.get('oai-authenticated-user-id'))return response({error:'unauthorized'},403);
 if(!/^[a-f0-9]{64}$/.test(env.SYNC_KEY??''))return response({error:'service unavailable'},503);
 try{
  const reader=req.body?.getReader();if(!reader)return response({error:'body required'},400);
  let n=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>160000){await reader.cancel();return response({error:'request too large'},413)}parts.push(value)}
  const bytes=new Uint8Array(n);let p=0;for(const b of parts){bytes.set(b,p);p+=b.length}const parsed=JSON.parse(new TextDecoder().decode(bytes));
  if(!['status','enable','update','rotate','revoke'].includes(parsed.action))return response({error:'invalid action'},400);
  // Never forward cookies, identity, journal entries or arbitrary request headers.
  const body={action:parsed.action,token:parsed.token};
  if(parsed.schedule){const s=parsed.schedule;body.schedule=Object.fromEntries(['anchor','cycle','dayStart','dayEnd','nightStart','nightEnd','dayTime','nightTime','dayEnabled','nightEnabled','overrides'].map(k=>[k,s[k]]))}
  const r=await fetcher(SERVICE+'/manage',{method:'POST',headers:{'X-ShiftLife-Sync-Key':env.SYNC_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error'});
  const data=await r.json();return response(data,r.status);
 }catch{return response({error:'calendar unavailable'},503)}
}
