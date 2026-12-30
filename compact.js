/* Mobile presentation only. All valuation data comes from the existing quote engine. */
(function(root){
"use strict";
const euro=new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"});
const num=new Intl.NumberFormat("de-DE",{maximumFractionDigits:6});
const fmt=v=>Number.isFinite(v)?euro.format(v):"–";
const delta=v=>Number.isFinite(v)?(v>0?"+":"")+fmt(v):"–";
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s.slice(8,10)+"."+s.slice(5,7)+"."+s.slice(0,4):"–";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function trend(bank,valuation,limit=12){
 const points=bank.fullDates.map((date,i)=>({date,value:bank.depot[i],automatic:false,complete:true})).concat(valuation.auto.map(s=>({date:s.date,value:s.value,automatic:true,complete:s.complete}))).filter(p=>Number.isFinite(p.value)).slice(-limit);
 if(!points.length)return null;
 const first=points[0],last=points.at(-1),low=Math.min(...points.map(p=>p.value)),high=Math.max(...points.map(p=>p.value));
 return {points,first,last,low,high,change:Math.round((last.value-first.value)*100)/100};
}
function rowQuality(r,valuation){
 const q=r.q,live=valuation.auto.length>0;
 if(r.conflict)return {label:"Quellenkonflikt · Rückfall",warning:true,date:q?.quote_date||valuation.bank.date,kind:q?"Kursdatum":"Bank-Messdatum"};
 if(!q)return {label:live?"Bankwert fortgeschrieben":"Bankstand bestätigt",warning:live,date:valuation.bank.date,kind:"Bank-Messdatum"};
 return {label:q.quote_date===valuation.current.date?"Bewertungskurs aktuell":"Kurs fortgeschrieben",warning:q.quote_date!==valuation.current.date,date:q.quote_date,kind:"Kursdatum"};
}
function renderChart(t){
 if(!t)return '<p class="compact-muted">Noch kein dokumentierter Verlauf.</p>';
 const W=320,H=100,pad=6,span=t.high-t.low||1;
 const x=i=>pad+i*(W-2*pad)/Math.max(1,t.points.length-1),y=v=>H-pad-(v-t.low)*(H-2*pad)/span;
 let d="";
 for(let i=1;i<t.points.length;i++){const a=t.points[i-1],b=t.points[i];d+='<line x1="'+x(i-1)+'" y1="'+y(a.value)+'" x2="'+x(i)+'" y2="'+y(b.value)+'" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"'+(b.automatic?' stroke-dasharray="4 4"':'')+'/>';}
 const end=t.points.length-1;
 d+='<circle cx="'+x(end)+'" cy="'+y(t.last.value)+'" r="3.5" fill="currentColor"/>';
 return '<svg class="compact-chart" viewBox="0 0 320 100" role="img" aria-label="'+esc("Depotwert vom "+date(t.first.date)+" "+fmt(t.first.value)+" bis "+date(t.last.date)+" "+fmt(t.last.value))+'">'+d+'</svg><div class="compact-chart-labels"><span>'+date(t.first.date)+'<strong>'+fmt(t.first.value)+'</strong></span><span>'+date(t.last.date)+'<strong>'+fmt(t.last.value)+'</strong></span></div>';
}
function render(bank,p){
 const el=document.getElementById("compact-overview");if(!el)return;
 const t=trend(bank,p),graph=el.querySelector("#compact-trend"),label=el.querySelector("#compact-change");
 label.textContent=t?delta(t.change):"–";label.className=t?"compact-change "+(t.change<0?"neg":"pos"):"compact-change";
 graph.innerHTML=renderChart(t);
 el.querySelector("#compact-period").textContent=t?"Letzte "+t.points.length+" Messpunkte · Wertänderung":"Dokumentierte Messpunkte";
 const list=el.querySelector("#compact-positions");
 const open=new Set([...list.querySelectorAll("details[open]")].map(x=>x.dataset.isin));
 list.innerHTML=p.current.rows.map(r=>{
  const q=rowQuality(r,p),gain=Math.round((r.value-r.invested)*100)/100,bankPrice=bank.bankQuoteSnapshot?.date===p.bank.date?bank.bankQuoteSnapshot.prices?.[r.name]:null;
  const price=r.q?.price??(Number.isFinite(bankPrice)&&bankPrice>0?bankPrice:r.value/r.quantity);
  const priceLabel=r.q?(r.q.price_type==="issuer_bid"?"Geldkurs":"Rücknahmepreis"):Number.isFinite(bankPrice)&&bankPrice>0?"Bankkurs (Screenshot)":"Aus Bankwert berechnet";
  return '<details class="compact-position" data-isin="'+esc(r.isin)+'"'+(open.has(r.isin)?' open':'')+'><summary><span class="compact-position-name"><strong>'+esc(r.name)+'</strong><small class="'+(q.warning?'warn':'compact-muted')+'">'+esc(q.label)+' · '+date(q.date)+'</small></span><span class="compact-position-value"><strong>'+fmt(r.value)+'</strong><small class="'+(gain<0?'neg':'pos')+'">'+delta(gain)+'</small></span><span class="compact-chevron" aria-hidden="true">⌄</span></summary><dl><div><dt>Anteile</dt><dd>'+num.format(r.quantity)+'</dd></div><div><dt>Einstand</dt><dd>'+fmt(r.invested)+'</dd></div><div><dt>'+esc(priceLabel)+'</dt><dd>'+fmt(price)+'</dd></div><div><dt>'+esc(q.kind)+'</dt><dd>'+date(q.date)+'</dd></div><div><dt>Quelle</dt><dd>'+esc(r.q?.source||"Bank-Screenshot")+'</dd></div><div><dt>Buchgewinn / -verlust</dt><dd class="'+(gain<0?'neg':'pos')+'">'+delta(gain)+'</dd></div></dl></details>';
 }).join("");
}
function init(){
 const toggle=document.getElementById("compact-toggle");if(!toggle)return;
 const media=window.matchMedia("(max-width: 850px)");
 let preference=null;
 try{preference=localStorage.getItem("depot-view-mode")}catch{}
 function apply(){
  const compact=preference==="compact"||(preference!=="full"&&media.matches);
  document.body.classList.toggle("compact-mode",compact);
  toggle.textContent=compact?"Vollansicht":"Kurzüberblick";
  toggle.setAttribute("aria-pressed",String(compact));
 }
 toggle.addEventListener("click",()=>{preference=document.body.classList.contains("compact-mode")?"full":"compact";try{localStorage.setItem("depot-view-mode",preference)}catch{}apply()});
 if(media.addEventListener)media.addEventListener("change",apply);else media.addListener?.(apply);
 apply();
 const standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
 if(standalone)document.getElementById("compact-install")?.setAttribute("hidden","");
}
const api={trend,rowQuality,render,init};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else{root.DepotCompact=api;document.addEventListener("DOMContentLoaded",init)}
})(typeof window==="undefined"?null:window);
