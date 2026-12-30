const test=require("node:test");
const assert=require("node:assert/strict");
const {trend,rowQuality}=require("./compact.js");
const bank={fullDates:["2026-12-24","2026-12-28"],depot:[100,102]};
const p={bank:{date:"2026-12-28"},current:{date:"2026-12-29"},auto:[{date:"2026-12-29",value:101,complete:false}]};
test("trend uses actual bank and calculated observation dates",()=>{const t=trend(bank,p);assert.deepEqual(t.points.map(x=>x.date),["2026-12-24","2026-12-28","2026-12-29"]);assert.equal(t.change,1);assert.equal(t.last.automatic,true);assert.equal(t.last.complete,false)});
test("trend window limits observations, never extrapolates",()=>{assert.equal(trend(bank,p,2).first.date,"2026-12-28");assert.equal(trend(bank,{auto:[]}).last.value,102);assert.equal(trend({fullDates:[],depot:[]},{auto:[]}),null)});
test("bank source measurement date is distinct from official quote date",()=>{assert.deepEqual(rowQuality({},p),{label:"Bankwert fortgeschrieben",warning:true,date:"2026-12-28",kind:"Bank-Messdatum"});assert.equal(rowQuality({}, {...p,auto:[]}).warning,false)});
test("current, carried and conflicting source are marked distinctly",()=>{assert.equal(rowQuality({q:{quote_date:"2026-12-29"}},p).warning,false);assert.equal(rowQuality({q:{quote_date:"2026-12-28"}},p).warning,true);assert.match(rowQuality({conflict:true,q:{quote_date:"2026-12-28"}},p).label,/Quellenkonflikt/)});
