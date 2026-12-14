const {chromium}=require('/opt/node-tools/node_modules/playwright');const fs=require('fs');
const files=process.argv.slice(3),model=process.argv[2];
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 const q=[...files];const work=async()=>{while(q.length){const f=q.shift();const out=f.replace(/\.webm$/,`.${model}.json`);if(fs.existsSync(out))continue;
  const pg=await b.newPage();const t=Date.now();await pg.goto(`http://localhost:8766/tools/dump.html?v=${f}&model=${model}`);
  await pg.waitForFunction(()=>window.result,null,{timeout:1800000});fs.writeFileSync(out,JSON.stringify(await pg.evaluate(()=>window.result)));
  console.log(f,((Date.now()-t)/1000).toFixed(0)+'s');await pg.close()}};
 await Promise.all([work(),work(),work()]);await b.close()})();
