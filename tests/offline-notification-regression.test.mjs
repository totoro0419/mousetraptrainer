import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fetchNotificationJSON} from '../dist/modules/notification-data.js';
import {cachedAnnouncements,fetchAnnouncements} from '../dist/modules/notifications.js';
import {receiveDailyToday,receivedDailyItems} from '../dist/modules/daily-notifications.js';

test('offline notification reads cached assets without calling fetch, preserves history if cache is missing',async()=>{
 const originals=Object.fromEntries(['navigator','caches','fetch','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 const set=(key,value)=>Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
 const storage=new Map();
 try{
  set('navigator',{onLine:false});
  set('localStorage',{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)});
  let requests=0;
  set('fetch',()=>{requests++;throw Error('network must not be used');});
  const news={items:[{id:'cached_001',title:'News',body:'Cached'}]};
  const daily={items:[{date:'2026-12-10',title:'Today',body:'Daily',type:'trivia'}]};
  set('caches',{match:async url=>new Response(JSON.stringify(url.endsWith('daily-editorial.json')?daily:news))});
  assert.equal((await fetchAnnouncements())[0].id,'cached_001');
  assert.equal(cachedAnnouncements()[0].id,'cached_001');
  const today=new Date('2026-12-10T00:00:00Z');
  assert.equal(await receiveDailyToday(today),true);
  assert.equal(await receiveDailyToday(today),false);
  set('caches',{match:async()=>undefined});
  assert.equal((await fetchAnnouncements())[0].id,'cached_001');
  assert.equal(receivedDailyItems().length,1);
  assert.equal(requests,0);
 }finally{
  for(const [key,descriptor] of Object.entries(originals)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
 }
});

test('slow optional network response has bounded duration and aborts',async()=>{
 const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),original=globalThis.fetch;
 try{
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
  let signal;
  globalThis.fetch=(_url,options)=>{signal=options.signal;return new Promise(()=>{});};
  await assert.rejects(fetchNotificationJSON(new URL('https://example.invalid/notification.json')),/timed out/);
  assert.equal(signal.aborted,true);
 }finally{
  globalThis.fetch=original;
  if(nav)Object.defineProperty(globalThis,'navigator',nav);else delete globalThis.navigator;
 }
});

test('offline shell includes startup bookmarks and notification transport dependencies',async()=>{
 const sw=await readFile(new URL('../dist/sw.js',import.meta.url),'utf8');
 const assets=JSON.parse(/const ASSETS=(\[[^\n]+\]);/.exec(sw)[1].replaceAll("'",'"'));
 for(const path of ['./modules/bookmarks.js','./modules/notification-data.js','./modules/notifications.js','./modules/daily-notifications.js'])assert.ok(assets.includes(path),path);
});
