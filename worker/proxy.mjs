const ORIGIN='https://shiftlife-yers.loyalatoll17.chatgpt.site';
const noCache={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...noCache,'Content-Type':'application/json'}});
export async function proxy(req,env){
 // This Site is owner-private: Sites dispatch authenticates browser and service requests.
 // A service request has no visitor ID. Never make this Site public.
 // The non-simple custom header + origin checks prevent cross-site form/fetch writes.
 const origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');
 if(req.method!=='POST'||req.headers.get('X-ShiftLife-Request')!=='1'||(origin&&origin!==ORIGIN)||(site&&site!=='same-origin'))return response({error:'request denied',code:'ORIGIN'},403);
 if(!/^[a-f0-9]{64}$/.test(env.SYNC_KEY??''))return response({error:'service unavailable',code:'CONFIG'},503);
 let parsed;
 try{
  const reader=req.body?.getReader();if(!reader)return response({error:'body required',code:'BODY'},400);
  let n=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>160000){await reader.cancel();return response({error:'request too large',code:'SIZE'},413)}parts.push(value)}
  const bytes=new Uint8Array(n);let p=0;for(const b of parts){bytes.set(b,p);p+=b.length}parsed=JSON.parse(new TextDecoder().decode(bytes));
  if(!parsed||typeof parsed!=='object'||!['status','enable','update','rotate','revoke'].includes(parsed.action))return response({error:'invalid action',code:'ACTION'},400);
 }catch{return response({error:'invalid body',code:'BODY'},400)}
 const body={action:parsed.action,token:parsed.token};
 if(parsed.schedule){const s=parsed.schedule;body.schedule=Object.fromEntries(['anchor','cycle','dayStart','dayEnd','nightStart','nightEnd','dayTime','nightTime','dayEnabled','nightEnabled','overrides'].map(k=>[k,s[k]]))}
 const issued=Date.now(),nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join(''),payload=JSON.stringify(body);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.SYNC_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(issued+'\n'+nonce+'\n'+payload));
 const signature=Array.from(new Uint8Array(sig),x=>x.toString(16).padStart(2,'0')).join('');
 return response({ticket:{issued,nonce,payload,signature}});
}
