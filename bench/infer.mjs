import * as ort from './.runtime/ort.wasm.min.mjs'
import fs from 'node:fs'
import {execFileSync as exec} from 'node:child_process'
const {inferDepth}=new Function(fs.readFileSync('../src/net.js','utf8')+';return {inferDepth}')()
ort.env.wasm.numThreads=1
const ses=await ort.InferenceSession.create(new Uint8Array(fs.readFileSync('../ai/v2-q.bin')),{executionProviders:['wasm']})
const [index=0,n=1]=process.argv.slice(2).map(Number)
const list=JSON.parse(fs.readFileSync('vis.json')).sort((a,b)=>a.name.slice(-6).localeCompare(b.name.slice(-6)))
for(const [i,{name}] of list.entries()){
 if(i%n!==index)continue
 const k='vis/'+name
 if(fs.existsSync(k+'.raw'))continue
 const width=448
 const data=exec('ffmpeg',['-v','error','-i',k+'.jpg','-vf','scale='+width+':-1:flags=area','-pix_fmt','rgba','-f','rawvideo','-'],{maxBuffer:5e6})
 const height=data.length/(4*width)
 const start=performance.now()
 const {data:z}=await inferDepth(ort,ses,{width,height,data},364)
 fs.writeFileSync(k+'.rgba',data);fs.writeFileSync(k+'.raw',z)
 console.log(i,name,height,Math.round(performance.now()-start))
}
