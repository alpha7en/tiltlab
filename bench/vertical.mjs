// Run after prepare.py. Each fresh portrait crop goes through V2 Q8, including normalization.
import * as ort from './.runtime/ort.wasm.min.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync as exec} from 'node:child_process'
import {createRequire} from 'node:module'
const rows=createRequire(import.meta.url)('./split.cjs')
const [dir='vis',out='vertical',part=0,total=1]=process.argv.slice(2)
fs.mkdirSync(out,{recursive:true})
const {inferDepth}=Function(fs.readFileSync('../src/net.js','utf8')+';return {inferDepth}')()
ort.env.wasm.numThreads=1
const session=await ort.InferenceSession.create(new Uint8Array(fs.readFileSync('../ai/v2-q.bin')),{executionProviders:['wasm']})
let n=0
for(const [i,row] of rows.entries()){
 if(i%total!==+part)continue
 const file=path.join(out,row.name)
 if(fs.existsSync(file+'.json'))continue
 const aspect=i%2?9/16:3/4,h=448,w=h*aspect
 const crop=2*Math.floor(row.h*aspect/2),x=2*Math.floor((row.w-crop)/4)
 const data=exec('ffmpeg',['-v','error','-i',path.join(dir,row.name+'.jpg'),'-vf','crop='+crop+':'+row.h+':'+x+':0:exact=1,scale='+w+':'+h+':flags=area','-pix_fmt','rgba','-f','rawvideo','-'],{maxBuffer:2e6})
 if(data.length!==w*h*4)throw Error(row.name)
 const d=await inferDepth(ort,session,{width:w,height:h,data},364)
 fs.writeFileSync(file+'.rgba',data)
 fs.writeFileSync(file+'.raw',d.data)
 fs.writeFileSync(file+'.json',JSON.stringify({x,crop,w,h,W:d.W,H:d.H}))
 if(++n%25===0)console.log(n)
}
