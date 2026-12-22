'use strict';
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),path=require('node:path');
const bin=path.resolve(process.argv[2]||'dist/routeforge');
const child=spawn(bin,['-no-browser'],{stdio:['ignore','pipe','pipe']});
let all='',finished=false;
const timeout=setTimeout(()=>finish(new Error('Timeout waiting for server')),10000);
function finish(error){if(finished)return;finished=true;clearTimeout(timeout);child.kill();if(error){console.error(error);process.exitCode=1;}}
child.on('error',finish);
child.on('exit',(c)=>{if(!finished)finish(new Error('Unexpected exit '+c))});
child.stderr.on('data',d=>process.stderr.write(d));
child.stdout.on('data',async d=>{all+=d;const m=all.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(!m||finished||child.started)return;child.started=true;
try{let url=m[0];let home=await fetch(url);assert.equal(home.status,200);assert.match(home.headers.get('content-security-policy'),/connect-src 'none'/);assert.match(await home.text(),/RouteForge/);for(let f of ['engine.js','app.js','style.css'])assert.equal((await fetch(url+'/'+f)).status,200);assert.equal((await fetch(url,{method:'POST'})).status,405);console.log('PASS loopback HTTP, assets and method restriction');finish()}catch(e){finish(e)}});
