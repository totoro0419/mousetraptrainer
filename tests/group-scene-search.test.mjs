import test from 'node:test';
import assert from 'node:assert/strict';
import {searchPracticeScenes} from '../dist/modules/practice-scenes.js';
import {selectRange} from '../dist/modules/session.js';
function fixture(groups){return {id:'fixture',scenes:groups.map((_,i)=>({id:'s'+i,title:'Scene '+i})),lines:groups.flatMap((g,i)=>g.map((speaker,j)=>({scene:'s'+i,id:i+'-'+j,speaker,text:'Example words'})))};}
test('exact: maximal runs, all selected roles, scene-local inclusive indices',()=>{
 const data=fixture([['X','A','B','A','C','B','X','A','C','B'],['C','A']]);
 const r=searchPracticeScenes(data,['A','B','C'],{sort:'script'});
 assert.deepEqual(r.matches.map(p=>[p.scene,p.from,p.to]),[['s0',2,6],['s0',8,10]]);
 for(const p of r.matches){const lines=selectRange(data,p);assert.equal(lines.length,p.length);assert.equal(p.otherCount,0);assert.ok(p.byRole.every(x=>x.count>0));}
});
test('flex: preserve other roles, limit proportion, no cross-scene results',()=>{
 const data=fixture([['A','B','X','C','A','B'],['A','B','X','X','X','X','C','A']]);
 const r=searchPracticeScenes(data,['A','B','C'],{allowOthers:true});
 assert.ok(r.matches.some(p=>p.scene==='s0'&&p.from===1&&p.to===6&&p.otherCount===1));
 for(const p of r.matches){assert.ok(p.otherCount*4<=p.length);assert.equal(selectRange(data,p).length,p.length);assert.ok(p.byRole.every(x=>x.count));}
 assert.ok(!r.matches.some(p=>p.scene==='s1'));
});
test('no all-role match: clearly separated partials and empty selection',()=>{
 const data=fixture([['A','B'],['C','A']]);
 const r=searchPracticeScenes(data,['A','B','C']);
 assert.equal(r.matches.length,0);assert.equal(r.partial.length,2);assert.ok(r.partial.every(p=>p.covered===2));
 assert.deepEqual(searchPracticeScenes(data,[]),{matches:[],partial:[]});
});
test('ranking prefers balanced substantial dialogue and sorting is deterministic',()=>{
 const data=fixture([['A','A','A','A','A','B','C','X','A','B','C','A','B','C']]);
 const r=searchPracticeScenes(data,['A','B','C']);
 assert.equal(r.matches[0].from,9);
 assert.equal(searchPracticeScenes(data,['A','B','C'],{sort:'length'}).matches[0].from,1);
});

test('group search opens on demand in a sheet, with inline sort controls and return path',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {groupSearchMarkup}=await import('../dist/modules/practice-scenes-ui.js');
 const source=await readFile(new URL('../dist/modules/rehearsal.js',import.meta.url),'utf8');
 assert.match(source,/data-group-search-launch aria-haspopup="dialog"/);
 assert.doesNotMatch(source,/<div data-group-search-host/);
 assert.match(source,/launch\.onclick=\(\)=>openGroupSearch\(\)/);
 assert.match(source,/openSheet\('シーン検索',groupSearchMarkup/);
 assert.match(source,/data-back-search/);
 const markup=groupSearchMarkup(['A','B'],{roles:['A'],allowOthers:false,sort:'script'});
 assert.match(markup,/data-group-role="0" aria-pressed="true"/);
 assert.match(markup,/data-group-sort="script" aria-pressed="true"/);
 assert.doesNotMatch(markup,/<select/);
});
