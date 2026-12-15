import fs from 'fs';import {RepCounter,LIB} from '../www/counter.js';
const [clip,ex,model='lite',ov='{}']=process.argv.slice(2);const O=JSON.parse(ov);for(const k in O)Object.assign(LIB[k],O[k]);
const d=JSON.parse(fs.readFileSync(`${process.env.DATA||'data'}/c15/${clip}.${model}.json`));const rc=new RepCounter(ex);let s='';
d.frames.forEach((fr,i)=>{let lm,wl;if(fr){lm=[];wl=[];d.ids.forEach((id,j)=>{const a=fr[j];lm[id]={x:a[0],y:a[1],z:a[2],visibility:a[3]};wl[id]={x:a[4],y:a[5],z:a[6]}})}
 const r=rc.update(lm,wl,i*1000/d.fps);s+=(r.warn?'W':r.angle==null?'.':Math.round(r.angle))+(r.rep?'*':'')+' ';});
console.log(s);
