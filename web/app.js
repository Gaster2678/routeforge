'use strict';
const $=id=>document.getElementById(id), F=Forge;
const labels={normal:'01 · Доставка',failover:'02 · Резерв',blackhole:'03 · Blackhole',loop:'04 · Петля',noroute:'05 · Нет маршрута',wan:'06 · Default',ttl:'07 · TTL = 1'};
const outcomes={DELIVERED:'Передан в локальный сегмент',EXITED:'Передан за пределы схемы',BLACKHOLE:'Отброшен: blackhole',NO_ROUTE:'Отброшен: нет маршрута',TTL_EXPIRED:'Отброшен: TTL исчерпан',FORWARD:'Пересылка'};
let model=F.defaultLab(),selected='EDGE',source='EDGE',snapshot=null,index=0,timer=null;
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a};
const button=(text,fn,cls)=>{const a=el('button',text,cls);a.type='button';a.addEventListener('click',fn);return a};
const opt=(s,value)=>{const a=el('option',s);a.value=value??s;return a};
const svg=(tag,attrs,text)=>{const a=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>a.setAttribute(k,v));if(text!==undefined)a.textContent=text;return a};
function alert(message){$('error').hidden=!message;$('error').textContent=message||''}
function safe(fn){try{alert('');fn()}catch(e){alert(e.message)}}
function stop(){if(timer!==null){clearInterval(timer);timer=null}$('auto').textContent='▶ Автопоказ'}
function change(fn){safe(()=>{const draft=F.clone(model);fn(draft);F.validate(draft);model=draft;snapshot=null;stop();if(!model.nodes.some(n=>n.id===selected))selected=model.nodes[0].id;if(!model.nodes.some(n=>n.id===source))source=model.nodes[0].id;render()})}
function fillSelect(sel,items,value){sel.replaceChildren(...items.map(x=>typeof x==='string'?opt(x):opt(x[0],x[1])));if(items.some(x=>(typeof x==='string'?x:x[1])===value))sel.value=value}
function getNode(){return model.nodes.find(n=>n.id===selected)}
function selectNode(id){selected=id;render()}
function linkToggle(i){change(d=>{d.links[i].up=!d.links[i].up})}
function mapCoords(n){return [62+n.x*6.35,47+n.y*3]}
function drawMap(){
 const map=$('map');map.replaceChildren();let active=snapshot?.hops[index],used=new Set();
 if(snapshot)for(let s of snapshot.hops.slice(0,index+1))if(s.next)used.add([s.node,s.next].sort().join('|'));
 model.links.forEach((l,i)=>{
  let A=mapCoords(model.nodes.find(n=>n.id===l.a)),B=mapCoords(model.nodes.find(n=>n.id===l.b)),attr={x1:A[0],y1:A[1],x2:B[0],y2:B[1]};
  map.append(svg('line',{...attr,class:'link'+(!l.up?' down':'')+(used.has([l.a,l.b].sort().join('|'))?' used':'')}));
  let h=svg('line',{...attr,class:'edge-hit',tabindex:'0',role:'button','aria-label':l.a+' — '+l.b+' '+(l.up?'включена':'выключена')});
  h.addEventListener('click',()=>linkToggle(i));h.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();linkToggle(i)}});map.append(h);
 });
 model.nodes.forEach(n=>{
  const [x,y]=mapCoords(n),g=svg('g',{transform:'translate('+x+' '+y+')',class:'node'+(n.id===selected?' selected':'')+(n.id===active?.node?' active':'')+(n.id===active?.node&&['TTL_EXPIRED','NO_ROUTE','BLACKHOLE'].includes(active.action)?' bad':''),role:'button',tabindex:0,'aria-label':'Таблица '+n.id});
  const w=Math.min(118,Math.max(74,n.id.length*9+20));
  g.append(svg('rect',{x:-w/2,y:-27,width:w,height:54,rx:9}),svg('text',{'text-anchor':'middle',y:6,'font-size':n.id.length>10?11:19},n.id.length>12?n.id.slice(0,11)+'…':n.id));
  g.addEventListener('click',()=>selectNode(n.id));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNode(n.id)}});map.append(g);
 });
}
function viaOptions(n){return [...model.links.filter(l=>l.a===n.id||l.b===n.id).map(l=>l.a===n.id?l.b:l.a),['LAN · передать','LAN'],['WAN · выход','WAN'],['DROP · blackhole','DROP']]}
function routeEditor(){
 const n=getNode();$('selected').textContent=n.id;$('x').value=n.x;$('y').value=n.y;$('deleteNode').disabled=model.nodes.length<=1;
 const opts=viaOptions(n);fillSelect($('via'),opts,$('via').value);
 const rows=$('routeRows');rows.replaceChildren();
 n.routes.forEach((r,i)=>{
  const row=el('tr'),field=(val,type)=>{const t=el('input');t.type=type;t.value=val;return t},c=field(r.cidr,'text'),v=el('select'),m=field(r.metric,'number'),on=el('input');m.min=0;m.max=65535;on.type='checkbox';on.checked=r.enabled;
  c.setAttribute('aria-label','Префикс '+(i+1));v.setAttribute('aria-label','Следующий узел '+(i+1));m.setAttribute('aria-label','Метрика '+(i+1));on.setAttribute('aria-label','Маршрут включён '+(i+1));
  fillSelect(v,opts,r.via);
  const apply=()=>change(d=>{d.nodes.find(x=>x.id===n.id).routes[i]={cidr:c.value.trim(),via:v.value,metric:Number(m.value),enabled:on.checked}});
  [c,v,m,on].forEach(t=>t.addEventListener('change',apply));
  const del=button('×',()=>change(d=>{d.nodes.find(x=>x.id===n.id).routes.splice(i,1)}),'danger');del.setAttribute('aria-label','Удалить маршрут '+(i+1));
  for(let item of [c,v,m,on,del]){let cell=el('td');cell.append(item);row.append(cell)}rows.append(row);
 });
}
function traceRender(){
 const hops=$('hops'),decision=$('decision'),outcome=$('outcome');hops.replaceChildren();decision.replaceChildren();$('back').disabled=!snapshot||index===0;$('forward').disabled=!snapshot||index===snapshot.hops.length-1;$('auto').disabled=!snapshot||snapshot.hops.length<2;$('stepcount').textContent=snapshot?(index+1)+' / '+snapshot.hops.length:'';
 if(!snapshot){outcome.className='outcome';outcome.textContent='Готов к запуску.';decision.append(el('p','Запусти трассу, чтобы увидеть сравнение префиксов, метрик и состояния линков.','muted'));return}
 let s=snapshot.hops[index],result=snapshot.result;outcome.className='outcome '+(['DELIVERED','EXITED'].includes(result)?'good':'bad');outcome.textContent=outcomes[result]+' · '+snapshot.hops.length+' решений';
 snapshot.hops.forEach((s,i)=>{
  let b=button('',()=>{stop();index=i;selected=s.node;render()},'hop'+(i===index?' current':''));
  b.append(el('strong',String(i+1).padStart(2,'0')+' '+s.node+' '),document.createTextNode(' · TTL '+s.ttlBefore+' → '+s.ttlAfter+' · '+outcomes[s.action]+(s.next?' → '+s.next:'')));
  if(s.loop)b.append(el('span',' ↻ Повторный узел','revisit'));hops.append(b);
 });
 decision.append(el('p',s.node+' · '+$('dest').value+' · TTL '+s.ttlBefore+' → '+s.ttlAfter,'muted'));
 if(s.action==='TTL_EXPIRED'){decision.append(el('p','TTL исчерпан; результат поиска не применяется.','muted'))}
 for(const r of s.candidates){
  const winner=s.winner?.index===r.index&&s.action!=='TTL_EXPIRED',why=winner?'ВЫБРАН':!r.enabled?'выключен':!r.match?'не совпадает':!r.available?'линк DOWN':s.action==='TTL_EXPIRED'?'TTL исчерпан':'меньше приоритет';
  let box=el('div',undefined,'decisionEntry'+(winner?' win':''));let left=el('div');left.append(el('strong',r.cidr+' → '+r.via),el('small',' · /'+r.bits+' · метрика '+r.metric));box.append(left,el('small',why));decision.append(box);
 }
 if(!s.candidates.length)decision.append(el('p','Таблица пуста.','muted'));
}
function render(){
 fillSelect($('source'),model.nodes.map(x=>x.id),source);
 const a=$('linkA').value,b=$('linkB').value;fillSelect($('linkA'),model.nodes.map(x=>x.id),a);fillSelect($('linkB'),model.nodes.map(x=>x.id),b||model.nodes[1]?.id);
 const ll=$('links');ll.replaceChildren();model.links.forEach((l,i)=>{const e=button(l.a+'–'+l.b+' '+(l.up?'UP':'DOWN'),()=>linkToggle(i),l.up?'':'off');const del=button('×',()=>change(d=>{d.links.splice(i,1);for(const n of d.nodes)n.routes=n.routes.filter(r=>!((n.id===l.a&&r.via===l.b)||(n.id===l.b&&r.via===l.a)))}),'danger');del.setAttribute('aria-label','Удалить линию '+l.a+'–'+l.b);const wrap=el('span');wrap.append(e,del);ll.append(wrap)});
 drawMap();routeEditor();traceRender();
}
function loadScenario(name){stop();const s=F.scenario(name);model=s.lab;source=s.start;selected=s.start;snapshot=null;$('dest').value=s.dest;$('ttl').value=s.ttl;alert('');render()}
for(const [name,title] of Object.entries(labels))$('scenarios').append(button(title,()=>loadScenario(name)));
$('reset').addEventListener('click',()=>loadScenario('normal'));
$('source').addEventListener('change',()=>{source=$('source').value;stop();snapshot=null;render()});
for(const k of ['dest','ttl'])$(k).addEventListener('change',()=>{stop();snapshot=null;render()});
$('addNode').addEventListener('click',()=>{const id=$('newNode').value.trim();change(d=>{d.nodes.push({id,x:25+d.nodes.length%5*14,y:25+d.nodes.length%4*18,routes:[]})});if(model.nodes.some(n=>n.id===id)){selected=id;$('newNode').value='';render()}});
$('deleteNode').addEventListener('click',()=>change(d=>{d.nodes=d.nodes.filter(n=>n.id!==selected);d.links=d.links.filter(l=>l.a!==selected&&l.b!==selected);d.nodes.forEach(n=>{n.routes=n.routes.filter(r=>r.via!==selected)})}));
$('addLink').addEventListener('click',()=>change(d=>{d.links.push({a:$('linkA').value,b:$('linkB').value,up:true})}));
$('move').addEventListener('click',()=>change(d=>{const n=d.nodes.find(x=>x.id===selected);n.x=Number($('x').value);n.y=Number($('y').value)}));
$('routeForm').addEventListener('submit',e=>{e.preventDefault();change(d=>{d.nodes.find(n=>n.id===selected).routes.push({cidr:$('cidr').value.trim(),via:$('via').value,metric:Number($('metric').value),enabled:true})})});
$('packetForm').addEventListener('submit',e=>{e.preventDefault();safe(()=>{stop();snapshot=F.trace(model,source,$('dest').value.trim(),Number($('ttl').value));index=0;selected=snapshot.hops[0].node;render()})});
function hop(delta){if(snapshot){index=Math.max(0,Math.min(snapshot.hops.length-1,index+delta));selected=snapshot.hops[index].node;if(index===snapshot.hops.length-1)stop();render()}}
$('back').addEventListener('click',()=>{stop();hop(-1)});$('forward').addEventListener('click',()=>{stop();hop(1)});$('auto').addEventListener('click',()=>{if(timer!==null){stop();return}if(!snapshot)return;if(index===snapshot.hops.length-1){index=0;selected=snapshot.hops[index].node;render()}$('auto').textContent='Ⅱ Пауза';timer=setInterval(()=>hop(1),720)});
$('save').addEventListener('click',()=>{const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,lab:model,source,dest:$('dest').value,ttl:Number($('ttl').value)},null,2)],{type:'application/json'}));a.href=url;a.download='routeforge-lab.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
$('load').addEventListener('click',()=>$('file').click());$('file').addEventListener('change',async()=>{const file=$('file').files[0];$('file').value='';if(!file)return;try{if(file.size>500000)throw Error('Файл слишком большой');const o=JSON.parse(await file.text());if(o.schema!==1)throw Error('Неизвестная версия формата');F.validate(o.lab);F.trace(o.lab,o.source,o.dest,o.ttl);model=F.clone(o.lab);source=selected=o.source;$('dest').value=o.dest;$('ttl').value=o.ttl;snapshot=null;stop();alert('');render()}catch(e){alert(e.message)}});
loadScenario('normal');
