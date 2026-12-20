const all=require('./vis.json'),groups=[...new Set(all.map(r=>r.group))].sort()
module.exports=all.map(r=>({...r,split:groups.indexOf(r.group)%3===0?'dev':'test'}))
