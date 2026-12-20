const ORIGIN='https://shiftlife-yers.loyalatoll17.chatgpt.site';
const K='schedule.json', TOKEN=/^[a-f0-9]{64}$/, TYPE=new Set(['day','night','off']);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{...headers,'Content-Type':'application/json'}});
const day=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const utc=(d,t)=>new Date(Date.parse(d+'T'+t+':00+05:00')).toISOString().replace(/[-:]/g,'').replace('.000','');
const nowDay=now=>new Date(now.getTime()+5*3600000).toISOString().slice(0,10);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
function eq(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
function valid(s){
 if(!s||!day(s.anchor)||!Array.isArray(s.cycle)||s.cycle.length<1||s.cycle.length>31||!s.cycle.every(t=>TYPE.has(t)))throw Error('invalid schedule');
 for(const k of ['dayStart','dayEnd','nightStart','nightEnd','dayTime','nightTime'])if(!time(s[k]))throw Error('invalid time');
 if(s.dayStart===s.dayEnd||s.nightStart===s.nightEnd||typeof s.dayEnabled!=='boolean'||typeof s.nightEnabled!=='boolean'||(s.nightEnabled&&s.nightTime>=s.nightStart))throw Error('invalid reminder');
 if(!s.overrides||Array.isArray(s.overrides)||typeof s.overrides!=='object'||Object.keys(s.overrides).length>5000||Object.entries(s.overrides).some(([d,t])=>!day(d)||!TYPE.has(t)))throw Error('invalid overrides');
 return {anchor:s.anchor,cycle:s.cycle,dayStart:s.dayStart,dayEnd:s.dayEnd,nightStart:s.nightStart,nightEnd:s.nightEnd,dayTime:s.dayTime,nightTime:s.nightTime,dayEnabled:s.dayEnabled,nightEnabled:s.nightEnabled,overrides:s.overrides};
}
function fold(l){let out='',n=0;for(const c of l){const b=new TextEncoder().encode(c).length;if(n+b>75){out+='\r\n ';n=1}out+=c;n+=b}return out}
export function calendar(r,now=new Date()){
 const s=r.schedule,today=nowDay(now),dtstamp=new Date(r.updated).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ShiftLife//Subscription 1.0//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:ShiftLife','X-PUBLISHED-TTL:PT1H'];
 for(let i=-30;i<365;i++){
  const d=add(today,i),diff=Math.round((Date.parse(d)-Date.parse(s.anchor))/86400000),type=Object.hasOwn(s.overrides,d)?s.overrides[d]:s.cycle[((diff%s.cycle.length)+s.cycle.length)%s.cycle.length];
  if(type==='off')continue;
  const isDay=type==='day',start=s[type+'Start'],end=s[type+'End'],endDay=end<=start?add(d,1):d;
  lines.push('BEGIN:VEVENT','UID:shiftlife-'+d+'@shiftlife.local','DTSTAMP:'+dtstamp,'LAST-MODIFIED:'+dtstamp,'SEQUENCE:'+r.revision,'DTSTART:'+utc(d,start),'DTEND:'+utc(endDay,end),'SUMMARY:'+(isDay?'Дневная смена':'Ночная смена')+' · ShiftLife');
  if(s[type+'Enabled']){const a=Date.parse(d+'T'+start+':00Z'),b=Date.parse((isDay?add(d,-1):d)+'T'+s[type+'Time']+':00Z');lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+Math.round((a-b)/60000)+'M','DESCRIPTION:'+(isDay?'Завтра дневная смена':'Сегодня ночная смена'),'END:VALARM')}
  lines.push('END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
}
async function read(env){const o=await env.BUCKET.get(K);return o?{record:await o.json(),etag:o.etag}:null}
async function body(req){const reader=req.body?.getReader();if(!reader)throw Error('body');let n=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>160000){await reader.cancel();throw Error('size')}parts.push(value)}const a=new Uint8Array(n);let p=0;for(const b of parts){a.set(b,p);p+=b.length}return JSON.parse(new TextDecoder().decode(a))}
async function verifyTicket(t,key,now=Date.now()){
 if(!t||!Number.isSafeInteger(t.issued)||t.issued>now+5000||now-t.issued>60000||!/^[a-f0-9]{32}$/.test(t.nonce??'')||!TOKEN.test(t.signature??'')||typeof t.payload!=='string'||t.payload.length>140000)return null;
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const signature=Uint8Array.from(t.signature.match(/../g),c=>parseInt(c,16));
 const valid=await crypto.subtle.verify('HMAC',k,signature,new TextEncoder().encode(t.issued+'\n'+t.nonce+'\n'+t.payload));
 return valid?{body:JSON.parse(t.payload),issued:t.issued}:null;
}
function cors(r,req){if(req.headers.get('Origin')!==ORIGIN)return r;const h=new Headers(r.headers);h.set('Access-Control-Allow-Origin',ORIGIN);h.set('Vary','Origin');return new Response(r.body,{status:r.status,headers:h})}
async function handle(req,env){

 try{
  const u=new URL(req.url),match=u.pathname.match(/^\/calendar\/([a-f0-9]{64})\.ics$/);
  if(req.method==='GET'&&u.pathname==='/health')return json({ok:true});
  if((req.method==='GET'||req.method==='HEAD')&&match){const x=await read(env);if(!x||!x.record.active||!eq(match[1],x.record.token))return new Response('Not found',{status:404,headers});return new Response(req.method==='HEAD'?null:calendar(x.record),{headers:{...headers,'Content-Type':'text/calendar; charset=utf-8'}})}
  if(req.method==='OPTIONS'&&u.pathname==='/manage'&&req.headers.get('Origin')===ORIGIN)return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'300'}});
  if(req.method!=='POST'||u.pathname!=='/manage'||!TOKEN.test(env.SYNC_KEY??''))return json({error:'not found'},404);
  let b,issued=0;
  const origin=req.headers.get('Origin');
  if(origin===ORIGIN){const t=await verifyTicket(await body(req),env.SYNC_KEY);if(!t)return json({error:'invalid ticket',code:'TICKET'},403);b=t.body;issued=t.issued}
  else if(!origin&&eq(req.headers.get('X-ShiftLife-Sync-Key'),env.SYNC_KEY)){b=await body(req)}
  else return json({error:'not found'},404);
  if(!b||typeof b!=='object')return json({error:'invalid action'},400);
  const x=await read(env),old=x?.record;

  if(b.action==='status')return json({active:!!old?.active,token:old?.active?old.token:null,updated:old?.updated??null});
  if(issued&&issued<=(old?.lastGrantAt??0))return json({error:'expired or replayed request',code:'REPLAY'},409);
  if(!['enable','update','rotate','revoke'].includes(b.action))return json({error:'invalid action'},400);
  if(b.action==='enable'&&old?.active)return json({error:'already active'},409);
  if(b.action!=='enable'&&(!old?.active||!eq(b.token,old.token)))return json({error:'stale subscription'},409);
  const r=b.action==='revoke'?{active:false,token:null,schedule:null,revision:(old?.revision??0)+1,updated:new Date().toISOString()}:{active:true,token:b.action==='update'?old.token:token(),schedule:valid(b.schedule),revision:(old?.revision??0)+1,updated:new Date().toISOString()};
  const same=b.action==='update'&&JSON.stringify(old.schedule)===JSON.stringify(r.schedule);
  if(same&&!issued)return json({active:true,token:old.token,updated:old.updated});
  if(same){r.revision=old.revision;r.updated=old.updated;}
  r.lastGrantAt=Math.max(issued,old?.lastGrantAt??0);
  const put=await env.BUCKET.put(K,JSON.stringify(r),{onlyIf:x?{etagMatches:x.etag}:{etagDoesNotMatch:'*'}});
  if(!put)return json({error:'concurrent update'},409);
  return json({active:r.active,token:r.token,updated:r.updated});
 }catch{return json({error:'invalid request or unavailable'},400)}
}
export default {async fetch(req,env){const r=await handle(req,env);return new URL(req.url).pathname==='/manage'?cors(r,req):r}};
