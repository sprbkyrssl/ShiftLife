import {addDays,dateInput,shift,shiftTimes,validStamp,validTime} from './model.mjs';
export const reminderDefaults=()=>({dayEnabled:true,nightEnabled:true,dayTime:'21:00',nightTime:'13:00',days:90});
// Old v1 backups need no migration. Preferences are optional, never reset journals.
export const reminderSettings=s=>({...reminderDefaults(),...s.settings.reminders});
export function validateReminderSettings(r){if(!r||typeof r.dayEnabled!=='boolean'||typeof r.nightEnabled!=='boolean'||!validTime(r.dayTime)||!validTime(r.nightTime)||![30,90,365].includes(r.days))throw Error('Проверь настройки напоминаний.');return r}
const wallMinutes=(start,reminder)=>Math.round((Date.parse(start+':00Z')-Date.parse(reminder+':00Z'))/60000);
export function reminderEvents(s,now=dateInput()){
 if(!validStamp(now))throw Error('Некорректная дата экспорта.');
 if(!s.settings.confirmed)throw Error('Сначала подтверди рабочий график.');
 const r=validateReminderSettings(reminderSettings(s));
 if(r.nightEnabled&&r.nightTime>=s.settings.nightStart&&(s.settings.cycle.includes('night')||Object.values(s.overrides).includes('night')))throw Error('Время ночного напоминания должно быть раньше начала ночной смены.');
 const events=[];
 for(let i=0;i<r.days;i++){
  const day=addDays(now.slice(0,10),i),type=shift(s,day);
  if(type==='off'||!r[type+'Enabled'])continue;
  const times=shiftTimes(s,day),reminder=(type==='day'?addDays(day,-1):day)+'T'+r[type+'Time'];
  const advance=wallMinutes(times.start,reminder);
  if(advance<=0||reminder<=now)continue;
  events.push({day,type,...times,reminder,advance});
 }
 return events;
}
const dateStamp=s=>s.replace(/[-:]/g,'')+'00';
const utcStamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
const escapeText=s=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
// Fold each content line at 75 UTF-8 octets per RFC 5545, preserving code points.
export function foldLine(line){const encoder=new TextEncoder();let result='',size=0;for(const c of line){const n=encoder.encode(c).length;if(size+n>75){result+='\r\n ';size=1}result+=c;size+=n}return result}
export function buildCalendar(events,stamp=new Date()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ShiftLife//Shift reminders 1.0//RU','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:ShiftLife'];
 for(const event of events){
  const day=event.type==='day',label=day?'Дневная смена':'Ночная смена';
  const message=(day?'Завтра дневная смена':'Сегодня ночная смена')+' '+event.start.slice(11)+'–'+event.end.slice(11);
  lines.push('BEGIN:VEVENT','UID:shiftlife-'+event.day+'@shiftlife.local','DTSTAMP:'+utcStamp(stamp),'DTSTART:'+dateStamp(event.start),'DTEND:'+dateStamp(event.end),'SUMMARY:'+escapeText(label+' · ShiftLife'),'DESCRIPTION:'+escapeText('Смена '+event.start.slice(11)+'–'+event.end.slice(11)),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+event.advance+'M','DESCRIPTION:'+escapeText(message),'END:VALARM','END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(foldLine).join('\r\n')+'\r\n';
}
