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

var DATA=null, MARKET='';
var addrLink=function(r){return '<a href="'+esc(r.u)+'" target="_blank" rel="noopener">'+esc(r.a)+'</a>'};

var BASE=function(rentLbl,yLbl){return [
 {k:'m',l:'Market',t:'s'},
 {k:'a',l:'Address',t:'s',h:addrLink},
 {k:'p',l:'Price',t:'n',f:money},
 {k:'b',l:'Beds',t:'n',f:dec},
 {k:'ba',l:'Baths',t:'n',f:dec},
 {k:'s',l:'Sq ft',t:'n',f:int},
 {k:'r',l:rentLbl,t:'n',f:money},
 {k:'y',l:yLbl,t:'n',f:pct,c:function(r){return r.y!=null&&r.y>=10?'yhi':''}},
 {k:'d',l:'Days listed',t:'n',f:int}]};
var GSO=BASE('Rent','Yield').concat([{k:'bas',l:'Rent basis',t:'s'},{k:'t',l:'Tenant',t:'s'}]);
var RANK=[
 {k:'rank',l:'Rank',t:'n',f:dec},
 {k:'m',l:'Market',t:'s'},
 {k:'pop',l:'Pop 2020–25',t:'n',f:spct,c:function(r){return r.pop>0?'pos':r.pop<0?'neg':''}},
 {k:'jobs',l:'Jobs YoY',t:'n',f:spct,c:function(r){return r.jobs>0?'pos':r.jobs<0?'neg':''}},
 {k:'f1',l:'FHFA 1-yr',t:'n',f:spct,c:function(r){return r.f1>0?'pos':r.f1<0?'neg':''}},
 {k:'f5',l:'FHFA 5-yr',t:'n',f:spct,c:function(r){return r.f5>0?'pos':r.f5<0?'neg':''}},
 {k:'rent',l:'Rent YoY',t:'n',f:spct,c:function(r){return r.rent>0?'pos':r.rent<0?'neg':''}},
 {k:'links',l:'Zillow search',t:'s',h:function(r){return r.links.map(function(x){return '<a href="'+esc(x[1])+'" target="_blank" rel="noopener">'+esc(x[0])+'</a>'}).join(' · ')},v:function(r){return r.links[0][0]}}];
var BOXES=[
 {id:'stated',title:'Tenant-occupied houses, stated rent',cols:BASE('Rent','Yield'),sort:[{k:'y',d:'desc'}],rows:function(){return DATA.boxes.stated}},
 {id:'norent',title:'Tenant noted, no stated rent',cols:BASE('Est. rent','Est. yield'),sort:[{k:'y',d:'desc'}],rows:function(){return DATA.boxes.norent}},
 {id:'charlotte',title:'Charlotte area, verified active',cols:BASE('Est. rent','Est. yield'),sort:[{k:'y',d:'desc'}],rows:function(){return DATA.boxes.charlotte}},
 {id:'gso',title:'Greensboro / High Point',cols:GSO,sort:[{k:'y',d:'desc'}],rows:function(){return DATA.boxes.gso}},
 {id:'zest',title:'All houses by Zillow rent estimate',cols:BASE('Est. rent','Est. yield'),sort:[{k:'y',d:'desc'}],rows:function(){return DATA.boxes.zest}},
 {id:'rank',title:'Market ranking: growth & appreciation',cols:RANK,sort:[{k:'rank',d:'asc'}],rows:function(){return DATA.ranking},mk:function(r){return r.fm},nocount:true},
 {id:'chart',title:'Active listings by market',chart:true}
];
var S={}; // per-box state
function init(b){
  if(b.chart)return;
  S[b.id]={sorts:load('sorts.'+b.id,b.sort),widths:load('w.'+b.id,{}),order:load('ord.'+b.id,null)};
  var keys=b.cols.map(function(c){return c.k}), o=S[b.id].order;
  if(!o||o.length!==keys.length||keys.some(function(k){return o.indexOf(k)<0}))S[b.id].order=keys.slice();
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
function filtered(b){
  var rows=b.rows();if(!MARKET)return rows;
  return rows.filter(function(r){return b.mk?b.mk(r).indexOf(MARKET)>=0:r.m===MARKET});
}
function render(b){
  if(b.chart)return renderChart();
  var st=S[b.id],el=document.getElementById('box-'+b.id),rows=sorted(b,filtered(b)),cs=st.order.map(function(k){return colOf(b,k)});
  var sbar=st.sorts.length?'Sort: '+st.sorts.map(function(s,i){return (i+1)+'. '+colOf(b,s.k).l+' '+(s.d==='asc'?'▲':'▼')}).join(' · '):'';
  el.querySelector('.shown').textContent=rows.length+' rows';
  el.querySelector('.sortbar').textContent=sbar;
  var th=cs.map(function(c){var i=st.sorts.findIndex(function(s){return s.k===c.k});
    var ar=i>=0?'<span class="srt">'+(st.sorts[i].d==='asc'?'▲':'▼')+(st.sorts.length>1?(i+1):'')+'</span>':'';
    var w=st.widths[c.k],sty=w?' style="width:'+w+'px;min-width:'+w+'px;max-width:'+w+'px"':'';
    return '<th data-k="'+c.k+'" class="'+(c.t==='n'?'num':'')+'"'+sty+' title="Click to sort · Shift-click to add a sort · drag to move"><span class="th-label" draggable="true">'+esc(c.l)+'</span>'+ar+'<span class="col-resizer"></span></th>'}).join('');
  var tb=rows.map(function(r){return '<tr>'+cs.map(function(c){
    var v=r[c.k],h=c.h?c.h(r):esc(c.f?c.f(v):(v==null||v===''?'—':v)),cls=[c.t==='n'?'num':'',c.c?c.c(r):''].filter(Boolean).join(' ');
    var w=st.widths[c.k],sty=w?' style="max-width:'+w+'px"':'';
    return '<td'+(cls?' class="'+cls+'"':'')+sty+'>'+h+'</td>'}).join('')+'</tr>'}).join('');
  el.querySelector('thead').innerHTML='<tr>'+th+'</tr>';
  el.querySelector('tbody').innerHTML=tb||'<tr><td colspan="'+cs.length+'" class="empty">No rows</td></tr>';
  bindHead(b,el);
}
function bindHead(b,el){
  var st=S[b.id],table=el.querySelector('table'),dragKey=null;
  [].forEach.call(table.querySelectorAll('thead th'),function(th){
    var key=th.dataset.k;
    th.addEventListener('click',function(ev){
      if(ev.target.closest('.col-resizer'))return;
      var add=ev.shiftKey||ev.metaKey||ev.ctrlKey,s=st.sorts,i=s.findIndex(function(x){return x.k===key});
      if(add){if(i>=0)s[i].d=s[i].d==='asc'?'desc':'asc';else s.push({k:key,d:colOf(b,key).t==='n'?'desc':'asc'})}
      else{var only=s.length===1&&i===0?s[0]:null;st.sorts=[{k:key,d:only?(only.d==='asc'?'desc':'asc'):(colOf(b,key).t==='n'?'desc':'asc')}]}
      save('sorts.'+b.id,st.sorts);render(b)});
    th.querySelector('.col-resizer').addEventListener('pointerdown',function(ev){
      ev.preventDefault();ev.stopPropagation();var sx=ev.clientX,sw=th.getBoundingClientRect().width;
      var mv=function(e){var w=Math.max(50,Math.round(sw+e.clientX-sx));st.widths[key]=w;th.style.width=th.style.minWidth=th.style.maxWidth=w+'px'};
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
function renderChart(){
  var el=document.getElementById('box-chart'),rows=DATA.counts.filter(function(c){return !MARKET||c.m===MARKET});
  var mx=Math.max.apply(null,rows.map(function(c){return c.stated+c.tenant+c.zest}).concat([1]));
  var tot=rows.reduce(function(a,c){return a+c.stated+c.tenant+c.zest},0);
  el.querySelector('.shown').textContent=tot+' houses';
  el.querySelector('.chartbody').innerHTML='<div class="legend"><span><i class="s1"></i>Tenant, stated rent</span><span><i class="s2"></i>Tenant, no stated rent</span><span><i class="s3"></i>Zillow estimate only</span></div><div class="chart">'+
   rows.map(function(c){var t=c.stated+c.tenant+c.zest;
    return '<div class="crow"><div>'+esc(c.m)+'</div><div class="bar" title="'+t+'"><span class="s1" style="width:'+(c.stated/mx*100)+'%"></span><span class="s2" style="width:'+(c.tenant/mx*100)+'%"></span><span class="s3" style="width:'+(c.zest/mx*100)+'%"></span></div><div class="n">'+t+'</div></div>'}).join('')+'</div>';
}
function build(){
  $('boxes').innerHTML=BOXES.map(function(b){
    return '<section class="panel" id="box-'+b.id+'"><div class="panel-head"><h2>'+esc(b.title)+'</h2><span class="shown"></span><span class="spacer"></span>'+
      (b.chart?'':'<span class="sortbar"></span><button type="button" class="btn clr" data-noboxdrag>Clear sorts</button>')+'</div>'+
      (b.chart?'<div class="chartbody"></div>':'<div class="tw"><table data-nosort data-noreorder><thead></thead><tbody></tbody></table></div>')+'</section>'}).join('');
  BOXES.forEach(function(b){init(b);
    var c=document.querySelector('#box-'+b.id+' .clr');
    if(c)c.addEventListener('click',function(){S[b.id].sorts=[];save('sorts.'+b.id,[]);render(b)})});
  BOXES.forEach(render);
}
fetch('data/data.json?v='+Date.now()).then(function(r){return r.json()}).then(function(d){
  DATA=d;
  $('asof').textContent='Updated '+new Date(d.asof+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  var sel=$('market');d.markets.forEach(function(m){var o=document.createElement('option');o.value=m;o.textContent=m;sel.appendChild(o)});
  sel.addEventListener('change',function(){MARKET=sel.value;BOXES.forEach(render)});
  $('resetLayout').addEventListener('click',function(){
    if(window.boxdragReset)try{window.boxdragReset()}catch(e){}
    BOXES.forEach(function(b){if(b.chart)return;['w.','ord.'].forEach(function(p){try{localStorage.removeItem(LSP+p+b.id)}catch(e){}});init(b);S[b.id].widths={};S[b.id].order=b.cols.map(function(c){return c.k})});
    BOXES.forEach(render)});
  build();
}).catch(function(e){document.body.insertAdjacentHTML('beforeend','<p class="empty">Could not load data.</p>')});
})();
