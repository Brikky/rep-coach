// Checks spoken coaching in a browser: recorded clips play (not the device voice) through a short workout.
// Usage: npm run serve (in another shell), then node tools/voice-test.js [voice]
const {chromium}=require('playwright');
(async()=>{
  const voice=process.argv[2]||'heart';
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();const errs=[];
  pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.addInitScript(()=>{
    window.__voiceLog=[];const L=(...a)=>window.__voiceLog.push(a.join(' '));
    const f=window.fetch;window.fetch=function(u,...r){if(String(u).includes('.mp3'))L('clip',String(u).replace(/^.*voice\//,''));return f.call(this,u,...r)};
    const st=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){L('play',this.buffer.duration.toFixed(2)+'s');return st.apply(this,a)};
    if(window.speechSynthesis){const sp=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=u=>{if(u.text.trim())L('device',u.text);setTimeout(()=>u.onend?.(),50)}}
  });
  await pg.goto('http://localhost:8765/');
  await pg.evaluate(v=>{localStorage.clear();localStorage.setItem('rc.ready','3');localStorage.setItem('rc.signal','false');localStorage.setItem('rc.onboarded','true');localStorage.setItem('rc.sound','"voice"');localStorage.setItem('rc.voice',JSON.stringify(v));
    localStorage.setItem('rc.workouts',JSON.stringify([{id:'t',name:'T',ex:[{type:'squat',sets:2,reps:4,rest:5}]}]));localStorage.setItem('rc.cur','"t"')},voice);
  await pg.reload();await pg.waitForSelector('#start');
  console.log('voice picker visible',await pg.isVisible('#voiceSel'),'value',await pg.inputValue('#voiceSel'));
  await pg.click('#start');
  await pg.waitForFunction(()=>/pose tracker/i.test(document.getElementById('status').textContent)===false,null,{timeout:60000});await pg.waitForTimeout(500);
  await pg.evaluate(()=>{const t0=performance.now();
    window.__rcTest.useDetector((v,now)=>{const ph=((now-t0)/1600)%1;const knee=(175-95*Math.sin(Math.PI*ph))*Math.PI/180;
      const lm=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.95}));const hip={x:.5,y:.5},kn={x:.55,y:.68};
      const thighA=Math.atan2(hip.y-kn.y,hip.x-kn.x);const shinA=thighA-knee;const an={x:kn.x+.18*Math.cos(shinA),y:kn.y+.18*Math.sin(shinA)};
      for(const i of [23,24])lm[i]={...hip,z:0,visibility:.95};for(const i of [25,26])lm[i]={...kn,z:0,visibility:.95};for(const i of [27,28])lm[i]={...an,z:0,visibility:.95};
      lm[11]=lm[12]={x:.5,y:.25,visibility:.95};return {worldLandmarks:[lm],landmarks:[lm]};});});
  await pg.waitForFunction(()=>!document.getElementById('done').classList.contains('hidden'),null,{timeout:90000}).catch(()=>{});
  await pg.waitForTimeout(3000);
  const log=await pg.evaluate(()=>window.__voiceLog);
  console.log(log.join('\n'));
  const plays=log.filter(l=>l.startsWith('play')).length,dev=log.filter(l=>l.startsWith('device')).length;
  const done=await pg.isVisible('#done');
  console.log('workout finished',done,'clips played',plays,'device-voice lines',dev,'errors',JSON.stringify(errs));
  console.log('PASS',done&&plays>15&&dev===0&&!errs.length?'yes':'no');
  await b.close();
})();
