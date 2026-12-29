import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const {sites,avenue,districts,landmarks,bounds,inside}=runInNewContext(read('src/campus.js')+`
({sites:SITES,avenue:AVENUE,districts:DISTRICTS,landmarks:LANDMARKS,bounds:CAMPUS_BOUNDS,inside:insidePolygon});`);
const [xmin,zmin,xmax,zmax]=bounds;
assert.equal(sites.length,38);
const keys=new Set([...sites,avenue].map(x=>x.id));
assert.equal(keys.size,39);
assert.equal(landmarks.length,5);
assert.ok(landmarks.every(id=>keys.has(id)));
assert.equal(sites.filter(s=>s.district==='residence').length,18);
for(const s of [...sites,avenue]){
  assert.ok(districts[s.district],`Invalid district: ${s.id}`);
  assert.ok(s.outline.length>=4&&s.outline.every(([x,z])=>x>=xmin&&x<=xmax&&z>=zmin&&z<=zmax),`Footprint outside the design bounds: ${s.id}`);
  if(s.entry)assert.ok(sites.filter(x=>x.h>4).every(x=>!inside(...s.entry,x.outline)),`Entry inside a building: ${s.id}`);
}
function crossings(a,b){
  const orient=([x,z],[u,v],[p,q])=>(u-x)*(q-z)-(v-z)*(p-x);
  return a.some((x,i)=>b.some((p,j)=>{
    const y=a[(i+1)%a.length],q=b[(j+1)%b.length];
    return orient(x,y,p)*orient(x,y,q)<-1e-8&&orient(p,q,x)*orient(p,q,y)<-1e-8;
  }));
}
for(const a of sites)for(const b of sites){
  if(a.id>=b.id)continue;
  assert.ok(!crossings(a.outline,b.outline)&&!a.outline.some(p=>inside(...p,b.outline))&&!b.outline.some(p=>inside(...p,a.outline)),`Overlapping footprints: ${a.id} / ${b.id}`);
}
const html=read('index.html');
assert.ok(!/<(?:script|link)\b[^>]*(?:src|href)=["']https?:/i.test(html),'Unexpected runtime network dependency');
assert.equal((read('src/assets/photos.js').match(/data:image\//g)||[]).length,8);
assert.doesNotMatch(html,/<!-- (?:STYLES|THREE|PHOTOS|APP) -->/);
console.log(`Checked ${sites.length} directory footprints, ${landmarks.length} landmarks, ${keys.size} unique features and 8 embedded photos`);
