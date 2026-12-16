// Checks the hand signal in the app: a still, raised open hand held 3 s finishes the set, and during the
// rest it starts the next set early; squatting with hands down never triggers it. With a get-ready
// countdown, the first set waits for the signal once the countdown runs out.
// Uses a simulated body (no camera model) and a stand-in gesture recognizer that always sees an open palm,
// so it tests the app's rules (hand raised and still, body upright, 3 s hold) rather than the models.
// Usage: npm run serve (in another shell), then node tools/signal-test.js
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const pg=await b.newPage();const errs=[];
  pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error'&&!/^(INFO|[IWE]\d{4} )/.test(m.text()))errs.push(m.text())});
  await pg.goto('http://localhost:8765/');
  await pg.evaluate(()=>{localStorage.clear();localStorage.setItem('rc.ready','0');localStorage.setItem('rc.onboarded','true');localStorage.setItem('rc.sound','"off"');localStorage.setItem('rc.autoend','false');
    localStorage.setItem('rc.workouts',JSON.stringify([{id:'t',name:'T',ex:[{type:'squat',sets:3,reps:50,rest:60}]}]));localStorage.setItem('rc.cur','"t"')});
  await pg.reload();await pg.waitForSelector('#start');
  await pg.click('#start');
  await pg.waitForFunction(()=>window.__rcTest.state.state==='work',null,{timeout:30000});
  // Simulated person, standing and squatting; window.__hand='up' raises the right hand above the shoulder and holds it still.
  await pg.evaluate(()=>{const t0=performance.now();window.__hand='down';
    window.__rcTest.useRecognizer(()=>({gestures:[[{categoryName:'Open_Palm',score:.8}]]}));
    window.__rcTest.useDetector((v,now)=>{const ph=((now-t0)/1600)%1,sq=window.__hand==='down'?Math.sin(Math.PI*ph):0;
      const knee=(175-95*sq)*Math.PI/180,P=(x,y)=>({x,y,z:0,visibility:.95});
      const lm=Array.from({length:33},()=>P(.5,.5));const hip=P(.5,.55+.08*sq),kn=P(.55,.72);
      const thighA=Math.atan2(hip.y-kn.y,hip.x-kn.x),shinA=thighA-knee,an=P(kn.x+.18*Math.cos(shinA),kn.y+.18*Math.sin(shinA));
      lm[23]=lm[24]=hip;lm[25]=lm[26]=kn;lm[27]=lm[28]=an;lm[11]=P(.45,.3+.08*sq);lm[12]=P(.55,.3+.08*sq);lm[0]=P(.5,.2+.08*sq);
      lm[13]=P(.42,.42);lm[15]=P(.42,.53);lm[19]=P(.42,.56);lm[16]=P(.58,.53);lm[20]=P(.58,.56); // hands by the hips
      if(window.__hand==='up'){lm[14]=P(.65,.25);lm[16]=P(.66,.14);lm[20]=P(.66,.10)}
      return {worldLandmarks:[lm],landmarks:[lm]};});});
  let ok=true;const check=(c,m)=>{console.log(c?'ok  ':'FAIL',m);if(!c)ok=false};
  const st=()=>pg.evaluate(()=>window.__rcTest.state);
  await pg.waitForTimeout(1000);
  check(await pg.textContent('#phase')==='Hold still to start','set starts with "Hold still to start"');
  await pg.waitForTimeout(8000);
  let s=await st();check(s.state==='work'&&s.reps>=3,`squatting straight away with hands down: counted once the reps are steady, still in the set (${s.state}, ${s.reps} reps)`);
  check(await pg.isVisible('#sigHint'),'hint under Set done is shown');
  await pg.evaluate(()=>window.__hand='up');const t1=Date.now();
  await pg.waitForTimeout(1500);
  check(await pg.isVisible('#sig')&&(await st()).state==='work','holding a hand up shows the hold ring, set not ended yet');
  await pg.waitForFunction(()=>window.__rcTest.state.state==='rest',null,{timeout:8000}).catch(()=>{});
  s=await st();const dt=(Date.now()-t1)/1000;
  check(s.state==='rest'&&dt>=2.9&&dt<5,`hand held up: set ended after ${dt.toFixed(1)} s (${s.history.length} set logged)`);
  check(s.cam,'camera stays on during the rest');
  check(await pg.isVisible('#restSigHint'),'hint on the rest screen is shown');
  await pg.waitForTimeout(2500);
  check((await st()).state==='rest','hand still up after the set ended: rest is not skipped until the hand comes down');
  await pg.evaluate(()=>window.__hand='down');await pg.waitForTimeout(1500);
  await pg.evaluate(()=>window.__hand='up');const t2=Date.now();
  await pg.waitForFunction(()=>window.__rcTest.state.state==='work',null,{timeout:8000}).catch(()=>{});
  s=await st();check(s.state==='work'&&s.pi===1,`raised again during rest: next set started after ${((Date.now()-t2)/1000).toFixed(1)} s with ${s.restLeft} s of rest left`);
  // Get-ready countdown with the hand signal on: the first set waits for the signal.
  await pg.evaluate(()=>{localStorage.setItem('rc.ready','2');0});
  await pg.reload();await pg.waitForSelector('#start');
  await pg.evaluate(()=>{window.__hand='still';window.__rcTest.useRecognizer(()=>({gestures:[[{categoryName:'Open_Palm',score:.8}]]}))});
  await pg.click('#start');
  await pg.waitForFunction(()=>window.__rcTest.state.state==='ready',null,{timeout:30000});
  await pg.evaluate(()=>{window.__rcTest.useDetector((v,now)=>{const P=(x,y)=>({x,y,z:0,visibility:.95}),lm=Array.from({length:33},()=>P(.5,.5));
    lm[23]=lm[24]=P(.5,.55);lm[25]=lm[26]=P(.52,.72);lm[27]=lm[28]=P(.5,.9);lm[11]=P(.45,.3);lm[12]=P(.55,.3);lm[0]=P(.5,.2);
    lm[13]=P(.42,.42);lm[15]=P(.42,.53);lm[19]=P(.42,.56);lm[16]=P(.58,.53);lm[20]=P(.58,.56);
    if(window.__hand==='up'){lm[14]=P(.65,.25);lm[16]=P(.66,.14);lm[20]=P(.66,.10)}
    return {worldLandmarks:[lm],landmarks:[lm]}})});
  await pg.waitForTimeout(5000);
  s=await st();check(s.state==='ready','countdown ran out: still waiting for the signal');
  check(/Hold up an open hand to start/.test(await pg.textContent('#restSigHint')),'rest screen says to hold up an open hand to start');
  await pg.evaluate(()=>window.__hand='up');
  await pg.waitForFunction(()=>window.__rcTest.state.state==='work',null,{timeout:8000}).catch(()=>{});
  check((await st()).state==='work','hand held up: first set started');
  await pg.evaluate(()=>window.__hand='still');await pg.waitForTimeout(2500);
  check(await pg.textContent('#phase')!=='Hold still to start','standing still in the start position: counting started ('+await pg.textContent('#phase')+')');
  check(!errs.length,'no page errors '+JSON.stringify(errs));
  console.log(ok?'PASS':'FAIL');await b.close();process.exit(ok?0:1);
})();
