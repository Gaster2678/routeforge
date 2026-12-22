(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Forge=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const clone=o=>JSON.parse(JSON.stringify(o));
const ip=s=>{if(typeof s!=='string'||!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(s))throw Error('Некорректный IPv4: '+s);let a=s.split('.').map(Number);if(a.some(n=>n>255))throw Error('Некорректный IPv4: '+s);return a.reduce((x,n)=>(x*256+n)>>>0,0)};
const format=n=>[24,16,8,0].map(k=>(n>>>k)&255).join('.');
function prefix(s){
 let m=typeof s==='string'&&s.match(/^(.+)\/(0|[1-9]|[12]\d|3[012])$/);if(!m)throw Error('Некорректный CIDR: '+s);
 let bits=Number(m[2]),address=ip(m[1]),mask=bits===0?0:(0xffffffff<<(32-bits))>>>0,network=(address&mask)>>>0;
 if(address!==network)throw Error('Префикс должен быть адресом сети: '+format(network)+'/'+bits);
 return {bits,network,mask};
}
const match=(n,p)=>((n&p.mask)>>>0)===p.network;
const idok=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,24}$/.test(s);
function validate(lab){
 if(!lab||!Array.isArray(lab.nodes)||!Array.isArray(lab.links)||lab.nodes.length<1||lab.nodes.length>24||lab.links.length>120)throw Error('Нужно 1–24 маршрутизатора и не более 120 линков.');
 const ids=new Set();
 for(const n of lab.nodes){
  if(!idok(n.id)||['LAN','WAN','DROP'].includes(n.id)||ids.has(n.id))throw Error('Неверный или повторный ID узла: '+n.id);ids.add(n.id);
  if(!Number.isFinite(n.x)||!Number.isFinite(n.y)||n.x<0||n.x>100||n.y<0||n.y>100)throw Error('Координаты вне диапазона 0–100.');
  if(!Array.isArray(n.routes)||n.routes.length>100)throw Error('Нужно не более 100 маршрутов на узел.');
 }
 const connections=new Set();
 for(const l of lab.links){
  if(!ids.has(l.a)||!ids.has(l.b)||l.a===l.b||typeof l.up!=='boolean')throw Error('Некорректный линк.');
  let key=[l.a,l.b].sort().join('|');if(connections.has(key))throw Error('Повторный линк: '+key);connections.add(key);
 }
 for(const n of lab.nodes)for(const r of n.routes){
  prefix(r.cidr);if(!Number.isInteger(r.metric)||r.metric<0||r.metric>65535||typeof r.enabled!=='boolean')throw Error('Некорректная метрика или enabled.');
  if(!['LAN','DROP','WAN'].includes(r.via)&&(!ids.has(r.via)||r.via===n.id||!connections.has([n.id,r.via].sort().join('|'))))throw Error('Нет прямого линка '+n.id+' → '+r.via);
 }
 return lab;
}
const defaultLab=()=>({nodes:[
 {id:'EDGE',x:13,y:50,routes:[{cidr:'0.0.0.0/0',via:'ISP',metric:1,enabled:true},{cidr:'10.44.0.0/16',via:'CORE',metric:5,enabled:true},{cidr:'10.44.20.0/24',via:'BACKUP',metric:100,enabled:true},{cidr:'10.44.20.0/24',via:'CORE',metric:10,enabled:true},{cidr:'10.44.20.128/25',via:'DROP',metric:200,enabled:true}]},
 {id:'CORE',x:46,y:20,routes:[{cidr:'10.44.20.0/24',via:'LAN',metric:0,enabled:true},{cidr:'0.0.0.0/0',via:'EDGE',metric:1,enabled:true}]},
 {id:'BACKUP',x:46,y:80,routes:[{cidr:'10.44.20.0/24',via:'LAN',metric:0,enabled:true}]},
 {id:'ISP',x:84,y:50,routes:[{cidr:'0.0.0.0/0',via:'WAN',metric:1,enabled:true}]}
 ],links:[{a:'EDGE',b:'CORE',up:true},{a:'EDGE',b:'BACKUP',up:true},{a:'EDGE',b:'ISP',up:true}]});
function trace(lab,start,destination,ttl=8){
 validate(lab);const dst=ip(destination);if(!Number.isInteger(ttl)||ttl<1||ttl>255)throw Error('TTL должен быть от 1 до 255.');
 const by=new Map(lab.nodes.map(n=>[n.id,n]));if(!by.has(start))throw Error('Начальный узел не существует.');
 const hops=[],visited=new Set();let node=start;
 const link=(a,b)=>lab.links.find(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a));
 while(ttl>0){
  const before=ttl,loop=visited.has(node);visited.add(node);
  const candidates=by.get(node).routes.map((r,index)=>{let p=prefix(r.cidr),hop=link(node,r.via),special=['LAN','WAN','DROP'].includes(r.via),available=special||Boolean(hop&&hop.up);
   return {...r,index,bits:p.bits,match:match(dst,p),available,eligible:r.enabled&&match(dst,p)&&available};});
  const eligible=candidates.filter(r=>r.eligible).sort((a,b)=>b.bits-a.bits||a.metric-b.metric||a.index-b.index);
  let winner=eligible[0]??null;
  let step={node,ttlBefore:before,ttlAfter:before,loop,candidates,winner,action:'',next:null};hops.push(step);
  if(ttl===1){step.ttlAfter=0;step.action='TTL_EXPIRED';return {result:step.action,hops};}
  if(!winner){step.action='NO_ROUTE';return {result:step.action,hops};}
  if(winner.via==='DROP'){step.action='BLACKHOLE';return {result:step.action,hops};}
  step.ttlAfter=--ttl;
  if(winner.via==='LAN'||winner.via==='WAN'){step.action=winner.via==='LAN'?'DELIVERED':'EXITED';return {result:step.action,hops};}
  step.action='FORWARD';step.next=winner.via;node=step.next;
 }
 throw Error('Невозможное состояние');
}
function scenario(name){
 let l=defaultLab(),dest='10.44.20.73',ttl=8;
 if(name==='failover')l.links[0].up=false;
 if(name==='blackhole')dest='10.44.20.200';
 if(name==='loop'){l.nodes[1].routes[0].enabled=false;ttl=6;}
 if(name==='noroute'){l.nodes[0].routes.forEach(r=>r.enabled=false);}
 if(name==='wan')dest='203.0.113.8';
 if(name==='ttl')ttl=1;
 return {lab:l,dest,ttl,start:'EDGE'};
}
return {ip,format,prefix,match,validate,defaultLab,trace,scenario,clone};
});
