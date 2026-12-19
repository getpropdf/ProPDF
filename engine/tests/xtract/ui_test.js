const chromium=require('@sparticuz/chromium'),pp=require('puppeteer-core'),fs=require('fs');
const OUT=process.env.OUT||'/tmp/ui/';fs.mkdirSync(OUT,{recursive:true});const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const files=process.argv.slice(2);
const b=await pp.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
const p=await b.newPage();await p.setViewport({width:1366,height:900});
const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await p.evaluateOnNewDocument(()=>{window.__dl=[];const oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){const n=this.download;fetch(this.href).then(r=>r.arrayBuffer()).then(buf=>{let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);window.__dl.push({name:n,b64:btoa(s)})});return}return oc.call(this)};});
for(const f of files){
 await p.goto('http://localhost:8765/ProPDF.html#/pdf2excel',{waitUntil:'networkidle0'});await sleep(800);
 await p.evaluate(()=>{const o=location.origin;ProPDFXtract.ocrConfig={workerPath:o+'/_t/worker.min.js',corePath:o+'/_t/core',langPath:o+'/_t/lang'}});
 const inp=await p.$('#main input[type=file]');await inp.uploadFile(f);await sleep(800);
 const btn=await p.evaluate(()=>{const t=[...document.querySelectorAll('#main .btn')].find(x=>!x.classList.contains('secondary')&&x.offsetParent&&!x.disabled);t.click();return t.textContent.trim()});
 let r;for(let k=0;k<200;k++){await sleep(500);r=await p.evaluate(()=>({dl:window.__dl.length,res:[...document.querySelectorAll('#main .result.show')].map(x=>x.textContent.trim())}));if(r.dl&&r.res.length)break;}
 const dl=await p.evaluate(()=>window.__dl);
 for(const d of dl){fs.writeFileSync(OUT+d.name,Buffer.from(d.b64,'base64'));}
 console.log(f.split('/').pop(),'| btn:',btn,'| dl:',dl.map(d=>d.name),'\n  msg:',r.res.join(' / '),'\n  errs:',errs.splice(0));
 await p.screenshot({path:OUT+f.split('/').pop()+'.png'});
}
await b.close()})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
