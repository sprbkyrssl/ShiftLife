import {reminderSettings} from './reminders.mjs';
const KEY='shiftlife:calendar-sync:v1',BASE='https://shiftlife-calendar-service.loyalatoll17.chatgpt.site';
export function schedulePayload(s){if(!s.settings.confirmed)throw Error('Сначала подтверди график');const c=s.settings,r=reminderSettings(s);if(r.nightEnabled&&r.nightTime>=c.nightStart)throw Error('Время напоминания должно быть раньше начала ночной смены');return {anchor:c.anchor,cycle:c.cycle,dayStart:c.dayStart,dayEnd:c.dayEnd,nightStart:c.nightStart,nightEnd:c.nightEnd,dayTime:r.dayTime,nightTime:r.nightTime,dayEnabled:r.dayEnabled,nightEnabled:r.nightEnabled,overrides:s.overrides}}
export function createSync(getState,onChange=()=>{},storage=localStorage,request=fetch){
 let token=null,updated=null,message='',last='',chain=Promise.resolve(),busy=false;
 try{token=storage.getItem(KEY);if(!/^[a-f0-9]{64}$/.test(token??''))token=null}catch{}
 const info=()=>({active:!!token,url:token?BASE+'/calendar/'+token+'.ics':null,updated,message,busy});
 function signal(m){message=m;onChange(info())}
 async function api(action,sendSchedule){
 const body={action,token};if(sendSchedule)body.schedule=schedulePayload(getState());
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 let r,d;
 try{
  r=await request('/api/calendar-sync',{method:'POST',headers:{'Content-Type':'application/json','X-ShiftLife-Request':'1'},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin',signal:controller.signal});
  try{d=await r.json()}catch{throw Error('Сервис вернул неожиданный ответ (HTTP '+r.status+'). Обнови страницу и повтори.')}
  if(r.ok){
   if(!d.ticket)throw Error('Сервис не выдал разрешение. Обнови страницу.');
   r=await request(BASE+'/manage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d.ticket),cache:'no-store',credentials:'omit',signal:controller.signal});
   try{d=await r.json()}catch{throw Error('Календарный сервер вернул неожиданный ответ (HTTP '+r.status+').')}
  }
 }catch(e){if(e.name==='AbortError')throw Error('Сервис не ответил вовремя. Повтори позже.');if(e instanceof TypeError)throw Error('Нет соединения с сервисом. Проверь интернет.');throw e}finally{clearTimeout(timer)}
 if(!r.ok){const tip=d.error==='stale subscription'?'Подписка отозвана. Отключи её здесь и подключи заново.':d.error==='already active'?'Подписка уже существует. Используй «Восстановить подключение».':d.code==='ORIGIN'?'Обнови приложение и попробуй снова.':r.status===401?'Войди в ShiftLife заново.':'Не удалось синхронизировать. Повтори позже.';throw Error(tip+' ('+(typeof d.code==='string'&&/^[A-Z0-9_]{1,40}$/.test(d.code)?d.code:'HTTP '+r.status)+')')}
 if(typeof d.active!=='boolean'||(d.active&&!/^[a-f0-9]{64}$/.test(d.token??'')))throw Error('Некорректный ответ календарного сервиса.');
 return d
 }
 function save(d){token=d.active?d.token:null;updated=d.updated;try{if(token)storage.setItem(KEY,token);else storage.removeItem(KEY)}catch{signal('Не удалось сохранить подключение на устройстве.')} }
 function run(fn){chain=chain.catch(()=>{}).then(async()=>{busy=true;signal('Синхронизация…');try{await fn();signal(token?'График отправлен. iPhone обновляет календарь по своему расписанию.':'Подписка отключена.')}catch(e){signal(e.message)}finally{busy=false;onChange(info())}});return chain}
 const sync=()=>{if(!token)return Promise.resolve();let snapshot;try{snapshot=JSON.stringify(schedulePayload(getState()))}catch(e){signal(e.message);return Promise.resolve()}if(snapshot===last)return Promise.resolve();return run(async()=>{if(!token)return;const payload=JSON.stringify(schedulePayload(getState()));if(payload===last)return;save(await api('update',true));last=payload})};
 return {info,sync,enable:()=>run(async()=>{const payload=JSON.stringify(schedulePayload(getState()));save(await api('enable',true));last=payload}),recover:()=>run(async()=>{const d=await api('status',false);if(!d.active)throw Error('Активная подписка не найдена.');save(d);last='';}),rotate:()=>run(async()=>{const payload=JSON.stringify(schedulePayload(getState()));save(await api('rotate',true));last=payload}),revoke:()=>run(async()=>{save(await api('revoke',false));last=''}),forget:()=>{token=null;last='';try{storage.removeItem(KEY)}catch{}signal('Подключение удалено на этом устройстве.');}};
}
