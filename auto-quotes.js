(() => {
"use strict";
const dayBerlin=s=>s?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s)):'';
const cents=n=>Math.round((n+Number.EPSILON)*100)/100;
function referenceDate(now=new Date()){
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',hourCycle:'h23'}).format(now));
 let day=new Date(dayBerlin(now)+'T12:00:00Z');if(hour<18)day.setUTCDate(day.getUTCDate()-1);
 const iso=d=>d.toISOString().slice(0,10);
 function easter(y){let a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),v=h+l-7*m+114;return Date.UTC(y,Math.floor(v/31)-1,v%31+1,12);}
 while([0,6].includes(day.getUTCDay())||['01-01','05-01','12-24','12-25','12-26','12-31'].includes(iso(day).slice(5))||[-2,1].some(n=>day.getTime()===easter(day.getUTCFullYear())+n*86400000))day.setUTCDate(day.getUTCDate()-1);
 return iso(day);
}
function sortedQuotes(qs){return [...qs].sort((a,b)=>(b.quote_date||'').localeCompare(a.quote_date||'')||(b.observed_at||'').localeCompare(a.observed_at||''))}
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
function eligible(q,today){return validDate(q.quote_date)&&q.quote_date<=today&&q.quality==='dated'&&q.currency==='EUR'&&Number.isFinite(q.price)&&q.price>0&&typeof q.source==='string'&&q.source.trim()&&typeof q.source_url==='string'&&q.source_url.startsWith('https://')&&q.price_type===(q.isin==='DE000PU99J26'?'issuer_bid':'redemption')}
function sourceQuotes(q,available){
 const sources=new Map();
 for(const x of sortedQuotes(available.filter(x=>x.isin===q.isin&&x.quote_date===q.quote_date&&x.price_type===q.price_type)))if(!sources.has(x.source))sources.set(x.source,x);
 return [...sources.values()];
}
function hasConflict(q,available){
 if(!q||!q.quote_date)return false;
 const prices=sourceQuotes(q,available).map(x=>x.price);
 return prices.length>1&&(Math.max(...prices)/Math.min(...prices)-1)>0.001;
}
function selectVerified(available){
 const ordered=sortedQuotes(available),dates=[...new Set(ordered.map(q=>q.quote_date))],blocked=[];
 for(const date of dates){
  const q=ordered.find(q=>q.quote_date===date);
  if(hasConflict(q,ordered)){blocked.push(date);continue;}
  return {q,conflict:blocked.length>0,blocked,sources:sourceQuotes(q,ordered)};
 }
 return {q:null,conflict:blocked.length>0,blocked,sources:[]};
}
// Recompute every valuation date from source records, never from a previous estimate.
function calcPortfolio(bankData,quotes,now=new Date()){
 const today=dayBerlin(now),target=referenceDate(now),bankDate=bankData.fullDates.at(-1),bankValue=bankData.depot.at(-1);
 const holdings=bankData.positions.map(p=>({...p,isin:p.isin||wknMap[p.wkn]}));
 const events=quotes.filter(q=>eligible(q,today)&&q.quote_date>bankDate);
 const latest=events.map(q=>q.quote_date).sort().at(-1);
 const bank={date:bankDate,value:bankValue,rows:holdings.map(p=>({...p,value:p.value,q:null,bankFallback:true,sources:[],blocked:[],conflict:false})),complete:false,referenceCount:0,expected:holdings.length,coverage:holdings.length,carried:holdings.length,conflicts:0,invested:cents(holdings.reduce((s,p)=>s+p.invested,0)),asOf:bankDate,earliest:bankDate,latest:bankDate};
 function snapshot(date){
  const rows=holdings.map(p=>{
   const choice=selectVerified(events.filter(q=>q.isin===p.isin&&q.quote_date<=date)),q=choice.q;
   return {...p,...choice,q,value:q?cents(p.quantity*q.price):p.value,bankFallback:!q};
  });
  const dates=rows.map(p=>p.q?.quote_date||bankDate).sort(),referenceCount=rows.filter(p=>p.q?.quote_date===date&&!p.conflict).length;
  return {date,rows,value:cents(rows.reduce((s,p)=>s+p.value,0)),coverage:rows.length,expected:rows.length,referenceCount,carried:rows.length-referenceCount,conflicts:rows.filter(p=>p.conflict).length,complete:referenceCount===rows.length,invested:bank.invested,asOf:bankDate,earliest:dates[0],latest:dates.at(-1)};
 }
 const auto=[];
 if(latest){
  const end=latest>target?latest:target;
  for(let d=new Date(bankDate+'T12:00:00Z');;){
   d.setUTCDate(d.getUTCDate()+1);const date=d.toISOString().slice(0,10);if(date>end)break;
   // At 19:00 Berlin the reference date is this date if it is a trading day.
   const trading=referenceDate(new Date(date+'T19:00:00Z'))===date;
   if(trading&&(events.some(q=>q.quote_date<=date)))auto.push(snapshot(date));
  }
 }
 const current=auto.at(-1)||bank,previous=auto.at(-2)||bank;
 const prevTrading=referenceDate(new Date(current.date+'T12:00:00Z'));
 const comparable=auto.length>1&&previous.date===prevTrading&&current.complete&&previous.complete;
 return {bank,auto,current,previous,comparable,target};
}
function applyValuations(bankData,p){
 const next=JSON.parse(JSON.stringify(bankData));next.bankCount=next.fullDates.length;next.live=!!p.auto.length;
 next.bankDate=p.bank.date;next.liveComplete=p.current.complete;next.valuationDayDelta=p.comparable?cents(p.current.value-p.previous.value):null;
 if(!p.auto.length)return next;
 for(const snap of p.auto){
  next.fullDates.push(snap.date);next.dates.push(snap.date.slice(8,10)+'.'+snap.date.slice(5,7));next.depot.push(snap.value);next.contrib.push(next.contrib.at(-1));
  for(const row of snap.rows){const series=next.core[row.name]||next.savings[row.name];if(!series)throw Error('Fehlende Positionsreihe');series.push(row.value);}
  next.quality.push({date:snap.date,status:snap.complete?'calculated':'estimated',label:snap.referenceCount+'/'+snap.expected+' Kurse vom Bewertungstag'});
  next.notes[snap.date]=(snap.complete?'Berechneter Depotstand':'Vorläufiger Depotstand')+' · '+snap.referenceCount+'/'+snap.expected+' Kurse vom Bewertungstag; übrige Werte fortgeschrieben. Bestand vom '+p.bank.date+'.';
 }
 next.positions=p.current.rows.map(({q,sources,blocked,bankFallback,conflict,...row})=>({...row,pl:cents(row.value-row.invested),perf:(row.value/row.invested-1)*100}));
 next.categories=next.categories.map(c=>({...c,value:cents(next.positions.filter(x=>x.cat===c.name).reduce((s,x)=>s+x.value,0))}));
 next.weeklyChanges=next.positions.map(row=>{const series=next.core[row.name]||next.savings[row.name],from=series.at(-2);return {name:row.name,from,to:row.value,change:cents(row.value-from)}}).sort((a,b)=>b.change-a.change);
 const months=new Map();next.fullDates.forEach((date,i)=>{const month=date.slice(0,7);if(!months.has(month))months.set(month,{month,start:next.depot[i]});months.get(month).end=next.depot[i]});
 next.monthly=[...months.values()].map(m=>({...m,change:cents(m.end-m.start),changePct:(m.end/m.start-1)*100}));
 next.meta.lastUpdate=next.dates.at(-1)+'.'+p.current.date.slice(0,4);return next;
}

const bankData=JSON.parse(JSON.stringify(D)),holdings=bankData.positions,latestBankDate=bankData.fullDates.at(-1),bankValue=bankData.depot.at(-1);
const wknMap={"A2DKAR":"LU1548497186","A2PQUX":"LU2042518436","515248":"DE0005152482"};
const $=s=>document.querySelector(s), euro=n=>n===null||!Number.isFinite(n)?"–":new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n), price=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:4}).format(n);
const fmtDate=d=>d?d.slice(8,10)+"."+d.slice(5,7)+"."+d.slice(0,4):"–", signed=n=>(n>0?"+":"")+euro(n);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function csv(s){const result=[];let row=[],value="",quoted=false;const push=()=>{row.push(value);value=""};for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(!quoted&&c===',')push();else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&s[i+1]==='\n')i++;push();if(row.some(Boolean))result.push(row);row=[]}else value+=c}if(value||row.length){push();result.push(row)}const header=result.shift()||[];return result.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]||""])))}
function sourceLink(q){try{const u=new URL(q.source_url);if(u.protocol!=="https:")throw Error();return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(q.source)+'</a>'}catch{return esc(q.source)}}
function build(data,now=new Date()){
 if(data.schemaVersion!==1||!Array.isArray(data.instruments)||typeof data.history!=='string'||typeof data.web_quotes!=='string'||typeof data.market_quotes!=='string')throw Error('Ungültiger Kursfeed');
 const positions=holdings.map(p=>({...p,isin:p.isin||wknMap[p.wkn]}));
 if(positions.length!==8||new Set(positions.map(p=>p.isin)).size!==8||positions.some(p=>!data.instruments.some(i=>i.isin===p.isin)||!Number.isFinite(p.quantity)||p.quantity<=0||!Number.isFinite(p.invested)||!Number.isFinite(p.value)))throw Error('Bestand oder ISIN unvollständig');
 const observed=[...csv(data.history).map(q=>({...q,quote_date:q.date,observed_at:q.last_seen||q.first_seen,quality:'dated'})),...csv(data.web_quotes)].map(q=>({...q,price:Number(q.price)})).filter(q=>data.instruments.some(i=>i.isin===q.isin)&&eligible(q,dayBerlin(now)));
 const market=csv(data.market_quotes).map(q=>({...q,price:Number(q.price)})).filter(q=>q.currency==='EUR'&&q.quality==='dated'&&q.price_type==='exchange_last'&&validDate(q.quote_date)&&q.quote_date<=dayBerlin(now)&&Number.isFinite(q.price)&&q.price>0);
 return {p:calcPortfolio(bankData,observed,now),market,observed};
}
let last=null,lastRead=null,busy=false,valuationKey=null;
function render(data,offline=false){
 const {p,market,observed}=build(data),c=p.current,live=p.auto.length>0,consistent=c.complete;
 const gain=cents(c.value-c.invested),delta=cents(c.value-bankValue),daily=p.comparable?cents(c.value-p.previous.value):null;
 const latestObserved=[data.automaticRetrievedAt,...observed.map(q=>q.observed_at)].filter(Boolean).map(s=>Date.parse(s)).filter(Number.isFinite).sort((a,b)=>a-b).at(-1);
 const stamp=n=>Number.isFinite(n)?new Date(n).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'}):'–';
 const age=latestObserved?Date.now()-latestObserved:Infinity;
 const referenceCoverage=holdings.filter(h=>{const isin=h.isin||wknMap[h.wkn],choice=selectVerified(observed.filter(q=>q.isin===isin&&q.quote_date<=p.target));return choice.q?.quote_date===p.target&&!choice.conflict;}).length;
 const status=!live?'Bestätigter Bankstand · keine neueren automatischen Bewertungskurse':consistent?'Berechnet · alle 8 Kurse vom Bewertungstag':'Vorläufig · fehlende Tageskurse fortgeschrieben';
 $('#auto-status').textContent=(offline?'Offline · letzter geladener Kursfeed. ':age>36*3600000?'Kursabruf älter als 36 Stunden. ':'')+status;
 $('#auto-status').className=(!live||consistent)&&!offline&&age<=36*3600000?'auto-status ok':'auto-status warn';
 $('#auto-value').textContent=euro(c.value);
 $('#auto-cover').textContent=!live?c.coverage+' / '+c.expected+' Bankpositionen bestätigt':c.referenceCount+' / '+c.expected+' automatische Kurse vom Bewertungstag · '+c.carried+' fortgeschrieben';
 $('#auto-date').textContent='Bewertung '+fmtDate(c.date)+' · Bestand '+fmtDate(c.asOf);
 $('#auto-gain').textContent=signed(gain);$('#auto-gain').className='auto-number '+(gain<0?'neg':'pos');
 $('#auto-gain-hint').textContent='Einstand '+euro(c.invested)+' · '+(gain/c.invested*100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
 $('#auto-bank').textContent=signed(delta);$('#auto-delta').textContent='Bankstand '+fmtDate(latestBankDate)+': '+euro(bankValue);
 $('#auto-day').textContent=daily===null?'–':signed(daily);$('#auto-day').className='auto-number '+(daily===null?'':daily<0?'neg':'pos');
 $('#auto-day-hint').textContent=daily===null?'Keine zwei vollständig vergleichbaren Handelstage':(consistent&&p.previous.complete?'Berechnet':'Vorläufig')+' · vs. '+fmtDate(p.previous.date)+' · '+(daily/p.previous.value*100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
 $('#auto-updated').textContent='Letzter belegter Abruf: '+stamp(latestObserved)+' Uhr · Referenzhandelstag: '+fmtDate(p.target)+' · '+referenceCoverage+'/'+holdings.length+' offizielle Kurse für diesen Tag';
 $('#auto-rows').innerHTML=c.rows.map(r=>{
  const q=r.q,bankPrice=bankData.bankQuoteSnapshot?.date===latestBankDate?bankData.bankQuoteSnapshot.prices?.[r.name]:null,exactBankPrice=Number.isFinite(bankPrice)&&bankPrice>0,displayPrice=q?q.price:exactBankPrice?bankPrice:cents(r.value/r.quantity),state=r.conflict?'Quellenkonflikt · Rückfall':!q?(live?'Bankwert fortgeschrieben':'Bankstand bestätigt'):q.quote_date<c.date?'Älter · fortgeschrieben':'Aktuell',warn=r.conflict||(!q&&live)||(q&&q.quote_date<c.date);
  const m=sortedQuotes(market.filter(x=>x.isin===r.isin))[0],prev=p.previous.rows.find(x=>x.name===r.name),change=daily===null?null:cents(r.value-prev.value);
  return '<tr><td><strong>'+esc(r.name)+'</strong><small>'+esc(r.isin)+'</small></td><td>'+r.quantity.toLocaleString('de-DE',{maximumFractionDigits:6})+'</td><td>'+price(displayPrice)+'<small>'+(q?(q.price_type==='issuer_bid'?'Geldkurs':'Rücknahmepreis'):exactBankPrice?'Bankkurs (Screenshot)':'Aus Bankwert berechnet')+'</small></td><td>'+euro(r.value)+'</td><td class="'+(change===null?'':change<0?'neg':'pos')+'">'+(change===null?'–':signed(change))+'</td><td>'+fmtDate(q?.quote_date||latestBankDate)+'</td><td>'+(q?sourceLink(q):'Bank-Screenshot')+'</td><td><span class="auto-pill '+(warn?'warn':'ok')+'">'+esc(state)+'</span>'+(r.conflict?'<small>Konflikt am '+fmtDate(r.blocked[0])+'</small>':'')+'</td><td>'+(m?price(m.price)+'<small>'+fmtDate(m.quote_date)+' · '+sourceLink(m)+'</small>':'–')+'</td></tr>';
 }).join('');
 $('#auto-note').textContent='Alle 8 Positionen werden bewertet. Bestätigte Bankkurse bleiben von automatischen Kursen getrennt. Fehlende automatische Tageskurse: letzter datierter konfliktfreier Kurs nach Bankstand, sonst letzter Bank-Positionswert. Historische Schätzwerte werden bei neuen Kursen rückwirkend neu berechnet. Börsenkurse sind separat. Tagesänderung = Bewertungsänderung bei zuletzt bekanntem Bestand, kein garantierter reiner Kursgewinn; unterschiedliche Bewertungsarten und verspätete Kurse können sie beeinflussen.';
 if(typeof window!=='undefined')window.DepotCompact?.render(bankData,p);
 return p;
}
function key(p){return JSON.stringify(p.auto.map(s=>[s.date,s.complete,s.rows.map(r=>[r.value,r.q?.quote_date,r.conflict])]))}
async function loadScript(src){await new Promise((ok,fail)=>{const script=document.createElement('script');script.src=src;script.onload=ok;script.onerror=fail;document.body.appendChild(script)})}
function parseBankSource(source){
 const match=source.trim().match(/^const D\s*=\s*(\{[\s\S]*\});$/);
 if(!match)throw Error('Bankdatenformat unbekannt');
 const next=JSON.parse(match[1]);
 if(!Array.isArray(next.fullDates)||!Array.isArray(next.positions)||next.positions.length!==8||!validDate(next.fullDates.at(-1)))throw Error('Bankdaten unvollständig');
 return next;
}
async function fetchFresh(url){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);return await response.text()}finally{clearTimeout(timeout)}
}
async function refresh(initial=false){
 if(busy)return;busy=true;const btn=$('#auto-refresh');btn.disabled=true;
 try{
  const data=JSON.parse(await fetchFresh('./verified-quotes.json?t='+Date.now()));
  if(!initial){try{
    const nextBank=parseBankSource(await fetchFresh('./data.js?t='+Date.now()));
    if(nextBank.fullDates.at(-1)>latestBankDate||(nextBank.fullDates.at(-1)===latestBankDate&&JSON.stringify(nextBank)!==JSON.stringify(bankData))){location.reload();return}
  }catch(error){console.warn('Bankstand konnte nicht neu geprüft werden:',error.message)}}
  const p=render(data),newKey=key(p);last=data;lastRead=Date.now();
  try{sessionStorage.setItem('depot-quote-cache',JSON.stringify(data))}catch{}
  if(initial){Object.assign(D,applyValuations(bankData,p));valuationKey=newKey}
  else if(newKey!==valuationKey){location.reload();return}
 }catch(e){
  if(initial&&!last)try{last=JSON.parse(sessionStorage.getItem('depot-quote-cache')||'null')}catch{}
  if(last){try{const p=render(last,true);if(initial){Object.assign(D,applyValuations(bankData,p));valuationKey=key(p)}}catch{last=null}}
  if(!last){const empty={schemaVersion:1,instruments:holdings.map(p=>({isin:p.isin||wknMap[p.wkn]})),history:'',web_quotes:'',market_quotes:''};const p=render(empty,true);if(initial)Object.assign(D,applyValuations(bankData,p));$('#auto-status').textContent='Kursfeed nicht verfügbar – letzter bestätigter Bankstand.';$('#auto-status').className='auto-status warn';valuationKey='[]'}
  console.warn('Kursfeed:',e.message);
 }finally{busy=false;btn.disabled=false}
}
async function init(){
 await refresh(true);
 await loadScript('app.js?v=6.1-fix1');
 await loadScript('v54.js?v=6.1-fix1');
 $('#auto-refresh').addEventListener('click',()=>refresh());
 setInterval(()=>{if(!document.hidden)refresh()},300000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!lastRead||Date.now()-lastRead>60000))refresh()});
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
}
if(typeof module!=='undefined'&&module.exports)module.exports={calcPortfolio,applyValuations,build,parseBankSource,referenceDate,selectVerified};
else document.addEventListener('DOMContentLoaded',()=>init().catch(e=>{console.error(e);$('#auto-status').textContent='Dashboard konnte nicht vollständig geladen werden.'}));
})();
