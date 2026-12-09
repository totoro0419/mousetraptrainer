import test from 'node:test';
import assert from 'node:assert/strict';
import {dictionaryTokens} from '../dist/modules/reader.js';
import {readFile} from 'node:fs/promises';
test('analysis and reading share dictionary and longest phrase matching',()=>{
 const line={id:'a',text:'Look up the answer.'};
 const data={vocabulary:{a:[]},dictionary:{'look up':{coreMeaning:'調べる'},answer:{coreMeaning:'答え'}}};
 const tokens=dictionaryTokens(line,data);
 assert.equal(tokens.map(t=>t.text).join(''),line.text);
 assert.deepEqual(tokens.filter(t=>t.hasMeaning).map(t=>t.text),['Look up','answer']);
});
test('line-specific vocabulary is available even without a dictionary entry',()=>{
 const line={id:'a',text:'An example.'};
 const data={vocabulary:{a:[{surface:'example',lemma:'example',meaning:'例'}]},dictionary:{}};
 assert.equal(dictionaryTokens(line,data).find(t=>t.text==='example').hasMeaning,true);
});
test('analysis dictionary links preserve return state and use shared user-dismiss path',async()=>{
 const reader=await readFile(new URL('../dist/modules/reader.js',import.meta.url),'utf8');
 const ui=await readFile(new URL('../dist/modules/ui.js',import.meta.url),'utf8');
 assert.ok(reader.includes('renderDictionaryWords(quote,line,ctx,openWord)'));
 assert.ok(reader.includes('returnToAnalysis:()=>showAnalysis(line,ctx,{returnTo,restore:state})'));
 assert.ok(reader.includes('body.scrollTop=restore.scrollTop'));
 assert.ok(ui.includes('const dismiss=()=>onDismiss?onDismiss():closeSheet()'));
});
