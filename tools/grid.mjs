import {execSync} from 'child_process';
const ex=process.argv[2],amps=JSON.parse(process.argv[3]),lims=JSON.parse(process.argv[4]),fracs=[0.3,0.35,0.4];
const res=[];
for(const a of amps)for(const l of lims)for(const f of fracs){
 const out=execSync(`node ${new URL('eval.mjs',import.meta.url).pathname} lite ${ex} '${JSON.stringify({[ex]:{amp:a,lim:l}})}' '${JSON.stringify({frac:f})}'`).toString();
 const m=out.match(/exact=(\d+) within1=(\d+) MAE=([\d.]+) relErr=(\d+)/);res.push({a,l,f,exact:+m[1],w1:+m[2],mae:+m[3],rel:+m[4]});}
res.sort((x,y)=>x.rel-y.rel||x.mae-y.mae);console.log(ex,JSON.stringify(res.slice(0,4)));
