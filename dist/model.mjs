export const types={day:{name:'Дневная',color:'amber'},night:{name:'Ночная',color:'violet'},off:{name:'Выходной',color:'muted'}};
export const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const dateInput=(d=new Date())=>dateKey(d)+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
export const parseDay=s=>new Date(s+'T12:00:00');
export const addDays=(s,n)=>{let d=parseDay(s);d.setDate(d.getDate()+n);return dateKey(d)};
export const dayDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
export const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const validStamp=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)&&validDay(s.slice(0,10))&&validTime(s.slice(11));
export const uid=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2)+Date.now();
export const fresh=(today=dateKey())=>({version:1,settings:{anchor:today,confirmed:false,cycle:['day','off','night','off'],dayStart:'08:00',dayEnd:'20:00',nightStart:'20:00',nightEnd:'08:00',sleepGoal:8,caffeineGap:6,bedtime:'23:00'},overrides:{},sleep:[],caffeine:[],mood:[]});
export const sleepHours=e=>(new Date(e.end)-new Date(e.start))/3600000;
export const shiftHours=(s,t)=>{if(t==='off')return 0;let a=s[t+'Start'].split(':').map(Number),b=s[t+'End'].split(':').map(Number);return ((b[0]*60+b[1]-a[0]*60-a[1]+1440)%1440)/60};
export function shift(s,d){if(Object.hasOwn(s.overrides,d))return s.overrides[d];const c=s.settings.cycle,n=dayDiff(d,s.settings.anchor);return c[((n%c.length)+c.length)%c.length]}
export function shiftTimes(s,d){let t=shift(s,d);if(t==='off')return null;let a=s.settings[t+'Start'],b=s.settings[t+'End'];return {start:d+'T'+a,end:(b<=a?addDays(d,1):d)+'T'+b}}
export const sleepOn=(s,d)=>s.sleep.filter(e=>e.end.slice(0,10)===d).reduce((n,e)=>n+sleepHours(e),0);
export const caffeineOn=(s,d)=>s.caffeine.filter(e=>e.time.slice(0,10)===d).reduce((n,e)=>n+e.mg,0);
export const moodOn=(s,d)=>s.mood.find(e=>e.date===d);
export function period(s,start,end){let days=dayDiff(end,start)+1;let rows=Array.from({length:days},(_,i)=>{let date=addDays(start,i),t=shift(s,date);return {date,t,hours:shiftHours(s.settings,t),sleep:sleepOn(s,date),caffeine:caffeineOn(s,date),mood:moodOn(s,date)}});let logged=rows.filter(r=>s.sleep.some(e=>e.end.slice(0,10)===r.date));let moods=rows.filter(r=>r.mood);return {rows,work:rows.reduce((a,r)=>a+r.hours,0),day:rows.filter(r=>r.t==='day').length,night:rows.filter(r=>r.t==='night').length,off:rows.filter(r=>r.t==='off').length,sleepDays:logged.length,average:logged.length?logged.reduce((a,r)=>a+r.sleep,0)/logged.length:null,sleepTotal:logged.reduce((a,r)=>a+r.sleep,0),coffee:rows.reduce((a,r)=>a+r.caffeine,0),mood:moods.length?moods.reduce((a,r)=>a+r.mood.energy,0)/moods.length:null}}
export function recovery(s,d){let m=moodOn(s,d),hasSleep=s.sleep.some(e=>e.end.slice(0,10)===d);if(!m||!hasSleep)return null;let sleep=Math.min(1,sleepOn(s,d)/s.settings.sleepGoal);return Math.round(100*(.6*sleep+.4*(m.energy-1)/4))}
export function validate(s){
 const ok=(v,msg)=>{if(!v)throw Error(msg)};const number=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;const label=(v,max=120)=>typeof v==='string'&&v.length<=max;const type=t=>Object.hasOwn(types,t);
 ok(s&&s.version===1&&s.settings,'Неверная версия резервной копии.');let c=s.settings;
 ok(validDay(c.anchor)&&typeof c.confirmed==='boolean'&&Array.isArray(c.cycle)&&c.cycle.length>=1&&c.cycle.length<=31&&c.cycle.every(type),'Проверьте цикл и дату начала.');
 for(let k of ['dayStart','dayEnd','nightStart','nightEnd','bedtime'])ok(validTime(c[k]),'Некорректное время.');ok(shiftHours(c,'day')>0&&shiftHours(c,'night')>0,'Начало и конец смены должны отличаться.');
 if(Object.hasOwn(c,'reminders')){const r=c.reminders;ok(r&&typeof r.dayEnabled==='boolean'&&typeof r.nightEnabled==='boolean'&&validTime(r.dayTime)&&validTime(r.nightTime)&&[30,90,365].includes(r.days),'Некорректные настройки напоминаний.');}
 ok(number(c.sleepGoal,1,24)&&number(c.caffeineGap,0,24),'Некорректная цель или интервал.');
 ok(s.overrides&&typeof s.overrides==='object'&&!Array.isArray(s.overrides)&&Object.keys(s.overrides).length<=5000&&Object.entries(s.overrides).every(([d,t])=>validDay(d)&&type(t)),'Некорректные изменения смен.');
 for(let list of ['sleep','caffeine','mood'])ok(Array.isArray(s[list])&&s[list].length<=20000&&s[list].every(e=>e&&typeof e.id==='string'&&e.id.length>0&&e.id.length<=100)&&new Set(s[list].map(e=>e.id)).size===s[list].length,'Некорректный журнал: '+list);
 for(let e of s.sleep)ok(validStamp(e.start)&&validStamp(e.end)&&sleepHours(e)>0&&sleepHours(e)<=24&&number(e.quality,1,5)&&label(e.note,500),'Некорректная запись сна.');
 let sleeps=[...s.sleep].sort((a,b)=>a.start.localeCompare(b.start));for(let i=1;i<sleeps.length;i++)ok(sleeps[i].start>=sleeps[i-1].end,'Интервалы сна пересекаются.');
 for(let e of s.caffeine)ok(validStamp(e.time)&&label(e.drink)&&e.drink.trim().length>0&&number(e.mg,0,2000),'Некорректная запись кофеина.');
 ok(new Set(s.mood.map(e=>e.date)).size===s.mood.length,'Повторяющиеся записи самочувствия.');
 for(let e of s.mood)ok(validDay(e.date)&&Number.isInteger(e.energy)&&number(e.energy,1,5)&&label(e.note,500),'Некорректное самочувствие.');
 return s
}
