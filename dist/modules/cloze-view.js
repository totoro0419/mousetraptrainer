import {sceneName} from './data.js';
import {practiceRangeLabel} from './practice-scenes.js';
import {icon,esc,el,toast,isSheetOpen} from './ui.js';
import {directionCue,showDirection,showAnalysis} from './reader.js';
import {bindLinePlayback} from './audio.js';
import {normalizeClozeResume,nextOwnIndex,previousCueIndex,clozeContextOffset,clozePrompt} from './cloze.js';

// Cloze is a free-reading surface, not a single-question session.
export function mountCloze(holder,ctx,lines,range,savedIndex=null,onExit=()=>{},mode='cloze'){
 const {small,save}=ctx,role=small.role;
 const old=small.sessions?.[mode];
 const isTranslation=mode==='translation',title=isTranslation?'和訳練習':'穴埋め練習';
 const index=normalizeClozeResume(old?.range?.scene===range.scene&&
  old?.range?.from===range.from&&old?.range?.to===range.to?old:null,lines,role);
 const resuming=savedIndex!==null;
 let anchor=resuming?Math.max(0,Math.min(lines.length-1,savedIndex||index)):0;
 const revealed=new Set(),ownNodes=[],allNodes=[],audioStops=[];
 let disposed=false,scrollTimer=0,highlightTimer=0;
 holder.innerHTML=`<div class="reader-top"><div class="reader-heading">
  <button class="icon-button" data-action="exit" aria-label="練習方法を選び直す">${icon('back')}</button>
  <div><h1>${title}</h1><span class="practice-current-label">${esc(role)} · ${esc(practiceRangeLabel(range,sceneName(range.scene)))}</span></div>
 </div><span class="reader-count">自分のセリフ ${lines.filter(line=>line.speaker===role).length}件</span></div>
 <div class="page-scroll rehearsal rehearsal-free" tabindex="0" aria-label="${title}">
 <div class="script-body" style="--font:${small.font}px;--reader-leading:${small.leading}"></div></div>`;
 const scroller=holder.querySelector('.rehearsal-free'),body=holder.querySelector('.script-body');
 const resizing=new Map();
 // Animate actual layout height so following dialogue moves continuously.
 function resizeAnswer(content,mutate){
  const previous=resizing.get(content);
  const animate=typeof content.animate==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const from=animate?content.getBoundingClientRect().height:0;
  if(animate)scroller.classList.add('cloze-motion');
  previous?.cancel();resizing.delete(content);
  content.classList.remove('cloze-resizing');
  mutate();
  const to=animate?content.getBoundingClientRect().height:0;
  if(!animate||Math.abs(to-from)<1){
   if(!resizing.size)scroller.classList.remove('cloze-motion');
   return;
  }
  content.classList.add('cloze-resizing');
  const animation=content.animate([
   {height:from+'px',opacity:.82},
   {height:to+'px',opacity:1}
  ],{duration:Math.min(340,220+Math.abs(to-from)*.18),easing:'cubic-bezier(.22,1,.36,1)'});
  resizing.set(content,animation);
  const settle=()=>{
   if(resizing.get(content)!==animation)return;
   resizing.delete(content);content.classList.remove('cloze-resizing');
   if(!resizing.size)scroller.classList.remove('cloze-motion');
  };
  animation.finished.then(settle,settle);
 }
 function persist(){
  if(disposed)return;
  small.sessions||={};
  small.sessions[mode]={version:2,role,range,index:anchor,lineId:lines[anchor]?.id,anchorId:lines[anchor]?.id};
  save();
 }
 let scene='';
 for(let i=0;i<lines.length;i++){
  const line=lines[i],mine=line.speaker===role;
  const prompt=mine?clozePrompt(mode,ctx.data.translations?.[line.id]):null;
  if(line.scene!==scene){scene=line.scene;body.append(el(`<div class="scene-divider"><h2>${esc(sceneName(scene))}</h2></div>`));}
  const node=el(`<article class="speech ${mine?'mine':''}" data-id="${esc(line.id)}" data-index="${i}">
  <div class="speech-head"${mine?` role="button" tabindex="0" aria-expanded="false" aria-label="セリフ ${line.ordinal} の英文を表示"`:'' }><span class="speaker">${esc(line.speaker)}</span><span class="line-number">${String(line.ordinal).padStart(3,'0')}</span></div>
  ${directionCue(line)}
  <div class="line-content">${mine?`<button type="button" class="reveal-mask cloze-toggle"${prompt.translated?' data-translation-hint lang="ja"':''} aria-expanded="false" aria-label="${esc(prompt.translated?`${prompt.text}、セリフ ${line.ordinal} の英文を表示`:`セリフ ${line.ordinal} を表示`)}">${esc(prompt.text)}</button>`:`<button type="button" lang="en" class="speech-text cloze-analysis" aria-haspopup="dialog" aria-label="${esc(line.text)}、セリフの解説を開く">${esc(line.text)}</button>`}</div>
  </article>`);
  body.append(node);allNodes.push(node);
  node.querySelector('[data-action=direction]')?.addEventListener('click',event=>{event.stopPropagation();showDirection(line);});
  node.querySelector('.cloze-analysis')?.addEventListener('click',()=>showAnalysis(line,ctx));
  if(mine){
   ownNodes.push({index:i,node});
   const toggle=node.querySelector('.cloze-toggle'),content=node.querySelector('.line-content'),flip=node.querySelector('.speech-head');
   const audio=el('<button type="button" class="icon-button line-audio-button cloze-line-audio" aria-label="セリフの音声を再生" hidden>'+icon('audio')+'</button>');
   const actions=el('<div class="button-row cloze-progress-actions" hidden><button type="button" class="secondary cloze-mastered">覚えた</button><span class="cloze-flip-space" aria-hidden="true"></span></div>');
   actions.prepend(audio);toggle.after(actions);
   const masterButton=actions.querySelector('.cloze-mastered');
   masterButton.addEventListener('click',()=>{
    const current=ctx.progress[line.id]||{};
    ctx.setProgress(line.id,{...current,level:2,updatedAt:Date.now()});
   });
   let stopAudio=()=>{};
   audioStops.push(()=>stopAudio());
   function setRevealed(show){
    if(disposed)return;
    resizeAnswer(content,()=>{
     if(show)revealed.add(line.id);else revealed.delete(line.id);
     toggle.textContent=show?line.text:prompt.text;
     if(isTranslation){if(show)toggle.lang='en';else if(prompt.translated)toggle.lang='ja';else toggle.removeAttribute('lang');}
     toggle.classList.toggle('is-revealed',show);
     stopAudio();stopAudio=()=>{};
     audio.hidden=!show;
     actions.hidden=!show;
     if(show)stopAudio=bindLinePlayback(audio,{dataset:ctx.data.id,id:line.id,rate:()=>small.rate});
     toggle.setAttribute('aria-expanded',String(show));
     flip.setAttribute('aria-expanded',String(show));
     flip.setAttribute('aria-label',`セリフ ${line.ordinal} ${show?(prompt.translated?'を和訳に戻す':'を隠す'):'の英文を表示'}`);
     toggle.setAttribute('aria-label',show?`${line.text}、セリフ ${line.ordinal} の解説を開く`:prompt.translated?`${prompt.text}、セリフ ${line.ordinal} の英文を表示`:`セリフ ${line.ordinal} を表示`);
     if(show)toggle.setAttribute('aria-haspopup','dialog');else toggle.removeAttribute('aria-haspopup');
    });
    anchor=i;persist();
   }
   toggle.addEventListener('click',()=>{
    if(disposed)return;
    if(revealed.has(line.id))showAnalysis(line,ctx);else setRevealed(true);
   });
   // Text and action buttons keep their own behavior; the rest of the speech flips it.
   const flipCard=()=>setRevealed(!revealed.has(line.id));
   actions.querySelector('.cloze-flip-space').addEventListener('click',event=>{
    event.stopPropagation();flipCard();
   });
   node.addEventListener('click',event=>{
    if(event.target.closest('button,a,input,select,textarea,summary,[contenteditable]'))return;
    flipCard();
   });
   flip.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.code==='Space'){event.preventDefault();if(!event.repeat)flipCard();}
   });
  }
 }
 const isOwn=i=>lines[i]?.speaker===role;
 function jumpTo(i,highlight=true){
  if(i<0||i>=lines.length||!isOwn(i)){toast('この方向に自分のセリフはありません');return;}
  anchor=i;persist();
  const node=allNodes[i],cueIndex=previousCueIndex(lines,role,i),cue=allNodes[cueIndex];
  const align=()=>{
   if(disposed||!node.isConnected)return;
   const viewport=scroller.getBoundingClientRect();
   const target=node.getBoundingClientRect();
   const prior=cue?.getBoundingClientRect();
   const cueDistance=prior?Math.max(0,target.top-prior.top):0;
   const offset=clozeContextOffset(viewport.height,target.height,cueDistance);
   scroller.scrollTop+=target.top-viewport.top-offset;
  };
  align();requestAnimationFrame(()=>requestAnimationFrame(align));
  if(highlight){
   clearTimeout(highlightTimer);node.classList.add('highlight');
   highlightTimer=setTimeout(()=>node.classList.remove('highlight'),1200);
  }
 }
 function jumpMine(direction){
  // A previous jump is used as the reference; free scrolling refreshes the anchor.
  const next=nextOwnIndex(lines,role,anchor,direction);
  if(next<0){toast(direction>0?'次の自分のセリフはありません':'前の自分のセリフはありません');return;}
  jumpTo(next);
 }
 function rememberScroll(){
  if(disposed)return;
  const box=scroller.getBoundingClientRect(),point=box.top+box.height*.35;
  let best=anchor,distance=Infinity;
  for(const {index,node} of ownNodes){
   const r=node.getBoundingClientRect();
   const d=r.top<=point&&r.bottom>=point?0:Math.min(Math.abs(r.top-point),Math.abs(r.bottom-point));
   if(d<distance){best=index;distance=d;}
  }
  if(best!==anchor){anchor=best;persist();}
 }
 const onScroll=()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(rememberScroll,170);};
 scroller.addEventListener('scroll',onScroll,{passive:true});
 holder.querySelector('[data-action="exit"]').addEventListener('click',()=>{persist();onExit();});
 ctx.stickTarget?.('cloze',scroller,jumpMine,()=>clearTimeout(scrollTimer));
 // Resume from the last visible dialogue without changing any reveal state.
 if(resuming&&anchor>0&&isOwn(anchor)&&old?.role===role&&old?.range?.scene===range.scene){
  requestAnimationFrame(()=>{if(!disposed)jumpTo(anchor,false);});
 }else{
  scroller.scrollTop=0;
 }
 const keyboard=e=>{
  if(!holder.isConnected||isSheetOpen()||e.target.closest('input,select,textarea,button,a,[contenteditable]'))return;
  if(e.altKey&&e.key==='ArrowDown'){e.preventDefault();jumpMine(1);}
  if(e.altKey&&e.key==='ArrowUp'){e.preventDefault();jumpMine(-1);}
 };
 window.addEventListener('keydown',keyboard);
 persist();
 return ()=>{
  persist();disposed=true;clearTimeout(scrollTimer);clearTimeout(highlightTimer);
  window.removeEventListener('keydown',keyboard);
  for(const [content,animation] of resizing){animation.cancel();content.classList.remove('cloze-resizing');}
  resizing.clear();scroller.classList.remove('cloze-motion');
  for(const stop of audioStops)stop();
  ctx.stickTarget?.('cloze',null);
 };
}
