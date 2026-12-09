import test from 'node:test';
import assert from 'node:assert/strict';
import {clozePrompt} from '../dist/modules/cloze.js';
import {readFile} from 'node:fs/promises';
test('translation prompt uses existing text without rewriting',()=>{
 const translation='  そういうことだったのね。\nなるほど。  ';
 assert.deepEqual(clozePrompt('translation',{translation}),{text:translation,translated:true});
 assert.deepEqual(clozePrompt('translation',translation),{text:translation,translated:true});
});
test('cloze behavior and missing translations retain the original mask',()=>{
 const mask={text:'タップしてセリフを表示',translated:false};
 assert.deepEqual(clozePrompt('cloze',{translation:'そうです。'}),mask);
 for(const entry of [undefined,null,{},'',{translation:'  '},{translation:42}])assert.deepEqual(clozePrompt('translation',entry),mask);
});
test('translation mode is selectable and has its own resume key',async()=>{
 const chooser=await readFile(new URL('../dist/modules/rehearsal.js',import.meta.url),'utf8');
 const view=await readFile(new URL('../dist/modules/cloze-view.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
 assert.ok(chooser.includes('="translation"'));
 assert.ok(chooser.includes('mountCloze(holder,ctx,lines,range,index,chooser,mode)'));
 assert.ok(view.includes('small.sessions[mode]='));
 assert.ok(view.includes('small.sessions?.[mode]'));
 assert.ok(app.includes("['cloze','translation','audio'].includes(mode)"));
});
