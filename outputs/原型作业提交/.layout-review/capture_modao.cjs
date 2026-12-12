const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1208-852-0_26.1208.852.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
(async()=>{
 const root=path.resolve(__dirname,'../../..');
 const source=path.join(root,'deliverables/system-prototype/04-modao-prototype/proto-click.html');
 const out=path.join(__dirname,'modao-images');fs.mkdirSync(out,{recursive:true});
 const html=fs.readFileSync(source,'utf8');
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Quark/7.6.0.1089/quark.exe',timeout:20000});
 const context=await browser.newContext({viewport:{width:1440,height:1024},deviceScaleFactor:2,locale:'zh-CN'});
 const page=await context.newPage();
 const rows=[];
 for(let i=0;i<=20;i++){
   const active=html.replace(/ checked/g,'').replace(`id="p${i}"`,`id="p${i}" checked`);
   await page.setContent(active,{waitUntil:'load'});
   await page.evaluate(()=>document.fonts.ready);
   const heading=await page.locator(`#s${i}`).innerText();
   await page.screenshot({path:path.join(out,`P${String(i).padStart(2,'0')}.png`)});
   rows.push({id:i,text:heading});
   console.log(`Rendered ${i}/20`);
 }
 fs.writeFileSync(path.join(out,'page-text.json'),JSON.stringify(rows,null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
