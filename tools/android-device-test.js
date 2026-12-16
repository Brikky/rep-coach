// Drives the installed Android app through its WebView (debug builds allow remote debugging).
// Usage (adb connected, app running): node tools/android-device-test.js out-dir
const {_android}=require('playwright');const fs=require('fs');
const out=process.argv[2]||'test-out';fs.mkdirSync(out,{recursive:true});
const log=(...a)=>{console.log(...a);fs.appendFileSync(out+'/result.txt',a.join(' ')+'\n')};
(async()=>{
  const [device]=await _android.devices();
  const wv=await device.webView({pkg:'com.brikky.repcoach'},{timeout:60000});
  const pg=await wv.page();
  const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error'&&!/^(INFO|[IWE]\d{4} )/.test(m.text()))errs.push(m.text())}); // MediaPipe's own INFO/glog lines arrive as console errors
  log('url',pg.url(),'native',await pg.evaluate(()=>!!window.Capacitor?.isNativePlatform?.()));
  await pg.evaluate((d)=>{localStorage.clear();localStorage.setItem('rc.ready','2');localStorage.setItem('rc.sound','voice');localStorage.setItem('rc.delegate',JSON.stringify(d));
    // skip the welcome flow and start from a known workout: squats 3x10, 60 s rest
    localStorage.setItem('rc.onboarded','true');localStorage.setItem('rc.workouts',JSON.stringify([{id:'t',name:'Test',ex:[{type:'squat',sets:3,reps:10,rest:60}]}]));localStorage.setItem('rc.cur','"t"')},process.env.DELEGATE||'GPU');
  await pg.reload();await pg.waitForSelector('#start');
  await device.screenshot({path:out+'/home.png'});
  await pg.click('#start');
  await pg.waitForTimeout(4000);await device.screenshot({path:out+'/ready.png'});
  for(let i=0;i<6;i++){await pg.waitForTimeout(5000);log('t+'+(i+1)*5+'s status:',JSON.stringify(await pg.textContent('#status')),'state',JSON.stringify(await pg.evaluate(()=>window.__rcTest.state)))}
  // model + camera: status clears (or says it can't see a person) once tracking runs on real camera frames
  const ok=await pg.waitForFunction(()=>{const s=document.getElementById('status');return s.classList.contains('hidden')||/see you|Move so/.test(s.textContent)},null,{timeout:120000}).then(()=>true).catch(()=>false);
  log('tracker running on camera:',ok,'status:',JSON.stringify(await pg.textContent('#status')));
  log('video size',await pg.evaluate(()=>{const v=document.getElementById('vid');return v.videoWidth+'x'+v.videoHeight}));
  // with the hand signal loaded in time, the first set waits for it after the countdown: start it with the button
  if((await pg.evaluate(()=>window.__rcTest.state.state))==='ready'){log('waiting for the hand signal: tapping Start now');await pg.click('#restSkip')}
  await pg.evaluate(()=>{const t0=performance.now();
    window.__rcTest.useDetector((v,now)=>{const ph=((now-t0)/1600)%1;const knee=(175-95*Math.sin(Math.PI*ph))*Math.PI/180;
      const lm=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.95}));const hip={x:.5,y:.5},kn={x:.55,y:.68};
      const thighA=Math.atan2(hip.y-kn.y,hip.x-kn.x);const shinA=thighA-knee;const an={x:kn.x+.18*Math.cos(shinA),y:kn.y+.18*Math.sin(shinA)};
      for(const i of [23,24])lm[i]={...hip,z:0,visibility:.95};for(const i of [25,26])lm[i]={...kn,z:0,visibility:.95};for(const i of [27,28])lm[i]={...an,z:0,visibility:.95};
      lm[11]=lm[12]={x:.5,y:.25,visibility:.95};return {landmarks:[lm]};});});
  await pg.waitForTimeout(22000);
  const st=await pg.evaluate(()=>window.__rcTest.state);
  const camOff=await pg.evaluate(()=>!document.getElementById('vid').srcObject);
  // battery saver: the camera is off during rests, unless the hand signal (on by default) needs it to see you
  const camRight=st.signal?!camOff:camOff;
  log('after simulated squats',JSON.stringify(st),'rest shown',await pg.isVisible('#rest'),'camera off in rest',camOff,'hand signal loaded',st.signal);
  log('PASS',ok&&st.state==='rest'&&st.pi===1&&camRight&&!errs.length?'yes':'no');
  log('errors',JSON.stringify(errs));
  await device.screenshot({path:out+'/after.png'});
  await device.close();
})().catch(e=>{log('FAIL',e.message);process.exit(1)});
