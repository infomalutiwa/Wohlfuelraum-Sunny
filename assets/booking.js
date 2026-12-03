(()=>{
/* Terminbuchung: mehrere Leistungen wählen, nur freie Zeiten innerhalb der Öffnungszeiten,
   direkt verbindlich buchen. Termine liegen auf dem eigenen Server (api/termine.php, ALL-INKL).
   Öffnungszeiten und Leistungen kommen aus api/booking-config.php. */
const C=window.SUNNY_BOOKING,root=document.getElementById('bk');
if(!C||!root)return;
const BLOCK=15,API=C.api||'/api/termine.php';
const $=(s,r=root)=>r.querySelector(s);
const st={svcs:[],day:null,slot:null,busy:null};
const t0=Date.now();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDur=m=>{const h=Math.floor(m/60),r=m%60;return (h?h+' Std.':'')+(h&&r?' ':'')+(r?r+' Min.':'')};
const fmtT=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const toMin=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const longDay=s=>new Date(s+'T00:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'});
const total=()=>st.svcs.reduce((a,s)=>a+s.minutes,0);
const price=()=>st.svcs.some(s=>s.price==null)?null:st.svcs.reduce((a,s)=>a+s.price,0);
const roundUp=m=>Math.ceil(m/BLOCK)*BLOCK;
const tooLong=()=>C.maxMinutes&&roundUp(total())>C.maxMinutes;

/* Leistungen: mehrere gleichzeitig wählbar */
const sv=$('#bk-svc');
const chip=s=>`<button type="button" class="chip" data-id="${s.id}" aria-pressed="false">${esc(s.name)}<small>ca. ${fmtDur(s.minutes)}${s.price!=null?' · '+s.price+' €':''}</small></button>`;
const cats=[...new Set(C.services.map(s=>s.cat||''))];
sv.innerHTML=cats.length>1?cats.map((c,i)=>`<details class="svc-cat"${i?'':' open'}><summary>${esc(c)}<span class="svc-n" hidden></span></summary><div class="chips">${C.services.filter(s=>(s.cat||'')===c).map(chip).join('')}</div></details>`).join(''):C.services.map(chip).join('');
const marks=()=>sv.querySelectorAll('.svc-cat').forEach(d=>{const n=d.querySelectorAll('.chip[aria-pressed=true]').length,b=d.querySelector('.svc-n');b.hidden=!n;b.textContent=n+' gewählt'});

/* Tage: zeigt pro Tag, ob noch etwas frei ist (Belegung für den ganzen Zeitraum in einer Anfrage) */
const dy=$('#bk-days'),today=new Date();today.setHours(0,0,0,0);
const days=[...Array(C.daysAhead||28)].map((_,i)=>{const d=new Date(today);d.setDate(d.getDate()+i);return d});
const info=C.closedInfo||{},closed=new Set([...(C.closed||[]),...Object.keys(info)]);
const short=x=>x.kind==='urlaub'?'Urlaub':x.kind==='feiertag'?'Feiertag':'zu';
let range=null;
function freeCount(dateStr,minutes){
  const d=new Date(dateStr+'T00:00'),h=C.hours[d.getDay()];if(!h||!range)return null;
  const busy=new Set(range[dateStr]||[]),need=roundUp(minutes),earliest=Date.now()+(C.minLead??60)*60000;let n=0;
  for(const r of h)for(let m=r[0]*60;m+need<=r[1]*60;m+=C.slotStep){
    const t=new Date(d);t.setMinutes(m);if(t.getTime()<earliest)continue;
    let free=true;for(let b=m;b<m+need;b+=BLOCK)if(busy.has(b)){free=false;break}
    if(free)n++;
  }
  return n;
}
function renderDays(){
  const need=st.svcs.length&&!tooLong()?total():C.slotStep||30;
  dy.innerHTML=days.map(d=>{
    const ds=iso(d),ci=info[ds],open=!!C.hours[d.getDay()]&&!closed.has(ds),n=open?freeCount(ds,need):0;
    const full=open&&n===0,few=open&&n!=null&&n>0&&n<=2;
    const stt=ci?short(ci):!C.hours[d.getDay()]?'':full?'belegt':few?'wenig frei':n?'frei':'';
    const cls=ci?(ci.kind==='urlaub'?' vac':' shut'):full?' full':few?' few':n?' free':'';
    const lbl=d.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})+(ci?', '+ci.label:!open?', geschlossen':full?', ausgebucht':few?', nur noch wenige Zeiten frei':n?', freie Zeiten':'');
    return `<button type="button" class="day${cls}" data-d="${ds}" aria-pressed="${st.day===ds}" ${open&&!full?'':'disabled'} aria-label="${esc(lbl)}" title="${esc(ci?ci.label:'')}"><span>${d.toLocaleDateString('de-DE',{weekday:'short'})}</span><b>${d.getDate()}</b><span>${d.toLocaleDateString('de-DE',{month:'short'})}</span><i class="st">${esc(stt)}</i></button>`}).join('');
  if(st.day&&dy.querySelector(`[data-d="${st.day}"]:disabled`)){st.day=null}
}
/* Hinweis auf Urlaub/Schließtage im buchbaren Zeitraum */
(function(){
  const box=document.createElement('p');box.className='bk-closed';
  const runs=[];let cur=null;
  for(const d of days){const ds=iso(d),ci=info[ds];
    if(ci&&ci.kind!=='feiertag'){if(cur&&cur.label===ci.label&&(d-cur.end)<=86400000*1.5)cur.end=d;else runs.push(cur={label:ci.label,start:d,end:d})}}
  if(!runs.length)return;
  const f=d=>d.toLocaleDateString('de-DE',{day:'numeric',month:'long'});
  box.textContent=runs.map(r=>(r.label==='Urlaub'?'Urlaub':'Geschlossen')+(+r.start===+r.end?' am '+f(r.start):' vom '+f(r.start)+' bis '+f(r.end))).join(' · ')+'. An diesen Tagen ist keine Online-Buchung möglich.';
  dy.before(box);
})();
async function loadRange(){
  try{const r=await fetch(`${API}?a=busy&from=${iso(days[0])}&to=${iso(days[days.length-1])}`,{cache:'no-store'});const j=await r.json();if(r.ok&&j.ok){range=j.busy;renderDays()}}catch(e){}
}
renderDays();loadRange();

/* Belegte Blöcke eines Tages laden */
async function busyFor(dateStr){
  const r=await fetch(`${API}?a=busy&d=${dateStr}`,{cache:'no-store'});
  const j=await r.json();if(!r.ok||!j.ok)throw new Error('busy');
  return new Set(j.busy);
}
async function slotsFor(dateStr,minutes){
  const d=new Date(dateStr+'T00:00'),h=C.hours[d.getDay()];if(!h)return [];
  const busy=await busyFor(dateStr),need=roundUp(minutes),out=[];
  const earliest=Date.now()+(C.minLead??60)*60000;
  for(const r of h)for(let m=r[0]*60;m+need<=r[1]*60;m+=C.slotStep){
    const t=new Date(d);t.setMinutes(m);
    if(t.getTime()<earliest)continue;
    let free=true;for(let b=m;b<m+need;b+=BLOCK)if(busy.has(b)){free=false;break}
    if(free)out.push(fmtT(m));
  }
  return out;
}
let req=0;
async function renderSlots(){
  const box=$('#bk-slots'),my=++req;st.slot=null;
  if(tooLong()){box.innerHTML=`<p class="none">Das sind zusammen mehr als ${fmtDur(C.maxMinutes)} Behandlungszeit. So lange Termine bitte telefonisch oder per WhatsApp vereinbaren: <a href="tel:+491733098632">0173\u00a03098632</a>. Oder wähle weniger Behandlungen.</p>`;update();return}
  if(!st.svcs.length||!st.day){box.innerHTML='<p class="none">Wähle zuerst Leistung und Tag.</p>';update();return}
  box.innerHTML='<p class="none">Lade freie Zeiten …</p>';update();
  try{const s=await slotsFor(st.day,total());if(my!==req)return;
    box.innerHTML=s.length?s.map(t=>`<button type="button" class="slot" data-t="${t}" aria-pressed="false">${t}</button>`).join(''):'<p class="none">An diesem Tag ist für diese Dauer nichts mehr frei. Bitte wähle einen anderen Tag.</p>';
  }catch(e){if(my!==req)return;box.innerHTML='<p class="none">Die freien Zeiten konnten nicht geladen werden. Bitte ruf uns kurz an: 0173\u00a03098632.</p>'}
  update();
}
function update(){
  const sum=$('#bk-sum');
  if(!st.svcs.length){sum.hidden=true;$('#bk-go').disabled=false;return}
  sum.hidden=false;
  const m=total(),p=price();
  const when=st.day?longDay(st.day)+(st.slot?`, ${st.slot}–${fmtT(toMin(st.slot)+roundUp(m))} Uhr`:''):'noch offen';
  const list=st.svcs.map(s=>`<div><span>${esc(s.name)}</span><span>${s.price!=null?s.price+' €':'nach Behandlung'}</span></div>`).join('');
  sum.innerHTML=`${list}<div class="tot"><span>Dauer gesamt</span><span>ca. ${fmtDur(m)}</span></div><div><span>Termin</span><span>${when}</span></div><div><span>Preis gesamt</span><span>${p!=null?'<b>'+p+' €</b>':'ab '+st.svcs.reduce((a,s)=>a+(s.price||0),0)+' €, Design nach Aufwand'}</span></div><p style="font-size:.86rem;color:var(--mut)">Bezahlt wird vor Ort. Bitte sag rechtzeitig ab, wenn du nicht kommen kannst.</p>`;
  $('#bk-go').textContent='Termin verbindlich buchen';
}
root.addEventListener('click',e=>{
  const c=e.target.closest('.chip'),d=e.target.closest('.day'),t=e.target.closest('.slot');
  if(c){const s=C.services.find(x=>x.id===c.dataset.id),on=st.svcs.includes(s);
    st.svcs=on?st.svcs.filter(x=>x!==s):[...st.svcs,s];c.setAttribute('aria-pressed',!on);marks();renderDays();renderSlots()}
  if(d){st.day=d.dataset.d;dy.querySelectorAll('.day').forEach(x=>x.setAttribute('aria-pressed',x===d));renderSlots()}
  if(t){st.slot=t.dataset.t;$('#bk-slots').querySelectorAll('.slot').forEach(x=>x.setAttribute('aria-pressed',x===t));update()}
});

/* Kalendereintrag für die Kundin */
function ics(b){
  const dt=(date,min)=>date.replace(/-/g,'')+'T'+pad(Math.floor(min/60))+pad(min%60)+'00';
  const txt=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Wohlfuehlraum Sunny//DE','BEGIN:VEVENT','UID:'+b.id+'@wohlfuehlraum-sunny.de',
    'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART;TZID=Europe/Berlin:'+dt(b.date,b.start),'DTEND;TZID=Europe/Berlin:'+dt(b.date,b.end),
    'SUMMARY:Wohlfühlraum Sunny: '+b.services.join(', '),'LOCATION:Müßmattstraße 22\\, 79618 Rheinfelden (Baden)','DESCRIPTION:Absage bitte telefonisch: 0173\u00a03098632','END:VEVENT','END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([txt],{type:'text/calendar'}));
}
function done(b){
  root.innerHTML=`<div class="bk-done" role="status" tabindex="-1"><span class="ok">✓</span><h3>Dein Termin ist gebucht</h3>
  <p><b>${esc(longDay(b.date))}, ${fmtT(b.start)}–${fmtT(b.end)} Uhr</b><br>${b.services.map(esc).join(', ')}</p>
  ${b.email?`<p>Eine Bestätigung mit allen Details schicken wir an <b>${esc(b.email)}</b>.</p>`:''}
  <p>Wir freuen uns auf dich, ${esc(b.name)}! Musst du absagen oder verschieben, ruf bitte an: <a href="tel:+491733098632">0173\u00a03098632</a>.</p>
  <div class="cta"><a class="btn btn-dark" href="${ics(b)}" download="termin-wohlfuehlraum-sunny.ics">In meinen Kalender</a><a class="btn btn-line" href="index.html">Zur Startseite</a></div></div>`;
  document.body.classList.add('booked');
  const h=document.querySelector('.book-page h1');if(h)h.textContent='Danke für deine Buchung';
  document.getElementById('termin').scrollIntoView({behavior:'smooth',block:'start'});
  root.querySelector('.bk-done').focus({preventScroll:true});
}

root.addEventListener('submit',async e=>{
  e.preventDefault();const err=$('#bk-err'),f=new FormData(root);err.textContent='';
  if(tooLong()){err.textContent='So lange Termine bitte telefonisch vereinbaren: 0173\u00a03098632.';return}
  if(!st.svcs.length||!st.day||!st.slot){err.textContent='Bitte wähle Leistung, Tag und Uhrzeit.';return}
  const name=String(f.get('name')||'').trim(),phone=String(f.get('phone')||'').trim(),email=String(f.get('email')||'').trim(),note=String(f.get('note')||'').trim();
  if(!name){err.textContent='Bitte gib deinen Namen an.';return}
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){err.textContent='Bitte prüfe deine E-Mail-Adresse.';return}
  if(phone.replace(/\D/g,'').length<6){err.textContent='Bitte gib deine Telefonnummer an, damit wir dich bei Fragen erreichen.';return}
  if(!$('#bk-ok').checked){err.textContent='Bitte bestätige die Datenschutzerklärung.';return}
  const go=$('#bk-go');go.disabled=true;go.textContent='Wird gebucht …';
  try{
    const r=await fetch(API+'?a=book',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({services:st.svcs.map(s=>s.id),date:st.day,start:toMin(st.slot),name,phone,email,note,website:String(f.get('hp_web')||''),t:Date.now()-t0})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.ok)throw new Error(j.error||'x');
    done({id:j.id,name,email:j.mailed?email:'',date:j.date,start:j.start,end:j.end,services:j.services});
  }catch(x){
    go.disabled=false;update();
    const m={taken:'Diese Uhrzeit wurde gerade von jemand anderem gebucht. Bitte wähle eine andere Zeit.',
      lead:'Diese Uhrzeit ist zu kurzfristig. Bitte wähle eine spätere Zeit.',email:'Bitte prüfe deine E-Mail-Adresse.',
      rate:'Zu viele Buchungen von diesem Gerät. Bitte ruf uns kurz an: 0173\u00a03098632.',
      limit:'Du hast schon 3 offene Termine bei uns. Für weitere Termine ruf uns bitte kurz an: 0173\u00a03098632.',
      fast:'Bitte prüfe kurz deine Angaben und tippe dann noch einmal auf „Termin verbindlich buchen“.',
      phone:'Bitte prüfe deine Telefonnummer.',hours:'Diese Zeit ist leider nicht buchbar. Bitte wähle eine andere.',
      long:'So lange Termine bitte telefonisch vereinbaren: 0173\u00a03098632.'}[x.message];
    err.textContent=m||'Das hat nicht geklappt. Bitte versuche es erneut oder ruf uns an: 0173\u00a03098632.';
    if(['taken','lead','hours'].includes(x.message)){loadRange();renderSlots()} // nur wenn die Zeit wirklich weg ist, sonst bleibt die Auswahl stehen
  }
});
update();renderSlots();
})();
