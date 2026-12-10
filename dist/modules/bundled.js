import {normalizeBundle} from './data.js';

export const BUNDLED_SCRIPT={id:'mousetrap-private',revision:'2026-12-11-dictionary-uk-ipa-v1',url:'./data/mousetrap.json',lines:1164};


// Extra glossaries supplement, never overwrite, the 578 original dictionary entries.
export const DICTIONARY_ADDONS=['./data/dictionary-nouns.ja.json','./data/dictionary-general.ja.json','./data/dictionary-next-words.ja.json','./data/dictionary-next-expressions.ja.json'];
export function mergeDictionaryEntries(data,packages){
 const originalEntries=data.dictionary||{};
 const originalKeys=new Set(Object.keys(originalEntries).map(key=>key.toLowerCase()));
 const dictionary={...originalEntries};
 for(const pkg of packages){
  if(pkg?.version!==1||!pkg.entries||typeof pkg.entries!=='object'||Array.isArray(pkg.entries))throw Error('追加辞書の形式が正しくありません。');
  for(const [rawKey,item] of Object.entries(pkg.entries)){
   const key=rawKey.toLowerCase();
   if(!/^[a-z][a-z ’'\-]*$/.test(key)||!item||typeof item.coreMeaning!=='string'||!item.coreMeaning.trim()||typeof item.pos!=='string')throw Error('追加辞書の項目が不正です: '+rawKey);
   if(originalKeys.has(key))continue;
   if(dictionary[key]){
    const previous=dictionary[key];
    dictionary[key]={
     ...previous,
     pos:[...new Set([...(previous.pos||'').split('・'),...(item.pos||'').split('・')])].join('・'),
     coreMeaning:previous.coreMeaning===item.coreMeaning?previous.coreMeaning:previous.coreMeaning+'／'+item.coreMeaning,
     contextMeaning:previous.contextMeaning===item.contextMeaning?previous.contextMeaning:previous.contextMeaning+'／'+item.contextMeaning,
     tags:[...new Set([...(previous.tags||[]),...(item.tags||[])])]
    };
   }else dictionary[key]={...item};
  }
 }
 return {...data,dictionary};
}

export const PRONUNCIATION_URL='./data/dictionary-pronunciation.uk.json';
export function mergePronunciations(data,pkg){
 const entries=pkg?.entries,dictionary=data.dictionary;
 if(pkg?.version!==1||pkg.locale!=='en-GB'||!entries||typeof entries!=='object'||Array.isArray(entries)||!dictionary||Object.keys(entries).length!==Object.keys(dictionary).length)throw Error('発音記号データの形式が正しくありません。');
 const updated={};
 for(const [key,value] of Object.entries(dictionary)){
  const ipa=Object.hasOwn(entries,key)?entries[key]:null;
  if(typeof ipa!=='string'||!/^\/[^/]+\/(?:・\/[^/]+\/)*$/u.test(ipa))throw Error('発音記号の不足または形式不正: '+key);
  updated[key]={...value,ipa};
 }
 return {...data,dictionary:updated};
}

// Keep stable script/line IDs: learning records and recordings use those keys.
// Old sample selections migrate to the actual script; no sample is shipped.
export async function loadStartupScript(storage,fetchJSON){
 const spec=BUNDLED_SCRIPT;
 const active=await storage.get('active-script');
 const current=active?await storage.get(`script:${active}`):null;
 const revision=await storage.get('bundled-script-revision');
 let bundled=await storage.get(`script:${spec.id}`),warning='';
 const useDefault=!current||current.sample;
 const entries=[];
 if(revision!==spec.revision||!bundled){
  try{
   const [raw,pronunciation,...additions]=await Promise.all([fetchJSON(spec.url),fetchJSON(PRONUNCIATION_URL),...DICTIONARY_ADDONS.map(url=>fetchJSON(url))]);
   const next=mergePronunciations(mergeDictionaryEntries(normalizeBundle(raw),additions),pronunciation);
   if(Object.keys(next.dictionary).length<1721)throw Error('追加辞書の必要項目が不足しています。');
   if(next.id!==spec.id||next.sample||next.lines.length!==spec.lines||next.warnings.length)throw Error('収録台本の対応を確認できません。');
   bundled=next;
   entries.push([`script:${spec.id}`,next],['bundled-script-revision',spec.revision]);
  }catch(err){
   if(useDefault&&!bundled)throw Error(`収録台本を読み込めませんでした。通信した状態で再試行してください。${err.message}`);
   warning='収録台本の更新を確認できませんでした。保存済みの台本を開きます。';
  }
 }
 if(bundled){
  const previousList=await storage.get('script-list')||[];
  const list=previousList.filter(id=>id!=='open-sample-v1');
  if(!list.includes(spec.id))list.push(spec.id);
  if(list.length!==previousList.length||list.some((id,i)=>id!==previousList[i]))entries.push(['script-list',list]);
  if(useDefault)entries.push(['active-script',spec.id]);
 }
 if(entries.length)await storage.atomicPut(entries);
 return {data:useDefault||current?.id===spec.id?bundled:current,warning};
}
