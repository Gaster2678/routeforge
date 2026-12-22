const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
class E{
 constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.value='';this.checked=false;this.attrs={};this._text=''}
 set textContent(x){this._text=String(x);this.children=[]}get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('')}
 append(...children){this.children.push(...children);if(this.tagName==='select'&&!this.value)this.value=this.children[0]?.value??''}
 replaceChildren(...children){this.children=[];if(this.tagName==='select')this.value='';this.append(...children)}
 setAttribute(k,v){this.attrs[k]=v}addEventListener(k,v){this.handlers[k]=v}
 click(){if(!this.disabled)this.handlers.click?.({preventDefault(){}})}remove(){}
}
const html=fs.readFileSync('web/index.html','utf8'),nodes={};
for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g))nodes[m[2]]=new E(m[1]);
const document={getElementById:k=>nodes[k],createElement:t=>new E(t),createElementNS:(_,t)=>new E(t),createTextNode:t=>({textContent:t}),body:new E('body')};
const ctx={document,Forge:require(process.cwd()+'/web/engine.js'),console,setInterval,clearInterval,setTimeout};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('web/app.js','utf8'),ctx);
const step=(s)=>vm.runInContext(s,ctx);
assert.equal(step('selected'),'EDGE');
nodes.packetForm.handlers.submit({preventDefault(){}});
assert.equal(step('snapshot.result'),'DELIVERED');
nodes.forward.click();assert.equal(step('selected'),'CORE');
nodes.scenarios.children[1].click();nodes.packetForm.handlers.submit({preventDefault(){}});
assert.equal(step('snapshot.hops[0].next'),'BACKUP');
nodes.reset.click();
nodes.newNode.value='R4';nodes.addNode.click();assert.ok(step("model.nodes.some(n=>n.id==='R4')"));
nodes.linkA.value='CORE';nodes.linkB.value='R4';nodes.addLink.click();assert.ok(step("model.links.some(l=>l.a==='CORE'&&l.b==='R4')"));
nodes.selected.textContent='x';nodes.cidr.value='192.0.2.0/24';nodes.via.value='LAN';nodes.metric.value='5';nodes.routeForm.handlers.submit({preventDefault(){}});
assert.equal(step("model.nodes.find(n=>n.id==='R4').routes[0].cidr"),'192.0.2.0/24');
nodes.deleteNode.click();assert.ok(!step("model.nodes.some(n=>n.id==='R4')"));assert.ok(!step("model.links.some(l=>l.b==='R4')"));
console.log('PASS UI scenario, trace, next hop, add node/line/route, delete node')
