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
function calcPortfolio(data,quotes,now=new Date()){
 const versions=[...(data.portfolio?.versions||[])].sort((a,b)=>a.asOf.localeCompare(b.asOf));
 const bank=data.portfolio?.bankHistory||[],target=referenceDate(now),today=dayBerlin(now);
 if(!versions.length)return {bank,auto:[],total:null,positions:[],asOf:null,coverage:0,target};
 const events=quotes.filter(q=>eligible(q,today)),first=versions[0].asOf;
 function snapshot(date,version,allowOlder){
  const rows=version.positions.map(p=>{
   const available=events.filter(q=>q.isin===p.isin&&(allowOlder?q.quote_date<=date:q.quote_date===date));
   const choice=selectVerified(available),q=choice.q;
   return {...p,...choice,value:q?cents(p.quantity*q.price):null};
  });
  const coverage=rows.filter(p=>p.value!==null).length,usedDates=[...new Set(rows.filter(p=>p.q).map(p=>p.q.quote_date))].sort(),latest=usedDates.at(-1),earliest=usedDates[0];
  const carried=rows.filter(p=>p.q&&p.q.quote_date<(allowOlder?target:date)).length,conflicts=rows.filter(p=>p.conflict).length;
  return {date:allowOlder?(latest||target):date,earliest,latest,rows,coverage,expected:rows.length,observations:0,carried,conflicts,referenceCount:rows.filter(p=>p.q&&p.q.quote_date>=target&&!p.conflict).length,value:coverage?cents(rows.reduce((s,p)=>s+(p.value??0),0)):null,complete:coverage===rows.length&&conflicts===0&&usedDates.length===1&&earliest>=(allowOlder?target:date)&&version.asOf<=earliest,invested:cents(rows.reduce((s,p)=>s+p.invested,0)),asOf:version.asOf};
 }
 const dates=[...new Set(events.map(q=>q.quote_date))].filter(d=>d>=first&&d<=today).sort();
 const auto=dates.map(date=>snapshot(date,versions.filter(v=>v.asOf<=date).at(-1),false)).filter(p=>p.complete);
 const current=snapshot(today,versions.at(-1),true);
 // A day change is shown only when the immediately preceding reference trading day has a complete comparable valuation and the holdings version matches.
 const previousTarget=referenceDate(new Date(current.date+'T12:00:00Z'));
 const previous=auto.find(p=>p.date===previousTarget&&p.asOf===current.asOf);
 return {bank,auto,current,previous,positions:current.rows,asOf:current.asOf,reference:bank.at(-1),total:current.value,coverage:current.coverage,target};
}

const holdings=JSON.parse(JSON.stringify(D.positions)), latestBankDate=D.fullDates.at(-1), bankValue=D.depot.at(-1);
const wknMap={"A2DKAR":"LU1548497186","A2PQUX":"LU2042518436","515248":"DE0005152482"};
const $=s=>document.querySelector(s), euro=n=>n===null||!Number.isFinite(n)?"–":new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n), price=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:4}).format(n);
const fmtDate=d=>d?d.slice(8,10)+"."+d.slice(5,7)+"."+d.slice(0,4):"–", signed=n=>(n>0?"+":"")+euro(n);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function csv(s){const result=[];let row=[],value="",quoted=false;const push=()=>{row.push(value);value=""};for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(!quoted&&c===',')push();else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&s[i+1]==='\n')i++;push();if(row.some(Boolean))result.push(row);row=[]}else value+=c}if(value||row.length){push();result.push(row)}const header=result.shift()||[];return result.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]||""])))}
function sourceLink(q){try{const u=new URL(q.source_url);if(u.protocol!=="https:")throw Error();return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(q.source)+'</a>'}catch{return esc(q.source)}}
function build(data){if(data.schemaVersion!==1||!Array.isArray(data.instruments)||data.instruments.length!==8||typeof data.history!=="string"||typeof data.web_quotes!=="string"||typeof data.market_quotes!=="string")throw Error("Ungültiger Kursfeed");
const positions=holdings.map(p=>({...p,isin:p.isin||wknMap[p.wkn]}));
if(positions.length!==8||new Set(positions.map(p=>p.isin)).size!==8||positions.some(p=>!data.instruments.some(i=>i.isin===p.isin)||!Number.isFinite(p.quantity)||p.quantity<=0||!Number.isFinite(p.invested)))throw Error("Bestand oder ISIN unvollständig – Bankdaten aktualisieren");
const observed=[...csv(data.history).map(q=>({...q,quote_date:q.date,observed_at:q.last_seen||q.first_seen,quality:"dated"})),...csv(data.web_quotes)].map(q=>({...q,price:Number(q.price)})).filter(q=>data.instruments.some(i=>i.isin===q.isin)&&eligible(q,dayBerlin(new Date())));
const market=csv(data.market_quotes).map(q=>({...q,price:Number(q.price)})).filter(q=>q.currency==="EUR"&&q.quality==="dated"&&q.price_type==="exchange_last"&&validDate(q.quote_date)&&q.quote_date<=dayBerlin(new Date())&&Number.isFinite(q.price)&&q.price>0);
const p=calcPortfolio({portfolio:{versions:[{asOf:latestBankDate,positions}],bankHistory:[{date:latestBankDate,value:bankValue}]}},observed);
return {p,market,observed};}
let last=null,lastRead=null,busy=false;
function render(data,offline=false){const {p,market,observed}=build(data), c=p.current;
const full=c.coverage===c.expected,consistent=c.complete,delta=full?cents(c.value-bankValue):null,gain=full?cents(c.value-c.invested):null;
const latestObserved=[data.automaticRetrievedAt,...observed.map(q=>q.observed_at)].filter(Boolean).map(s=>Date.parse(s)).filter(Number.isFinite).sort((a,b)=>a-b).at(-1);
const stamp=n=>Number.isFinite(n)?new Date(n).toLocaleString("de-DE",{timeZone:"Europe/Berlin",dateStyle:"short",timeStyle:"short"}):"–";
const age=latestObserved?Date.now()-latestObserved:Infinity;
const status=consistent?"Vollständig · einheitlicher Kurstag":full?"Vorläufig · unterschiedliche oder ältere Kursstände":"Teilwert · fehlende Bewertungskurse";
$("#auto-status").textContent=(offline?"Offline · letzter geladener Kursfeed. ":age>36*3600000?"Letzte Kursabfrage älter als 36 Stunden. ":"")+status;
$("#auto-status").className=consistent&&!offline&&age<=36*3600000?"auto-status ok":"auto-status warn";
$("#auto-value").textContent=euro(c.value);
$("#auto-cover").textContent=c.referenceCount+" / "+c.expected+" aktuelle Bewertungskurse";
$("#auto-date").textContent="Kursdaten: "+(c.earliest===c.latest?fmtDate(c.latest):fmtDate(c.earliest)+" bis "+fmtDate(c.latest))+" · Bestand: "+fmtDate(c.asOf);
$("#auto-gain").textContent=gain===null?"–":signed(gain);
$("#auto-gain").className="auto-number "+(gain===null?"":gain<0?"neg":"pos");
$("#auto-gain-hint").textContent=(consistent?"":"Vorläufig · ")+"Einstand "+euro(c.invested)+(gain!==null&&c.invested?" · "+(gain/c.invested*100).toLocaleString("de-DE",{maximumFractionDigits:2,minimumFractionDigits:2})+" %":"");
$("#auto-bank").textContent=euro(bankValue);
$("#auto-delta").textContent=delta===null?"Kein vollständiger Vergleich":(consistent?"":"Vorläufig · ")+signed(delta)+" seit Bankstand "+fmtDate(latestBankDate);
$("#auto-updated").textContent="Letzter belegter Abruf: "+stamp(latestObserved)+" Uhr · Referenzhandelstag: "+fmtDate(p.target);
$("#auto-rows").innerHTML=c.rows.map(r=>{const q=r.q,state=r.conflict?"Quellenkonflikt · Rückfall":!q?"Fehlt":q.quote_date<p.target?"Älter":"Aktuell",warn=r.conflict||!q||q.quote_date<p.target;
const m=sortedQuotes(market.filter(x=>x.isin===r.isin))[0];
return '<tr><td><strong>'+esc(r.name)+'</strong><small>'+esc(r.isin)+'</small></td><td>'+r.quantity.toLocaleString("de-DE",{maximumFractionDigits:6})+'</td><td>'+(q?price(q.price):"–")+'<small>'+(q?(q.price_type==="issuer_bid"?"Geldkurs":"Rücknahmepreis"):"")+'</small></td><td>'+euro(r.value)+'</td><td>'+fmtDate(q?.quote_date)+'</td><td>'+(q?sourceLink(q):"–")+(r.sources.length>1?'<small>'+r.sources.length+' übereinstimmende Quellen</small>':"")+'</td><td><span class="auto-pill '+(warn?"warn":"ok")+'">'+esc(state)+'</span>'+(r.conflict?'<small>Konflikt am '+fmtDate(r.blocked[0])+'</small>':"")+'</td><td>'+(m?price(m.price)+'<small>'+fmtDate(m.quote_date)+' · '+sourceLink(m)+'</small>':"–")+'</td></tr>'}).join("");
$("#auto-note").textContent="Bewertung = aktuell bestätigter Bestand × jüngster datierter, konfliktfreier Bewertungskurs. Börsenkurse sind separat und gehen nicht ein. Abweichungen zwischen Quellen gleichen Datums über 0,1 % führen zum letzten konfliktfreien Kurs. Bankhistorie, Analysen und Simulationen darunter bleiben auf Bankstand; gemischte Kursdaten sind kein bestätigter Tagesabschluss.";
}
async function refresh(){if(busy)return;busy=true;const btn=$("#auto-refresh");btn.disabled=true;try{const r=await fetch("./verified-quotes.json?t="+Date.now(),{cache:"no-store"});if(!r.ok)throw Error("HTTP "+r.status);const data=await r.json();render(data);last=data;lastRead=Date.now();}catch(e){if(last)render(last,true);else{$("#auto-status").textContent="Kursfeed nicht verfügbar – Bankstand darunter bleibt gültig.";$("#auto-status").className="auto-status warn";}console.warn("Kursfeed:",e.message)}finally{busy=false;btn.disabled=false}}
document.addEventListener("DOMContentLoaded",()=>{$("#auto-refresh").addEventListener("click",refresh);refresh();setInterval(()=>{if(!document.hidden)refresh()},300000);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&(!lastRead||Date.now()-lastRead>60000))refresh()})});
})();
