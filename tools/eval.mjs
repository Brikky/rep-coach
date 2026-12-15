// node eval.mjs [model] [exFilter] [json overrides]
import fs from 'fs';
import {RepCounter,LIB} from '../www/counter.js';
const [model='lite',filt='',ov='{}',opts='{}']=process.argv.slice(2);
const O=JSON.parse(ov);for(const k in O)Object.assign(LIB[k],O[k]);
const DATA=process.env.DATA||'data';
const man=JSON.parse(fs.readFileSync(process.env.MANIFEST||`${DATA}/clips.json`));
const rows=[];
for(const c of man){ if(filt&&c.ex!==filt)continue;
  const f=`${DATA}/`+c.file.replace('clips/','c15/').replace(/\.\w+$/,`.${model}.json`); if(!fs.existsSync(f))continue;
  const d=JSON.parse(fs.readFileSync(f)); const rc=new RepCounter(c.ex,JSON.parse(opts)); let got=0,miss=0;
  const step=process.env.FPS?d.fps/+process.env.FPS:1; let next=0; // FPS=12 resamples the 15 fps dumps to mimic a slower camera
  d.frames.forEach((fr,i)=>{ if(i+1e-6<next)return; next+=step; let lm,wl; if(fr){lm=[];wl=[];d.ids.forEach((id,j)=>{const a=fr[j];lm[id]={x:a[0],y:a[1],z:a[2],visibility:a[3]};wl[id]={x:a[4],y:a[5],z:a[6]}})} else miss++;
    const r=rc.update(lm,wl,i*1000/d.fps); if(r.rep)got++; });
  rows.push({clip:c.file.split('/')[1],ex:c.ex,exp:c.expected,got,err:got-c.expected,nopose:+(miss/d.frames.length).toFixed(2)});
}
const by={};for(const r of rows){(by[r.ex]??={n:0,exact:0,obo:0,mae:0,rel:0});const b=by[r.ex];b.n++;b.exact+=r.err===0;b.obo+=Math.abs(r.err)<=1;b.mae+=Math.abs(r.err);b.rel+=Math.abs(r.err)/Math.max(1,r.exp)}
if(process.env.V)for(const r of rows)console.log(JSON.stringify(r));
for(const [k,b] of Object.entries(by))console.log(k.padEnd(7),`n=${b.n} exact=${b.exact} within1=${b.obo} MAE=${(b.mae/b.n).toFixed(2)} relErr=${(100*b.rel/b.n).toFixed(0)}%`);
