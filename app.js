(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var LSP='rht.';
function load(k,d){try{var v=JSON.parse(localStorage.getItem(LSP+k));return v==null?d:v}catch(e){return d}}
function save(k,v){try{localStorage.setItem(LSP+k,JSON.stringify(v))}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){return v==null?'—':'$'+Math.round(v).toLocaleString('en-US')}
function int(v){return v==null?'—':Math.round(v).toLocaleString('en-US')}
function pct(v){return v==null?'—':v.toFixed(1)+'%'}
function spct(v){return v==null?'—':(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1)+'%'}
function dec(v){return v==null?'—':String(v)}

var DATA=null, MARKET='', COMPS=null;   // COMPS: data/comps.json (Zillow rental comps + ZHVI 5-yr appreciation)
function compKey(r){var m=/(\d+)_zpid/.exec(r.u||'');return m?m[1]:(r.u||r.a||'')}
function compOf(r){return COMPS&&COMPS.houses?COMPS.houses[compKey(r)]||null:null}
function cf(field){return function(r){var c=compOf(r);return c&&c[field]!=null?c[field]:null}}
function rankAppr(r,field){ // ranking row; Greensboro-High Point = mean of the two cities' ZHVI figures
  if(!COMPS||!COMPS.appr)return null;
  var ms=r.fm||[r.m],v=ms.map(function(m){return COMPS.appr[m]?COMPS.appr[m][field]:null}).filter(function(x){return x!=null});
  return v.length?Math.round(v.reduce(function(a,b){return a+b},0)/v.length*100)/100:null}
function rankMkt(r,field){
  if(!COMPS||!COMPS.markets)return null;
  var ms=r.fm||[r.m],v=ms.map(function(m){return COMPS.markets[m]?COMPS.markets[m][field]:null}).filter(function(x){return x!=null});
  return v.length?Math.round(v.reduce(function(a,b){return a+b},0)/v.length*10)/10:null}
var OPEN={};   // expanded comp lists by house key
var CSORT={};  // inner comp-table sort by house key
function compsCell(r){var c=compOf(r),k=compKey(r);if(!c||(c.n==null&&!(c.lease&&c.lease.length)))return '\u2014';
  var n=c.n!=null?c.n:c.lease.length;
  return '<button type="button" class="comps-btn'+(OPEN[k]?' open':'')+'" data-ck="'+esc(k)+'" aria-expanded="'+(!!OPEN[k])+'">'+(OPEN[k]?'\u25be ':'\u25b8 ')+n+'</button>'}
var CD_ACT=[['a','Address','s'],['rent','Rent','n'],['b','Beds','n'],['ba','Baths','n'],['s','Sq ft','n'],['mi','Miles','n'],['days','Days on Zillow','n'],['ct','Contacts','n']];
var CD_LEASE=[['a','Address','s'],['b','Beds','n'],['ba','Baths','n'],['mi','Miles','n'],['listed','Listed for rent','s'],['removed','Pulled','s'],['days','Days to lease','n']];
function cdTable(hk,id,cols,list){
  var st=CSORT[hk+'|'+id];
  var rows=list.slice();
  if(st){var col=cols.filter(function(c){return c[0]===st.k})[0];
    rows.sort(function(x,y){var a=x[st.k],z=y[st.k],an=a==null||a==='',zn=z==null||z==='';if(an&&zn)return 0;if(an)return 1;if(zn)return -1;
      var d=col[2]==='n'?a-z:String(a).localeCompare(String(z),undefined,{numeric:true});return st.d==='asc'?d:-d})}
  var th=cols.map(function(c){var ar=st&&st.k===c[0]?'<span class="srt">'+(st.d==='asc'?'\u25b2':'\u25bc')+'</span>':'';
    return '<th class="cd-sort'+(c[2]==='n'?' num':'')+'" data-hk="'+esc(hk)+'|'+id+'" data-k="'+c[0]+'">'+esc(c[1])+ar+'</th>'}).join('');
  var tb=rows.map(function(x){return '<tr>'+cols.map(function(c){var v=x[c[0]],t;
    if(c[0]==='a')t='<a href="'+esc(x.u)+'" target="_blank" rel="noopener">'+esc(v)+'</a>';
    else if(c[0]==='rent')t=money(v);
    else if(c[0]==='s')t=int(v);
    else t=(v==null||v==='')?'\u2014':esc(v);
    return '<td'+(c[2]==='n'?' class="num"':'')+'>'+t+'</td>'}).join('')+'</tr>'}).join('');
  return '<div class="cd-wrap"><table class="cd-table" data-nosort data-noreorder><thead><tr>'+th+'</tr></thead><tbody>'+(tb||'<tr><td colspan="'+cols.length+'" class="empty">\u2014</td></tr>')+'</tbody></table></div>'}
function compDetail(r,ncol){
  var k=compKey(r),c=compOf(r)||{};
  var h='<tr class="comp-detail"><td colspan="'+ncol+'">';
  if(c.comps)h+=cdTable(k,'a',CD_ACT,c.comps);
  if(c.lease&&c.lease.length)h+=cdTable(k,'l',CD_LEASE,c.lease);
  return h+'</td></tr>'}


/* ---- Underwriting constants (sources in comments only) ----
   STATE_TAX: effective property tax rate on owner-occupied housing, 2024 (% of home value).
     Source: Tax Foundation, "Property Taxes by State and County, 2026" (Mar 16, 2026), Table 2,
     https://taxfoundation.org/data/all/state/property-taxes-by-state-county/ (Census ACS B25082/B25090).
   STATE_INS_PREM: estimated average annual landlord insurance premium, 2026 ($).
     Source: RentalRealEstate.com, "2026 Landlord Insurance Cost Data by State"
     (built from NAIC HO-3 state premium data + 25% landlord adjustment),
     https://rentalrealestate.com/data/landlord-insurance-cost/
   INS_DWELLING: that page states its state averages "reflect policies clustered in the $300,000 to $400,000
     dwelling range"; midpoint $350,000 used to turn the premium into a rate (% of value).
   Insurance rate = STATE_INS_PREM / INS_DWELLING. */
var STATE_TAX={AL:0.37,GA:0.79,IN:0.76,LA:0.55,MS:0.58,MO:0.89,NC:0.66,OH:1.36,OK:0.79,TN:0.52,TX:1.40};
var STATE_INS_PREM={AL:2944,GA:2787,IN:2006,LA:4384,MS:3212,MO:2809,NC:2730,OH:1676,OK:3820,TN:2513,TX:4037};
var INS_DWELLING=350000;
/* MARKET_TAX: county effective rate where the user asked for a county rate. Buncombe County, NC 0.57% (Tax Foundation, Property Taxes by State and County, 2026, Table 1, 2024). */
var MARKET_TAX={'Asheville, NC':0.57};
var ADEF={vac:6,mgmt:10,rep:7,capex:7,place:1,stay:2,ins:1,maxpb:15}; // maxpb: max payback years; blank/0 = no limit // vacancy/management/repairs/CapEx = % of rent; ins = multiplier
var A=Object.assign({},ADEF,load('assume',{}));
if(A.mgmt===9&&!load('mgmt10',false)){A.mgmt=10;save('assume',A)} save('mgmt10',true); // Dec 15 2026: management default 9% -> 10%
var VOTES=load('votes',null);   // {zpid or zillow url: 1 (thumbs up) | -1 (thumbs down)}; replaces rht.favs (stars)
if(!VOTES||typeof VOTES!=='object'){ // migrate old starred listings to thumbs up
  VOTES={};var OLDF=load('favs',{})||{};
  Object.keys(OLDF).forEach(function(k){if(OLDF[k])VOTES[k]=1});
  save('votes',VOTES)}
var VFILT='';   // '' all | 'up' liked | 'notdown' not disliked | 'down' disliked
var PRICE=load('price',{})||{};if(typeof PRICE!=='object'||Array.isArray(PRICE))PRICE={};   // {min:'',max:''} as typed
function parsePrice(s){ // '' -> null (no limit); '120k', '$120,000', '120000' -> number; junk -> undefined
  s=String(s==null?'':s).trim().toLowerCase().replace(/[$,\s]/g,'');
  if(!s)return null;
  var m=/^(\d*\.?\d+)(k|m)?$/.exec(s);if(!m)return undefined;
  var v=parseFloat(m[1])*(m[2]==='k'?1e3:m[2]==='m'?1e6:1);return isFinite(v)?v:undefined}
var PMIN=null,PMAX=null;
function setPriceLimits(){var a=parsePrice(PRICE.min),b=parsePrice(PRICE.max);PMIN=(a==null||a===undefined)?null:a;PMAX=(b==null||b===undefined)?null:b}
setPriceLimits();
function priceActive(){return PMIN!=null||PMAX!=null}
function priceOK(r){var p=r.p;if(p==null||!isFinite(p))return true;return (PMIN==null||p>=PMIN)&&(PMAX==null||p<=PMAX)}

/* ---- User-entered rents ----
   RENTOV: {listing key (zpid, else Zillow URL): monthly rent}. Stored in localStorage rht.rentOv.
   Originals are kept on each row as _r0/_y0/_bas0; _src is the box the row came from in data.json. */
var RENTOV=load('rentOv',{});if(!RENTOV||typeof RENTOV!=='object'||Array.isArray(RENTOV))RENTOV={};
function saveRentOv(){save('rentOv',RENTOV)}
function rentKey(r){return favKey(r)}
function hasOv(r){var k=rentKey(r),v=RENTOV[k];return v!=null&&isFinite(v)&&v>0}
function grossYield(r){return r.r!=null&&r.p?Math.round(r.r*12/r.p*1000)/10:null}   // same as data.json yield_pct
/* ---- Listing-agent replies (Dec 15, 2026) ----
   AGENT: data/agent_replies.json {replies:{zpid:{agent,date,r,s8,lease,ten,cx,rp,hr,st}}}. Figures from agents show in teal. */
var AGENT={};
function agentOf(r){var k=compKey(r);return AGENT&&AGENT[k]?AGENT[k]:null}
function agentHasRent(r){var a=agentOf(r);return !!(a&&a.r!=null&&a.r>0)}
function applyAgent(){
  Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(function(r){
    var a=agentOf(r);if(!a)return;
    if(agentHasRent(r)){r.r=+a.r;if('y' in r)r.y=grossYield(r);if(r._src==='norent'&&'bas' in r)r.bas='Agent'}
    if(a.s8==='Yes'||a.s8==='No')r.s8=a.s8;
  })})}
function snapshotOrig(){
  Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(function(r){
    if(!('_r0' in r)){r._r0=r.r==null?null:r.r;r._y0=r.y==null?null:r.y;r._bas0=r.bas;r._est0=r.est?1:0;r._src=bid}})})}
function applyRents(){
  Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(function(r){
    if(hasOv(r)){r.r=+RENTOV[rentKey(r)];r.est=0;
      if('y' in r)r.y=grossYield(r);
      if(r._src==='norent')r.bas='Entered'}
    else if(agentHasRent(r)){r.r=+agentOf(r).r;r.est=0;if('y' in r)r.y=grossYield(r);if(r._src==='norent'&&'bas' in r)r.bas='Agent'}
    else{r.r=r._r0;r.est=r._est0?1:0;if('y' in r)r.y=r._y0;if('bas' in r)r.bas=r._bas0}})});
}
function boxRows(id){ // no-rent listings that got a rent show in the stated-rent box; cleared ones go back
  var B=DATA.boxes;
  function placed(r){return hasOv(r)||agentHasRent(r)}
  if(id==='stated')return B.stated.concat(B.norent.filter(placed));
  if(id==='norent')return B.norent.filter(function(r){return !placed(r)});
  return B[id];
}
function rentCell(r){
  var k=rentKey(r),ov=hasOv(r),ag=!ov&&agentHasRent(r),est=!ov&&!ag&&!!r.est&&r.r!=null;
  var baseLbl=r._est0?'Estimated rent: ':'Listing rent: ';
  var tip=ov?(' title="'+baseLbl+(r._r0==null?'none':money(r._r0))+'"'):ag?(' title="'+esc(agentOf(r).agent||'')+'"'):est?' title="Estimated rent (click to override)"':'';
  return '<span class="rent-edit'+(ov?' rent-ov':'')+(ag?' agent':'')+(est?' est-rent':'')+'" data-rk="'+esc(k)+'" tabindex="0" role="button"'+tip+'>'+(r.r==null?'—':money(r.r))+'</span>';
}
function findRow(k){var f=null;Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(function(r){if(!f&&rentKey(r)===k)f=r})});return f}
function parseRent(s){s=String(s||'').replace(/[$,\s]/g,'');if(s==='')return null;var v=parseFloat(s);return isFinite(v)&&v>0?Math.round(v*100)/100:undefined}
function setRent(k,v){ // v null = clear (revert). A submitted figure is kept even when it equals the listing rent, so the cell shows as confirmed.
  if(v==null||!(typeof v==='number'&&isFinite(v)&&v>0))delete RENTOV[k];else RENTOV[k]=v;
  saveRentOv();applyFieldEdits();BOXES.forEach(render)}
function startEdit(span){
  if(span.querySelector('input'))return;
  var k=span.dataset.rk,row=findRow(k),cur=hasOv(row)?+RENTOV[k]:(row&&row.r!=null?row.r:'');
  var inp=document.createElement('input');inp.type='text';inp.inputMode='decimal';inp.className='rent-input';
  inp.value=cur===''?'':String(cur);inp.setAttribute('aria-label','Monthly rent');
  span.textContent='';span.appendChild(inp);inp.focus();inp.select();
  var done=false,dirty=false,explicit=false;
  function finish(commit){if(done)return;done=true;
    if(!commit||(!dirty&&!explicit)){BOXES.forEach(render);return}
    var v=parseRent(inp.value);if(v===undefined){BOXES.forEach(render);return}
    setRent(k,v)}
  inp.addEventListener('input',function(){dirty=true});
  inp.addEventListener('keydown',function(e){
    if(e.key==='Enter'){e.preventDefault();explicit=true;finish(true)}
    else if(e.key==='Escape'){e.preventDefault();finish(false)}
    e.stopPropagation()});
  inp.addEventListener('blur',function(){finish(true)});
  inp.addEventListener('click',function(e){e.stopPropagation()});
}
function exportRents(){
  var out={format:'rental-house-tracker-rents',exported:new Date().toISOString(),rents:{}};
  Object.keys(RENTOV).forEach(function(k){var row=findRow(k);out.rents[k]={rent:+RENTOV[k],address:row?row.a:'',url:row?row.u:''}});
  var blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='sfh-tracker-rents.json';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000)}
function importRents(file){
  var rd=new FileReader();rd.onload=function(){try{
    var j=JSON.parse(rd.result),src=(j&&j.rents&&typeof j.rents==='object')?j.rents:j,n=0;
    if(!src||typeof src!=='object')throw new Error('bad');
    Object.keys(src).forEach(function(k){var x=src[k],v=parseRent(typeof x==='object'&&x?x.rent:x);
      if(v!=null&&v!==undefined){RENTOV[k]=v;n++}});
    saveRentOv();applyFieldEdits();BOXES.forEach(render);
  }catch(e){alert('Could not read that rents file.')}};
  rd.readAsText(file)}

function stOf(r){var m=/, ([A-Z]{2})$/.exec(r.m||'');return m?m[1]:''}
function maxpb(){var v=parseFloat(A.maxpb);return isNaN(v)||v<=0?0:v}
function payOK(b,r){ // no rent data stays visible; the Payback (yrs) cell above the max is hidden, including a rent the user typed or an agent gave
  var lim=maxpb();if(!lim)return true;
  var col=colOf(b,'pb'),pb=col?cmpv(col,r):payback(r); // same number the cell shows, so a click-to-edit on Payback counts
  if(pb==null)return r.r==null||!r.p; // "—" with rent (NOI<=0, or the cell cleared) is hidden; "—" with no rent stays
  return parseFloat(dec1(pb))<=lim+1e-9}
function favKey(r){var m=/(\d+)_zpid/.exec(r.u||'');return m?m[1]:(r.u||r.a||'')}
var ZSAVED={};   // Zillow saved homes (Dec 15, 2026): shown as thumbs up unless he voted on them himself (a cleared vote is stored as 0)
["33553081","35454205","35437050","35425582","33388037","33388499","6033447","942410","898976","1023849","42245969","6218963","5939245","5918682","5914439","5986409","33334264","33334265","33334356","33334588","33334053","33334022","33334514","33334483","33334516","33551886","33550074","33549542","35481813","35459452","33390380","5947309","14965558","1024060","42219830"].forEach(function(z){ZSAVED[z]=1});
function voteOf(r){var k=favKey(r);if(Object.prototype.hasOwnProperty.call(VOTES,k)){var v=VOTES[k];return v===1?1:v===-1?-1:0}return ZSAVED[k]?1:0}
function voteOK(r){var v=voteOf(r);return VFILT==='up'?v===1:VFILT==='down'?v===-1:VFILT==='notdown'?v!==-1:true}
function oneRule(r){return (r.r!=null&&r.p)?r.r/r.p*100:null}
function noi(r){
  if(r.r==null||!r.p)return null;
  var g=r.r*12, st=stOf(r);
  var ops=g*(A.vac+A.mgmt+A.rep+A.capex)/100;
  var leasing=(A.place>0&&A.stay>0)?(r.r*A.place/A.stay):0;
  var tax=r.p*(MARKET_TAX[r.m]!=null?MARKET_TAX[r.m]:(STATE_TAX[st]||0))/100;
  var ins=r.p*(STATE_INS_PREM[st]||0)/INS_DWELLING*A.ins;
  return g-ops-leasing-tax-ins;
}
function capRate(r){var n=noi(r);return n==null?null:n/r.p*100}
function payback(r){var n=noi(r);return n==null||n<=0?null:r.p/n}
function pct2(v){return v==null?'—':v.toFixed(2)+'%'}
function dec1(v){return v==null?'—':v.toFixed(1)}

var AGENTCALC={y:1,one:1,noi:1,cap:1,pb:1,bas:1};
var FAVCOL={k:'fav',l:'👍👎',t:'n',v:function(r){return voteOf(r)},
  h:function(r){var v=voteOf(r),k=esc(favKey(r));
    return '<span class="votes"><button type="button" class="vote up'+(v===1?' on':'')+'" data-vote="'+k+'" data-v="1" aria-pressed="'+(v===1)+'" aria-label="Thumbs up" title="Thumbs up">👍</button>'+
      '<button type="button" class="vote down'+(v===-1?' on':'')+'" data-vote="'+k+'" data-v="-1" aria-pressed="'+(v===-1)+'" aria-label="Thumbs down" title="Thumbs down">👎</button></span>'}};
var UW=[
 {k:'one',l:'1% Rule',t:'n',f:pct2,v:oneRule,c:function(r){var v=oneRule(r);return v==null?'':v>=1?'pos':'neg'}},
 {k:'noi',l:'Est. NOI',t:'n',f:money,v:noi,c:function(r){var v=noi(r);return v!=null&&v<0?'neg':''}},
 {k:'cap',l:'Cap rate',t:'n',f:pct2,v:capRate,c:function(r){var v=capRate(r);return v!=null&&v<0?'neg':''}},
 {k:'pb',l:'Payback (yrs)',t:'n',f:dec1,v:payback}];
var addrLink=function(r){return '<a href="'+esc(r.u)+'" target="_blank" rel="noopener">'+esc(r.a)+'</a>'};

var BASE=function(rentLbl,yLbl){return [
 {k:'m',l:'Market',t:'s'},
 {k:'a',l:'Address',t:'s',h:addrLink},
 {k:'p',l:'Price',t:'n',f:money},
 {k:'b',l:'Beds',t:'n',f:dec},
 {k:'ba',l:'Baths',t:'n',f:dec},
 {k:'s',l:'Sq ft',t:'n',f:int},
 {k:'r',l:rentLbl,t:'n',f:money,h:rentCell},
 {k:'y',l:yLbl,t:'n',f:pct,c:function(r){return r.y!=null&&r.y>=10?'yhi':''}}].concat(UW,[{k:'d',l:'Days listed',t:'n',f:int}]).concat(COMPCOLS)};
var COMPCOLS=[
 {k:'cn',l:'Comps',t:'n',v:cf('n'),h:compsCell},
 {k:'cr',l:'Comp median rent',t:'n',f:money,v:cf('cr')},
 {k:'cd',l:'Median days on Zillow',t:'n',f:dec,v:cf('cd')},
 {k:'cc',l:'Median contacts',t:'n',f:dec,v:cf('cc')},
 {k:'cl',l:'Median days to lease',t:'n',f:dec,v:cf('cl')},
 {k:'ap',l:'5-yr appr %/yr',t:'n',f:spct,v:cf('ap'),c:function(r){var v=cf('ap')(r);return v>0?'pos':v<0?'neg':''}}];
var withFav=function(cols){return [FAVCOL].concat(cols)};
function agentTip(r){var a=agentOf(r);return a?' title="'+esc((a.agent||'')+(a.date?', '+a.date:''))+'"':''}
function agentCell(f){return function(r){var a=agentOf(r),v=a&&a[f]!=null?String(a[f]):'';return v?'<span class="agent"'+agentTip(r)+'>'+esc(v)+'</span>':''}}
function agentVal(f){return function(r){var a=agentOf(r);return a&&a[f]!=null&&a[f]!==''?a[f]:null}}
var S8COL={k:'s8',l:'Section 8',t:'s',h:function(r){var v=r.s8==='Yes'||r.s8==='No'?r.s8:'';var a=agentOf(r);
  return v&&a&&(a.s8==='Yes'||a.s8==='No')?'<span class="agent"'+agentTip(r)+'>'+v+'</span>':v}};
var AGENTCOLS=[['lease','Lease end'],['ten','Tenancy'],['cx','CapEx done'],['rp','Repairs needed'],['hr','HVAC / roof age'],['st','Structural']].map(function(x){
  return {k:'ag_'+x[0],l:x[1],t:'s',h:agentCell(x[0]),v:agentVal(x[0])}});
// Section 8 goes right after the Tenant column when a table has one, otherwise at the end.
var withS8=function(cols){var i=cols.findIndex(function(c){return c.k==='t'});var o=cols.slice();o.splice(i>=0?i+1:o.length,0,S8COL);var j=o.indexOf(S8COL);o.splice.apply(o,[j+1,0].concat(AGENTCOLS));return o};
var GSO=BASE('Rent','Yield').concat([{k:'bas',l:'Rent basis',t:'s'},{k:'t',l:'Tenant',t:'s'}]);
var TYPES=[['AUC','auction'],['TS','trustee sale'],['SS','sheriff sale'],['REO','bank-owned'],['PF','pre-foreclosure'],['FC','foreclosure, other']];
var TYPEMEAN={};TYPES.forEach(function(t){TYPEMEAN[t[0]]=t[1]});
function ddate(v){if(!v)return '—';var d=new Date(v+'T12:00:00');return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}
var AUCTION=withFav([
 {k:'ty',l:'Type',t:'s',h:function(r){return '<span class="ty ty-'+esc(r.ty)+'" title="'+esc(TYPEMEAN[r.ty]||'')+'">'+esc(r.ty)+'</span>'}},
 {k:'m',l:'Market',t:'s'},
 {k:'a',l:'Address',t:'s',h:addrLink},
 {k:'ad',l:'Auction date',t:'s',f:ddate},
 {k:'p',l:'Opening bid / Price',t:'n',f:money},
 {k:'b',l:'Beds',t:'n',f:dec},
 {k:'ba',l:'Baths',t:'n',f:dec},
 {k:'s',l:'Sq ft',t:'n',f:int},
 {k:'r',l:'Est. rent',t:'n',f:money,h:rentCell}].concat(UW,[{k:'d',l:'Days listed',t:'n',f:int}])).concat(COMPCOLS);
var RANK=[
 {k:'rank',l:'Rank',t:'n',f:dec},
 {k:'m',l:'Market',t:'s'},
 {k:'pop',l:'Pop 2020–25',t:'n',f:spct,c:function(r){return r.pop>0?'pos':r.pop<0?'neg':''}},
 {k:'jobs',l:'Jobs YoY',t:'n',f:spct,c:function(r){return r.jobs>0?'pos':r.jobs<0?'neg':''}},
 {k:'f1',l:'FHFA 1-yr',t:'n',f:spct,c:function(r){return r.f1>0?'pos':r.f1<0?'neg':''}},
 {k:'f5',l:'FHFA 5-yr',t:'n',f:spct,c:function(r){return r.f5>0?'pos':r.f5<0?'neg':''}},
 {k:'rent',l:'Rent YoY',t:'n',f:spct,c:function(r){return r.rent>0?'pos':r.rent<0?'neg':''}},
 {k:'z5',l:'ZHVI 5-yr',t:'n',f:spct,v:function(r){return rankAppr(r,'total')},c:function(r){var v=rankAppr(r,'total');return v>0?'pos':v<0?'neg':''}},
 {k:'zc',l:'ZHVI 5-yr %/yr',t:'n',f:spct,v:function(r){return rankAppr(r,'cagr')},c:function(r){var v=rankAppr(r,'cagr');return v>0?'pos':v<0?'neg':''}},
 {k:'rmd',l:'Median days on Zillow (rentals)',t:'n',f:dec,v:function(r){return rankMkt(r,'md')}},
 {k:'rmc',l:'Median contacts (rentals)',t:'n',f:dec,v:function(r){return rankMkt(r,'mc')}},
 {k:'links',l:'Zillow search',t:'s',h:function(r){return r.links.map(function(x){return '<a href="'+esc(x[1])+'" target="_blank" rel="noopener">'+esc(x[0])+'</a>'}).join(' · ')},v:function(r){return r.links[0][0]}}];
var BOXES=[
 {id:'stated',title:'Tenant-occupied houses, stated rent',cols:withS8(withFav(BASE('Rent','Yield'))),sort:[{k:'y',d:'desc'}],rows:function(){return boxRows('stated')}},
 {id:'norent',title:'Tenant noted, no stated rent',cols:withS8(withFav(BASE('Est. rent','Est. yield'))),sort:[{k:'y',d:'desc'}],rows:function(){return boxRows('norent')}},
 {id:'charlotte',title:'Charlotte area, verified active',cols:withS8(withFav(BASE('Est. rent','Est. yield'))),sort:[{k:'y',d:'desc'}],rows:function(){return boxRows('charlotte')}},
 {id:'gso',title:'Greensboro / High Point',cols:withS8(withFav(GSO)),sort:[{k:'y',d:'desc'}],rows:function(){return boxRows('gso')}},
 {id:'zest',title:'All houses by Zillow rent estimate',cols:withS8(withFav(BASE('Est. rent','Est. yield'))),sort:[{k:'y',d:'desc'}],rows:function(){return boxRows('zest')}},
 {id:'auction',title:'Auction & foreclosure houses',cols:withS8(AUCTION),sort:[{k:'ad',d:'asc'},{k:'p',d:'asc'}],rows:function(){return boxRows('auction')},legend:true},
 {id:'rank',title:'Market ranking: growth & appreciation',cols:RANK,sort:[{k:'rank',d:'asc'}],rows:function(){return DATA.ranking},mk:function(r){return r.fm},nocount:true},
 {id:'chart',title:'Active listings by market',chart:true}
];
var S={}; // per-box state
function init(b){
  if(b.chart)return;
  S[b.id]={sorts:load('sorts.'+b.id,b.sort),widths:load('w.'+b.id,{}),order:load('ord.'+b.id,null)};
  if(S[b.id].widths.fav&&S[b.id].widths.fav<72){S[b.id].widths.fav=76;save('w.'+b.id,S[b.id].widths)}   // old star column width -> fits both thumbs
  var keys=b.cols.map(function(c){return c.k}), o=S[b.id].order;
  // Keep a saved column order, but slot any newly added columns in at their default position.
  if(o&&o.length){o=o.filter(function(k){return keys.indexOf(k)>=0});
    keys.forEach(function(k,di){if(o.indexOf(k)<0){var at=o.length;for(var j=di-1;j>=0;j--){var pi=o.indexOf(keys[j]);if(pi>=0){at=pi+1;break}}if(di===0)at=0;o.splice(at,0,k)}});
    S[b.id].order=o}
  else S[b.id].order=keys.slice();
}
function colOf(b,k){return b.cols.filter(function(c){return c.k===k})[0]}
function cmpv(c,r){var v=c.v?c.v(r):r[c.k];return v}
function sorted(b,rows){
  var st=S[b.id].sorts;if(!st.length)return rows.slice();
  var list=rows.slice();
  list.sort(function(x,y){for(var i=0;i<st.length;i++){var c=colOf(b,st[i].k);if(!c)continue;
    var a=cmpv(c,x),z=cmpv(c,y),m=st[i].d==='asc'?1:-1;
    var an=a==null||a==='',zn=z==null||z==='';if(an&&zn)continue;if(an)return 1;if(zn)return -1;
    var r=c.t==='n'?a-z:String(a).localeCompare(String(z),undefined,{numeric:true});
    if(r)return r*m}return 0});
  return list;
}

/* ===================== Search + click-to-edit (Dec 15, 2026) =====================
   SX: data/search.json, extra searchable text per listing (city, state, zip, agent, brokerage, email, phone).
   FE: localStorage rht.fieldEdits = {listing key: {field: typed value}}. Rent edits stay in rht.rentOv. */
var SX={}, FE=load('fieldEdits',{});
if(!FE||typeof FE!=='object'||Array.isArray(FE))FE={};
function saveFE(){save('fieldEdits',FE)}
function lkOf(r){return compKey(r)}
function feGet(k,f){var o=FE[k];return o&&Object.prototype.hasOwnProperty.call(o,f)?o[f]:undefined}
function feHas(k,f){return feGet(k,f)!==undefined}
var R0={};   // listing key -> original row fields (before user edits)
var AGENT0=null;
function snapRows(){
  R0={};
  Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(function(r){if(!R0[lkOf(r)])R0[lkOf(r)]=JSON.parse(JSON.stringify(r))})});
  DATA.ranking.forEach(function(r){r._k='rank:'+r.m;R0[r._k]=JSON.parse(JSON.stringify(r))});
}
var ROWTEXT=['m','a','bas','t','s8','ty','ad'];
var ROWNUM=['p','b','ba','s','d'];
function eachListing(fn){Object.keys(DATA.boxes).forEach(function(bid){DATA.boxes[bid].forEach(fn)})}
function applyFieldEdits(){
  if(AGENT0)AGENT=JSON.parse(JSON.stringify(AGENT0));
  eachListing(function(r){var o=R0[lkOf(r)];if(!o)return;
    ROWTEXT.concat(ROWNUM,['y']).forEach(function(f){if(f in o)r[f]=o[f];else delete r[f]})});
  DATA.ranking.forEach(function(r){var o=R0[r._k];if(o)Object.keys(o).forEach(function(f){if(f!=='_k')r[f]=o[f]})});
  applyAgent();applyRents();
  eachListing(function(r){ // user edits of agent-reply fields replace the agent value (shown as a user edit, not teal)
    var k=lkOf(r);
    ['lease','ten','cx','rp','hr','st'].forEach(function(f){if(feHas(k,'ag_'+f)){AGENT[k]=AGENT[k]||{};AGENT[k][f]=feGet(k,'ag_'+f)}});
    if(feHas(k,'s8')&&AGENT[k]){AGENT[k]=Object.assign({},AGENT[k]);delete AGENT[k].s8}});
  eachListing(function(r){
    var k=lkOf(r),o=FE[k];if(!o)return;
    ROWTEXT.forEach(function(f){if(feHas(k,f))r[f]=o[f]});
    ROWNUM.forEach(function(f){if(feHas(k,f)){var n=o[f]===''?null:parseNum(o[f]);if(n!==undefined)r[f]=n}});
    if((feHas(k,'p')||hasOv(r))&&'y' in r)r.y=grossYield(r);
  });
  DATA.ranking.forEach(function(r){var k=r._k,o=FE[k];if(!o)return;
    ['m','pop','jobs','f1','f5','rent','rank'].forEach(function(f){if(feHas(k,f)){if(f==='m')r.m=o[f];else{var n=o[f]===''?null:parseNum(o[f]);if(n!==undefined)r[f]=n}}})});
}
function parseNum(s){s=String(s==null?'':s).trim().replace(/[$,%\s]/g,'').replace(/\u2212/g,'-').replace(/^\+/,'');
  if(s==='')return null;var m=/^(-?\d*\.?\d+)(k|m)?$/i.exec(s);if(!m)return undefined;
  var v=parseFloat(m[1])*(m[2]?(/^k$/i.test(m[2])?1e3:1e6):1);return isFinite(v)?v:undefined}
/* derived / looked-up figures: an edit typed straight onto them overrides the computed value */
var OUTF={y:1,one:1,noi:1,cap:1,pb:1,cn:1,cr:1,cd:1,cc:1,cl:1,ap:1,z5:1,zc:1,rmd:1,rmc:1};
function outOv(b,r,f){if(!OUTF[f])return undefined;var v=feGet(r._k||lkOf(r),f);if(v===undefined)return undefined;if(v==='')return null;var n=parseNum(v);return n===undefined?undefined:n}
var _cmpv=cmpv;
cmpv=function(c,r){var o=outOv(c.__b,r,c.k);return o!==undefined?o:_cmpv(c,r)};
BOXES.forEach(function(b){(b.cols||[]).forEach(function(c){c.__b=b})});
function isAgentField(r,f){var a=agentOf(r);if(!a)return false;
  if(f==='r')return agentHasRent(r)&&!hasOv(r);
  if(f==='s8')return a.s8==='Yes'||a.s8==='No';
  if(f.indexOf('ag_')===0)return a[f.slice(3)]!=null&&a[f.slice(3)]!=='';
  if(AGENTCALC[f])return agentHasRent(r)&&r._r0==null&&!hasOv(r);
  return false}
function userEdited(b,r,f){var k=r._k||lkOf(r);
  if(f==='r')return hasOv(r);
  return feHas(k,f)}
function efText(b,r,f){ // raw value put in the editor
  var k=r._k||lkOf(r),v;
  if(f!=='r'&&feHas(k,f))return String(feGet(k,f));
  if(f==='r'){if(hasOv(r))return String(RENTOV[rentKey(r)]);return r.r==null?'':String(r.r)}
  if(f.indexOf('ag_')===0){var a=agentOf(r);v=a?a[f.slice(3)]:null;return v==null?'':String(v)}
  var c=colOf(b,f);
  if(OUTF[f]||['cn','z5','zc','rmd','rmc'].indexOf(f)>=0){v=c?_cmpv(c,r):null;return v==null?'':String(Math.round(v*100)/100)}
  if(f==='links')return (r.links||[]).map(function(x){return x[0]}).join(' · ');
  v=r[f];return v==null?'':String(v)}
function efStore(b,r,f,val){
  var k=r._k||lkOf(r);
  val=String(val).trim();
  if(f==='r'){var n=val===''?null:parseRent(val);if(n===undefined){BOXES.forEach(render);return}setRent(rentKey(r),n);return}
  var o=FE[k]||{};
  o[f]=val;FE[k]=o;saveFE();applyFieldEdits();BOXES.forEach(render)}
function efRevert(b,r,f){
  var k=r._k||lkOf(r);
  if(f==='r'){setRent(rentKey(r),null);return}
  if(FE[k]){delete FE[k][f];if(!Object.keys(FE[k]).length)delete FE[k];saveFE()}
  applyFieldEdits();BOXES.forEach(render)}
function boxOf(el){var s=el.closest('section.panel');return s?BOXES.filter(function(b){return 'box-'+b.id===s.id})[0]:null}
function rowOf(b,k){if(!b)return null;var f=null;b.rows().forEach(function(r){if(!f&&(r._k||lkOf(r))===k)f=r});
  return f}
var EFA=null;
function efStart(td){
  if(EFA)efFinish(true);
  var b=boxOf(td),tr=td.closest('tr'),r=rowOf(b,tr.dataset.lk),f=td.dataset.k;
  if(!b||!r||!f||EF_SKIP[f])return;
  var raw=efText(b,r,f);
  EFA={td:td,b:b,r:r,f:f,done:false,dirty:false,explicit:false};
  var inp;
  if(f==='s8'){
    inp=document.createElement('select');inp.className='ef-input ef-select';
    [['Yes','Yes'],['No','No'],['','Unknown']].forEach(function(x){var o=document.createElement('option');o.value=x[0];o.textContent=x[1];inp.appendChild(o)});
    inp.value=(raw==='Yes'||raw==='No')?raw:'';
  }else{
    inp=document.createElement('input');inp.type='text';inp.className='ef-input';inp.value=raw;
    inp.style.width=Math.max(48,Math.min(360,(raw.length+3)*8))+'px';
  }
  inp.setAttribute('aria-label',(colOf(b,f)||{}).l||f);
  td.innerHTML='';td.appendChild(inp);td.classList.add('ef-editing');
  inp.focus();if(inp.select)try{inp.select()}catch(e){}
  inp.addEventListener('input',function(){if(EFA&&EFA.td===td)EFA.dirty=true});
  inp.addEventListener('keydown',function(ev){ev.stopPropagation();
    if(ev.key==='Enter'){ev.preventDefault();if(EFA&&EFA.td===td)EFA.explicit=true;efFinish(true)}
    else if(ev.key==='Escape'){ev.preventDefault();efFinish(false)}});
  if(f==='s8')inp.addEventListener('change',function(){efFinish(true)});
  inp.addEventListener('blur',function(){if(EFA&&EFA.td===td)efFinish(true)});
  inp.addEventListener('click',function(e){e.stopPropagation()});
  inp.addEventListener('pointerdown',function(e){e.stopPropagation()});
}
function efFinish(saveIt){
  var a=EFA;if(!a||a.done)return;a.done=true;EFA=null;
  var inp=a.td.querySelector('.ef-input'),val=inp?inp.value:'';
  if(!saveIt){BOXES.forEach(render);return}
  var before=efText(a.b,a.r,a.f),same=String(val).trim()===String(before).trim();
  // Price and rent: Enter, or blur after the user typed, confirms the figure even when it
  // matches the number already shown. Clicking away without a change does not. Other fields
  // still ignore an unchanged value.
  if(same&&!((a.f==='p'||a.f==='r')&&(a.dirty||a.explicit))){BOXES.forEach(render);return}
  if(a.f==='s8'&&val===''&&before===''&&!userEdited(a.b,a.r,'s8')){BOXES.forEach(render);return}
  efStore(a.b,a.r,a.f,val);
}
var EF_SKIP={fav:1,cn:1,links:1,a:1}; // address is a Zillow link, not an editor
function decorate(b,el){
  [].forEach.call(el.querySelectorAll('tbody > tr[data-lk]'),function(tr){
    var r=rowOf(b,tr.dataset.lk);if(!r)return;
    [].forEach.call(tr.children,function(td){
      var f=td.dataset.k;if(!f||EF_SKIP[f])return;
      td.classList.add('ef');
      if(userEdited(b,r,f)&&f!=='r'){td.classList.add(f==='p'?'price-ov':'uedit');td.classList.remove('agent')}
    });
  });
}
/* ---- search ---- */
var Q=String(load('q','')||''),QTOKS=[];
function setQ(s){Q=String(s||'');save('q',Q);QTOKS=Q.toLowerCase().split(/\s+/).filter(Boolean)}
setQ(Q);
function flat(v,out){if(v==null)return;if(Array.isArray(v)){v.forEach(function(x){flat(x,out)});return}if(typeof v==='object'){Object.keys(v).forEach(function(k){flat(v[k],out)});return}out.push(String(v))}
function hayOf(b,r){
  var out=[];
  Object.keys(r).forEach(function(f){if(f.charAt(0)==='_'||f==='u'&&false)return;flat(r[f],out)});
  if(b.id==='rank'){var k0=r._k;if(FE[k0])flat(FE[k0],out);return out.join(' ').toLowerCase()}
  var k=lkOf(r);
  if(SX[k])flat(SX[k],out);
  var a=agentOf(r);if(a)flat(a,out);
  if(FE[k])flat(FE[k],out);
  if(hasOv(r))out.push(String(RENTOV[rentKey(r)]));
  var c=compOf(r);if(c){flat(c.comps,out);flat(c.lease,out)}
  if(r.ty&&TYPEMEAN[r.ty])out.push(TYPEMEAN[r.ty]);
  ((b.cols)||[]).forEach(function(c2){if(OUTF[c2.k]){var v=cmpv(c2,r);if(v!=null)out.push(String(Math.round(v*100)/100))}});
  return out.join(' ').toLowerCase();
}
function qOK(b,r){if(!QTOKS.length)return true;var h=hayOf(b,r),hd=h.replace(/[^\da-z@.]/g,' ');
  var digits=h.replace(/\D+/g,' ');
  return QTOKS.every(function(t){if(h.indexOf(t)>=0)return true;
    var td=t.replace(/\D/g,'');if(td.length>=4&&/^[\d\-\(\)\.\s+]+$/.test(t)&&digits.replace(/\s/g,'').indexOf(td)>=0)return true;
    return false})}
function qCount(){
  var seen={},n=0;
  BOXES.forEach(function(b){if(b.chart||b.id==='rank')return;filtered(b).forEach(function(r){var k=lkOf(r);if(!seen[k]){seen[k]=1;n++}})});
  var el=$('qCount');if(el)el.textContent=QTOKS.length?n+(n===1?' match':' matches'):'';
  var c=$('qClear');if(c)c.style.visibility=Q?'visible':'hidden';
}

function filtered(b){
  var rows=b.rows();
  if(MARKET)rows=rows.filter(function(r){return b.mk?b.mk(r).indexOf(MARKET)>=0:r.m===MARKET});
  if(VFILT&&!b.chart&&b.cols.indexOf(FAVCOL)>=0)rows=rows.filter(voteOK);
  if(maxpb()&&!b.chart&&b.cols.some(function(c){return c.k==='pb'}))rows=rows.filter(function(r){return payOK(b,r)});
  if(priceActive()&&!b.chart&&b.id!=='rank')rows=rows.filter(priceOK);
  if(QTOKS.length&&!b.chart)rows=rows.filter(function(r){return qOK(b,r)});
  return rows;
}
function render(b){
  if(b.chart)return renderChart();
  var st=S[b.id],el=document.getElementById('box-'+b.id),rows=sorted(b,filtered(b)),cs=st.order.map(function(k){return colOf(b,k)});
  var sbar=st.sorts.length?'Sort: '+st.sorts.map(function(s,i){return (i+1)+'. '+colOf(b,s.k).l+' '+(s.d==='asc'?'▲':'▼')}).join(' · '):'';
  el.querySelector('.shown').textContent=rows.length+' rows';
  if(b.legend){var present={};b.rows().forEach(function(r){present[r.ty]=1});
    el.querySelector('.tlegend').innerHTML=TYPES.filter(function(t){return present[t[0]]}).map(function(t){return '<b>'+t[0]+'</b> '+esc(t[1])}).join(' · ')}
  el.querySelector('.sortbar').textContent=sbar;
  var th=cs.map(function(c){var i=st.sorts.findIndex(function(s){return s.k===c.k});
    var ar=i>=0?'<span class="srt">'+(st.sorts[i].d==='asc'?'▲':'▼')+(st.sorts.length>1?(i+1):'')+'</span>':'';
    var w=st.widths[c.k],sty=w?' style="width:'+w+'px;min-width:'+w+'px;max-width:'+w+'px"':'';
    return '<th data-k="'+c.k+'" class="'+(c.t==='n'?'num ':'')+(c.k==='fav'?'favcol':'')+'"'+sty+' title="Click to sort · Shift-click to add a sort · drag to move"><span class="th-label" draggable="true">'+esc(c.l)+'</span>'+ar+'<span class="col-resizer"></span></th>'}).join('');
  var tb=rows.map(function(r){var row='<tr data-lk="'+esc(r._k||lkOf(r))+'">'+cs.map(function(c){
    var v=cmpv(c,r),h=c.h?c.h(r):esc(c.f?c.f(v):(v==null||v===''?'—':v)),cls=[c.t==='n'?'num':'',c.c?c.c(r):''];
    if(AGENTCALC[c.k]&&v!=null&&agentHasRent(r)&&r._r0==null&&!hasOv(r))cls.push('agent');cls=cls.filter(Boolean).join(' ');
    var w=st.widths[c.k],sty=w?' style="max-width:'+w+'px"':'';
    return '<td data-k="'+c.k+'"'+(cls||c.k==='fav'?' class="'+(cls+(c.k==='fav'?(cls?' ':'')+'favcol':''))+'"':'')+sty+'>'+h+'</td>'}).join('')+'</tr>';
    if(b.id!=='rank'&&OPEN[compKey(r)])row+=compDetail(r,cs.length);
    return row}).join('');
  el.querySelector('thead').innerHTML='<tr>'+th+'</tr>';
  el.querySelector('tbody').innerHTML=tb||'<tr><td colspan="'+cs.length+'" class="empty">No rows</td></tr>';
  bindHead(b,el);
  decorate(b,el);
  qCount();
}
function bindHead(b,el){
  var st=S[b.id],table=el.querySelector('table'),dragKey=null;
  [].forEach.call(table.querySelectorAll(':scope > thead > tr > th'),function(th){
    var key=th.dataset.k;
    th.addEventListener('click',function(ev){
      if(ev.target.closest('.col-resizer'))return;
      var add=ev.shiftKey||ev.metaKey||ev.ctrlKey,s=st.sorts,i=s.findIndex(function(x){return x.k===key});
      if(add){if(i>=0)s[i].d=s[i].d==='asc'?'desc':'asc';else s.push({k:key,d:colOf(b,key).t==='n'?'desc':'asc'})}
      else{var only=s.length===1&&i===0?s[0]:null;st.sorts=[{k:key,d:only?(only.d==='asc'?'desc':'asc'):(colOf(b,key).t==='n'?'desc':'asc')}]}
      save('sorts.'+b.id,st.sorts);render(b)});
    th.querySelector('.col-resizer').addEventListener('pointerdown',function(ev){
      ev.preventDefault();ev.stopPropagation();var sx=ev.clientX,sw=th.getBoundingClientRect().width;
      var mv=function(e){var w=Math.max(key==='fav'?72:50,Math.round(sw+e.clientX-sx));st.widths[key]=w;th.style.width=th.style.minWidth=th.style.maxWidth=w+'px'};
      var up=function(){window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);save('w.'+b.id,st.widths);render(b)};
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up)});
    th.querySelector('.th-label').addEventListener('dragstart',function(e){
      dragKey=key;e.dataTransfer.setData('text/plain',key);e.dataTransfer.effectAllowed='move';th.classList.add('dragging')});
    th.querySelector('.th-label').addEventListener('dragend',function(){th.classList.remove('dragging');dragKey=null;[].forEach.call(table.querySelectorAll('th.cr-over'),function(x){x.classList.remove('cr-over')})});
    th.addEventListener('dragover',function(e){e.preventDefault();[].forEach.call(table.querySelectorAll('th.cr-over'),function(x){x.classList.remove('cr-over')});if(th.dataset.k!==dragKey)th.classList.add('cr-over')});
    th.addEventListener('drop',function(e){e.preventDefault();var from=dragKey||e.dataTransfer.getData('text/plain');if(!from||from===key)return;
      var o=st.order.slice(),i=o.indexOf(from),j=o.indexOf(key);if(i<0||j<0)return;o.splice(i,1);o.splice(j,0,from);st.order=o;save('ord.'+b.id,o);render(b)});
  });
}
function chartCounts(){ // move a no-rent listing that got a rent from the tenant count to the stated count
  var moved={};DATA.boxes.norent.forEach(function(r){if(hasOv(r))moved[r.m]=(moved[r.m]||0)+1});
  if(priceActive()){ // recount distinct listings within the price range (tenant listings first, then Zillow-estimate-only ones)
    var seen={},cnt={},order=DATA.counts.map(function(c){cnt[c.m]={m:c.m,stated:0,tenant:0,zest:0};return c.m});
    function add(r,cat){var k=favKey(r);if(seen[k])return;seen[k]=1;if(!priceOK(r))return;if(!cnt[r.m]){cnt[r.m]={m:r.m,stated:0,tenant:0,zest:0};order.push(r.m)}cnt[r.m][cat]++}
    boxRows('stated').forEach(function(r){add(r,'stated')});
    boxRows('norent').forEach(function(r){add(r,'tenant')});
    DATA.boxes.charlotte.forEach(function(r){add(r,r.bas==='Stated'?'stated':'tenant')});
    DATA.boxes.zest.forEach(function(r){add(r,'zest')});
    return order.map(function(m){return cnt[m]})}
  return DATA.counts.map(function(c){var n=moved[c.m]||0;return n?{m:c.m,stated:c.stated+n,tenant:Math.max(0,c.tenant-n),zest:c.zest}:c})}
function renderChart(){
  var el=document.getElementById('box-chart'),rows=chartCounts().filter(function(c){return !MARKET||c.m===MARKET});
  var mx=Math.max.apply(null,rows.map(function(c){return c.stated+c.tenant+c.zest}).concat([1]));
  var tot=rows.reduce(function(a,c){return a+c.stated+c.tenant+c.zest},0);
  el.querySelector('.shown').textContent=tot+' houses';
  el.querySelector('.chartbody').innerHTML='<div class="legend"><span><i class="s1"></i>Tenant, stated rent</span><span><i class="s2"></i>Tenant, no stated rent</span><span><i class="s3"></i>Zillow estimate only</span></div><div class="chart">'+
   rows.map(function(c){var t=c.stated+c.tenant+c.zest;
    return '<div class="crow"><div>'+esc(c.m)+'</div><div class="bar" title="'+t+'"><span class="s1" style="width:'+(c.stated/mx*100)+'%"></span><span class="s2" style="width:'+(c.tenant/mx*100)+'%"></span><span class="s3" style="width:'+(c.zest/mx*100)+'%"></span></div><div class="n">'+t+'</div></div>'}).join('')+'</div>';
}
function updVoteBtns(el,k){[].forEach.call(el.querySelectorAll('button.vote'),function(x){if(x.dataset.vote===k){var on=(Object.prototype.hasOwnProperty.call(VOTES,k)?(VOTES[k]||0):(ZSAVED[k]?1:0))===+x.dataset.v;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)}})}
function build(){
  $('boxes').innerHTML=BOXES.map(function(b){
    return '<section class="panel" id="box-'+b.id+'"><div class="panel-head"><h2>'+esc(b.title)+'</h2><span class="shown"></span>'+(b.legend?'<span class="tlegend"></span>':'')+'<span class="spacer"></span>'+
      (b.chart?'':'<span class="sortbar"></span><button type="button" class="btn clr" data-noboxdrag>Clear sorts</button>')+'</div>'+
      (b.chart?'<div class="chartbody"></div>':'<div class="tw"><table data-nosort data-noreorder><thead></thead><tbody></tbody></table></div>')+'</section>'}).join('');
  $('boxes').addEventListener('click',function(ev){
    var cb=ev.target.closest&&ev.target.closest('.comps-btn');
    if(cb){ev.preventDefault();ev.stopPropagation();var ck=cb.dataset.ck;if(OPEN[ck])delete OPEN[ck];else OPEN[ck]=1;BOXES.forEach(render);return}
    var chh=ev.target.closest&&ev.target.closest('th.cd-sort');
    if(chh){ev.preventDefault();ev.stopPropagation();var hk=chh.dataset.hk,col=chh.dataset.k,cur=CSORT[hk];
      CSORT[hk]={k:col,d:cur&&cur.k===col&&cur.d==='asc'?'desc':(cur&&cur.k===col?'asc':(chh.classList.contains('num')?'desc':'asc'))};BOXES.forEach(render);return}
    var btn=ev.target.closest&&ev.target.closest('button.vote');if(!btn)return;
    ev.preventDefault();ev.stopPropagation();
    var k=btn.dataset.vote,v=+btn.dataset.v;
    if(voteOf({u:k})===v){if(ZSAVED[k])VOTES[k]=0;else delete VOTES[k]}else VOTES[k]=v;
    save('votes',VOTES);
    // re-render when a vote filter or a sort on the vote column is active, otherwise just repaint the buttons
    var sortedByVote=BOXES.some(function(b){return S[b.id]&&S[b.id].sorts.some(function(x){return x.k==='fav'})});
    if(VFILT||sortedByVote)BOXES.forEach(render);else updVoteBtns(document,k);
  });
  $('boxes').addEventListener('click',function(ev){
    if(ev.target.closest&&ev.target.closest('td[data-k="a"]'))return;   // address opens its Zillow link; never edit
    var td=ev.target.closest&&ev.target.closest('td.ef');
    if(!td||td.classList.contains('ef-editing'))return;
    if((ev.metaKey||ev.ctrlKey)&&ev.target.closest('a'))return;   // Ctrl/Cmd-click still opens the listing link
    ev.preventDefault();ev.stopPropagation();efStart(td);
  },true);
  $('boxes').addEventListener('contextmenu',function(ev){
    var td=ev.target.closest&&ev.target.closest('td.ef');
    if(!td)return;
    var b=boxOf(td),tr=td.closest('tr'),r=rowOf(b,tr&&tr.dataset.lk),f=td.dataset.k;
    if(!b||!r||!f||!userEdited(b,r,f))return;
    ev.preventDefault();ev.stopPropagation();
    if(EFA){EFA.done=true;EFA=null}
    efRevert(b,r,f);
  },true);
  BOXES.forEach(function(b){init(b);
    var c=document.querySelector('#box-'+b.id+' .clr');
    if(c)c.addEventListener('click',function(){S[b.id].sorts=[];save('sorts.'+b.id,[]);render(b)})});
  BOXES.forEach(render);
}
Promise.all([fetch('data/data.json?v='+Date.now()).then(function(r){return r.json()}),
  fetch('data/comps.json?v='+Date.now()).then(function(r){return r.ok?r.json():null}).catch(function(){return null}),
  fetch('data/agent_replies.json?v='+Date.now()).then(function(r){return r.ok?r.json():null}).catch(function(){return null}),
  fetch('data/search.json?v='+Date.now()).then(function(r){return r.ok?r.json():null}).catch(function(){return null})]).then(function(dd){
  var d=dd[0];COMPS=dd[1];AGENT=(dd[2]&&dd[2].replies)||{};
  DATA=d;SX=dd[3]||{};
  snapshotOrig();AGENT0=JSON.parse(JSON.stringify(AGENT));snapRows();applyFieldEdits();
  $('asof').textContent='Updated '+new Date(d.asof+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  var sel=$('market');d.markets.forEach(function(m){var o=document.createElement('option');o.value=m;o.textContent=m;sel.appendChild(o)});
  sel.addEventListener('change',function(){MARKET=sel.value;BOXES.forEach(render)});
  $('voteFilter').addEventListener('change',function(){VFILT=this.value;BOXES.forEach(render)});
  (function(){ // price range: live filter with short debounce, saved in localStorage rht.price
    var mn=$('priceMin'),mx=$('priceMax'),t=null;
    mn.value=PRICE.min||'';mx.value=PRICE.max||'';
    function apply(){PRICE={min:mn.value.trim(),max:mx.value.trim()};save('price',PRICE);setPriceLimits();
      mn.classList.toggle('bad',parsePrice(mn.value)===undefined);mx.classList.toggle('bad',parsePrice(mx.value)===undefined);
      BOXES.forEach(render)}
    [mn,mx].forEach(function(el){el.addEventListener('input',function(){clearTimeout(t);t=setTimeout(apply,250)})});
    $('priceClear').addEventListener('click',function(){clearTimeout(t);mn.value='';mx.value='';apply()});
  })();
  var AS={Vac:'vac',Mgmt:'mgmt',Rep:'rep',Capex:'capex',Place:'place',Stay:'stay',Ins:'ins',Maxpb:'maxpb'};
  function fillA(){Object.keys(AS).forEach(function(id){var v=A[AS[id]];$('as'+id).value=(v==null)?'':v})}
  fillA();
  Object.keys(AS).forEach(function(id){$('as'+id).addEventListener('input',function(){
    var v=parseFloat(this.value);
    if(this.value.trim()===''){if(AS[id]!=='maxpb')return;A.maxpb='';save('assume',A);BOXES.forEach(render);return}
    if(isNaN(v)||v<0)return;A[AS[id]]=v;save('assume',A);BOXES.forEach(render)})});
  $('asReset').addEventListener('click',function(){A=Object.assign({},ADEF);save('assume',A);fillA();BOXES.forEach(render)});
  $('rentExport').addEventListener('click',exportRents);
  $('rentImport').addEventListener('click',function(){$('rentFile').click()});
  $('rentFile').addEventListener('change',function(){if(this.files&&this.files[0])importRents(this.files[0]);this.value=''});
  $('resetLayout').addEventListener('click',function(){
    if(window.boxdragReset)try{window.boxdragReset()}catch(e){}
    BOXES.forEach(function(b){if(b.chart)return;['w.','ord.'].forEach(function(p){try{localStorage.removeItem(LSP+p+b.id)}catch(e){}});init(b);S[b.id].widths={};S[b.id].order=b.cols.map(function(c){return c.k})});
    BOXES.forEach(render)});
  (function(){ // search box: filters every table as you type, saved in localStorage rht.q
    var q=$('q');q.value=Q;
    q.addEventListener('input',function(){setQ(q.value);BOXES.forEach(render)});
    q.addEventListener('keydown',function(e){if(e.key==='Escape'&&q.value){e.preventDefault();q.value='';setQ('');BOXES.forEach(render)}});
    $('qClear').addEventListener('click',function(){q.value='';setQ('');BOXES.forEach(render);q.focus()});
  })();
  build();
}).catch(function(e){document.body.insertAdjacentHTML('beforeend','<p class="empty">Could not load data.</p>')});
})();
