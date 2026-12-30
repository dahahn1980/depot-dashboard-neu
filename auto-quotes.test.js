// Offline, synthetic tests for quote/valuation consistency. No network or account data.
const test=require('node:test'),assert=require('node:assert/strict');
const isins=['DE000PU99J26','DE0008474024','DE0009848119','DE0005318406','DE0005152482','LU1548497186','LU2042518436','LU2258442917'];
global.D={fullDates:['2026-12-28'],dates:['28.12'],depot:[800],positions:isins.map((isin,i)=>({name:'Test '+i,isin,quantity:1,invested:100,value:100}))};
const {calcPortfolio,parseBankSource,selectVerified}=require('./auto-quotes.js');
const day='2026-12-30',now=new Date('2026-12-30T20:00:00Z');
const q=(isin,date,price=105,source='Example')=>({isin,quote_date:date,observed_at:date+'T18:00:00Z',price,source,source_url:'https://example.com/',quality:'dated',currency:'EUR',price_type:isin===isins[0]?'issuer_bid':'redemption'});
test('bank dated record is never replaced with older or same-day feed',()=>{let p=calcPortfolio(D,[q(isins[0],'2026-12-28',90)],now);assert.equal(p.current.value,800);assert.equal(p.auto.length,0)});
test('incomplete adjacent dates do not produce a daily return',()=>{let p=calcPortfolio(D,[q(isins[0],'2026-12-29'),q(isins[0],day,110)],now);assert.equal(p.current.value,810);assert.equal(p.comparable,false);assert.equal(p.current.referenceCount,1)});
test('two full adjacent dates are comparable',()=>{let p=calcPortfolio(D,isins.flatMap(i=>[q(i,'2026-12-29'),q(i,day,110)]),now);assert.equal(p.current.value,880);assert.equal(p.comparable,true)});
test('latest correction per source avoids phantom conflict',()=>{let old=q(isins[0],day,90);old.observed_at=day+'T17:00:00Z';assert.equal(selectVerified([old,q(isins[0],day),q(isins[0],day,105,'Other')]).conflict,false)});
test('bank source is parsed as JSON, never executed',()=>{assert.equal(parseBankSource('const D='+JSON.stringify(D)+';').fullDates[0],'2026-12-28');assert.throws(()=>parseBankSource('const D=window.secret;'))});
