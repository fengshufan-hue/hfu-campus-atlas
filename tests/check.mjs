import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const ctx=runInNewContext(read('src/osm-data.js')+'\n'+read('src/campus.js')+`\n({source:OSM_SOURCE,boundary:CAMPUS_OUTLINE,buildings:OSM_BUILDINGS,areas:OSM_AREAS,roads:OSM_ROADS,sites:SITES,catalog:CATALOG,landmarks:LANDMARKS,bounds:CAMPUS_BOUNDS,inside:insidePolygon,photoReference,photoLabels});`);
const {source,boundary,buildings,areas,roads,sites,catalog,landmarks,bounds,inside,photoReference,photoLabels}=ctx;
assert.equal(source.way,'705295154');
assert.equal(source.attribution,'© OpenStreetMap contributors · ODbL 1.0');
assert.equal(boundary.length,24);
assert.equal(buildings.length,23);
assert.equal(areas.length,8);
assert.equal(roads.length,31);
assert.equal(sites.length,31);
assert.equal(catalog.length,8);
assert.equal(photoLabels.length,8);
assert.ok(photoReference.officialGallery.includes('zs.hrbfu.edu.cn'));
assert.ok(photoReference.note.includes('不代表逐栋'));
assert.ok(catalog.every(s=>s.located===false&&s.kind==='catalog'));
assert.equal(landmarks.length,5);
assert.ok(landmarks.every(id=>sites.some(s=>s.id===id)));
const [xmin,zmin,xmax,zmax]=bounds;
for(const s of sites){
  assert.ok(s.outline.length>=4,`Too few points: ${s.id}`);
  assert.ok(s.outline.every(([x,z])=>x>=xmin&&x<=xmax&&z>=zmin&&z<=zmax),`Outside campus bounds: ${s.id}`);
  assert.ok(s.located&&s.osmId,`Missing OSM identity: ${s.id}`);
  if(s.kind==='osm-building')assert.equal(s.name.startsWith('建筑轮廓 '),true);
}
assert.ok(boundary.every(([x,z])=>x>=xmin&&x<=xmax&&z>=zmin&&z<=zmax));
assert.ok(inside((xmin+xmax)/2,(zmin+zmax)/2,boundary));
const html=read('index.html');
assert.ok(!/<(?:script|link)\b[^>]*(?:src|href)=["']https?:/i.test(html),'Unexpected runtime network dependency');
assert.ok(html.includes('OpenStreetMap contributors')&&html.includes('ODbL 1.0'),'Missing visible ODbL attribution');
assert.ok(html.includes('实景参考细节')&&html.includes('本校公开实景图'),'Missing photo-informed detail disclosure');
assert.equal((read('src/assets/photos.js').match(/data:image\//g)||[]).length,8);
assert.doesNotMatch(html,/<!-- (?:STYLES|THREE|PHOTOS|APP) -->/);
console.log(`Checked OSM way ${source.way}: ${boundary.length} boundary nodes, ${buildings.length} buildings, ${areas.length} areas, ${roads.length} paths, ${catalog.length} unresolved names, 8 embedded photos`);
