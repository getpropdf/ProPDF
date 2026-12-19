// usage: node conv.js out.json file1.pdf [file2.pdf ...]   (env OPTS='{"oneSheet":true}')
const chromium=require('@sparticuz/chromium'),pp=require('puppeteer-core'),fs=require('fs');
(async()=>{
 const out=process.argv[2], files=process.argv.slice(3);
 const b=await pp.launch({executablePath:await chromium.executablePath(),args:chromium.args.concat(['--disable-web-security']),headless:true,protocolTimeout:600000});
 const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,300)));
 p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text().slice(0,200)); });
 await p.goto('http://localhost:8765/ProPDF.html#/pdf2excel',{waitUntil:'networkidle0'});
 const res={};
 for(const f of files){
  const b64=fs.readFileSync(f).toString('base64'); const t0=Date.now();
  const r=await p.evaluate(async(b64,opts)=>{
    const X=window.ProPDFXtract;
    X.ocrConfig={workerPath:location.origin+'/_t/worker.min.js',corePath:location.origin+'/_t/core',langPath:location.origin+'/_t/lang'};
    await window.ProPDFLibs.ensure('pdfjs'); await window.ProPDFLibs.ensure('jszip');
    const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
    const pdf=await pdfjsLib.getDocument({data:bin}).promise;
    const model=await X.convertPdf(pdf,opts,()=>{});
    const sum=X.modelSummary(model,'x.pdf');
    const blob=await X.buildXlsx(model.sheets.concat([X.infoSheet(model,sum.meta)]),window.JSZip);
    const ab=new Uint8Array(await blob.arrayBuffer()); let s=''; for(let i=0;i<ab.length;i++) s+=String.fromCharCode(ab[i]);
    const sheets=model.sheets.map(sh=>({name:sh.name,widths:sh.widths,merges:sh.merges,checks:sh.checks,
      rows:sh.rows.map(row=>(row||[]).map(c=>c&&!c.blank?{v:c.t==='s'?c.v:(c.src||String(c.v)),t:c.t,num:c.t!=='s'?c.v:undefined,fmt:c.fmt,b:c.b||undefined,i:c.i||undefined,al:c.al,bd:c.bd,fill:c.fill,sz:c.sz,verify:c.verify,hdr:c.hdr}:(c&&c.blank&&(c.bd||c.fill)?{v:'',bd:c.bd,fill:c.fill}:null)))}));
    return {sheets,tables:model.tables,ocrPages:model.ocrPages,ocrConf:model.ocrConf,xlsx:btoa(s)};
  },b64,JSON.parse(process.env.OPTS||'{"oneSheet":true}'));
  r.ms=Date.now()-t0; r.errs=errs.splice(0);
  fs.writeFileSync(f.replace(/\.pdf$/i,'')+'.out.xlsx',Buffer.from(r.xlsx,'base64')); delete r.xlsx;
  res[f]=r; console.error('done',f.split('/').pop(),r.ms+'ms',r.errs.length?r.errs:'');
 }
 fs.writeFileSync(out,JSON.stringify(res));
 await b.close();
})().catch(e=>{console.error('FATAL',e.message);process.exit(1)});
