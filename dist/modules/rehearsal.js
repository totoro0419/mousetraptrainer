import {sceneName,labels} from './data.js';
import {icon,esc,el,button,toast,openSheet,closeSheet,isSheetOpen,enhanceSelects} from './ui.js';
import {createSession,transition,selectRange} from './session.js';
import {directionCue,showDirection,speechNode,updateSpeech} from './reader.js';
import {getClip,AudioPlayer,bindLinePlayback} from './audio.js';
import {mountCloze} from './cloze-view.js';
import {getPracticeParts,practiceRangeLabel,searchPracticeScenes} from './practice-scenes.js';
import {practicePickerMarkup,groupSearchMarkup,groupResultMarkup,GROUP_COLORS} from './practice-scenes-ui.js';
function modeOptionsMarkup(attribute='data-mode'){return `<div class="mode-options"><button class="mode-option" ${attribute}="translation">${icon('type')}<span><strong>和訳練習</strong><small>日本語訳をヒントにセリフを思い出す練習をします。</small></span>${icon('chevron')}</button><button class="mode-option" ${attribute}="cloze">${icon('book')}<span><strong>穴埋め練習</strong><small>セリフを隠して、思い出す練習をします。</small></span>${icon('chevron')}</button><button class="mode-option" ${attribute}="audio">${icon('audio')}<span><strong>音声練習</strong><small>相手役の音声に合わせて練習します。</small></span>${icon('chevron')}</button></div>`;}
export function mountRehearsal(main,ctx){const {data,small,progress,save}=ctx;let cleanup=()=>{},disposed=false;const player=new AudioPlayer();
 const holder=el('<div style="display:contents"></div>');main.append(holder);let active=null;
 function chooser(){cleanup();player.stop();const practiceParts=getPracticeParts(data,small.role,progress);const practiceHTML=practicePickerMarkup(practiceParts,small.range);holder.innerHTML=`<div class="page-scroll"><div class="page" style="max-width:860px"><div class="page-intro"><h1>セリフの練習</h1><p class="subtle">シーンを選ぶと練習方法を選択できます。範囲を手動で指定することもできます。</p></div><div class="role-box"><div style="min-width:0;flex:1"><label for="rehearsal-role">担当する役</label><select id="rehearsal-role" class="role-select">${ctx.roles().map(r=>`<option ${r===small.role?'selected':''}>${esc(r)}</option>`).join('')}</select></div></div><button type="button" class="group-search-launch secondary" data-group-search-launch aria-haspopup="dialog">${icon('search')}<span><strong>シーン検索</strong><small>集まったメンバーで練習できる区間を探す</small></span>${icon('chevron')}</button>${practiceHTML}<div class="section-heading" style="margin-top:26px"><h2>セリフ番号で範囲を調整</h2></div><div class="range-form"><label class="full">幕・場面<select id="range-scene"><option value="all">すべての場面</option>${data.scenes.map(s=>`<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('')}</select></label><label>開始位置<input type="number" id="range-from" min="1" value="${small.range.from||1}" inputmode="numeric"></label><label>終了位置<input type="number" id="range-to" min="1" value="${small.range.to||data.lines.length}" inputmode="numeric"></label></div><p id="range-note" class="subtle"></p><div id="range-error"></div>${modeOptionsMarkup()}${Object.entries(small.sessions||{}).filter(([,s])=>s.role===small.role).map(([mode,s])=>`<div class="setting-row"><div><strong>${mode==='translation'?'和訳練習':mode==='cloze'?'穴埋め練習':'音声練習'}の続き</strong><p>${esc(practiceRangeLabel(s.range,sceneName(s.range.scene)))} · ${s.index+1}番目</p></div><button class="secondary" data-resume="${mode}">再開 ${icon('arrow')}</button></div>`).join('')}<p class="keyboard-note">Space / Enterで正解表示・次へ、←で前に戻れます。</p></div></div>`;
 const scene=holder.querySelector('#range-scene'),from=holder.querySelector('#range-from'),to=holder.querySelector('#range-to');scene.value=small.range.scene||'all';
 function count(){return scene.value==='all'?data.lines.length:data.lines.filter(l=>l.scene===scene.value).length;}
 function update(reset=false){
  const n=count();from.max=to.max=n;
  if(reset){from.value=1;to.value=n;}
  const selected=data.lines.filter(l=>scene.value==='all'||l.scene===scene.value).slice(Math.max(0,+from.value-1),+to.value);
  holder.querySelector('#range-note').textContent=`${selected.length} / ${n}件 · 自分のセリフ${selected.filter(l=>l.speaker===small.role).length}件`;
  const part=practiceParts.find(p=>p.group===scene.value&&p.from===+from.value&&p.to===+to.value);
  small.range={scene:scene.value,from:+from.value,to:+to.value,...(part?{practiceId:part.id}:{})};
  holder.querySelectorAll('[data-practice-id]').forEach(b=>{
   const chosen=b.dataset.practiceId===part?.id;
   b.classList.toggle('is-selected',chosen);b.setAttribute('aria-pressed',String(chosen));
  });
  save();
 }
 if(!small.range.to)to.value=count();scene.onchange=()=>update(true);from.oninput=()=>update();to.oninput=()=>update();holder.querySelectorAll('[data-practice-id]').forEach(b=>b.onclick=()=>{const part=practiceParts.find(p=>p.id===b.dataset.practiceId);if(!part)return;scene.value=part.group;from.value=part.from;to.value=part.to;update();choosePracticeMode(part);});update();holder.querySelector('#rehearsal-role').onchange=e=>ctx.changeRole(e.target.value);
  function beginPractice(mode,range,errorTarget,fromSheet=false){
   try{
    const lines=selectRange(data,range);
    if(fromSheet)closeSheet({immediate:true});
    start(mode,range,lines,null);
   }catch(err){errorTarget.innerHTML=`<p class="notice error" role="alert" style="margin-top:14px">${esc(err.message)}</p>`;}
  }
  function choosePracticeMode(part){
   const range={...small.range};
   openSheet('練習方法を選ぶ',`<div class="practice-mode-summary"><strong>${esc(part.id)} · ${esc(part.title)}</strong><p class="subtle">${esc(small.role)} · 全${part.to-part.from+1}件 · 自分のセリフ${part.ownCount}件</p></div>${modeOptionsMarkup('data-practice-mode')}<div class="practice-mode-error"></div>`,{setup:sheet=>{
    sheet.querySelectorAll('[data-practice-mode]').forEach(b=>b.onclick=()=>beginPractice(b.dataset.practiceMode,range,sheet.querySelector('.practice-mode-error'),true));
   }});
  }
  holder.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>beginPractice(b.dataset.mode,{...small.range},holder.querySelector('#range-error')));
 holder.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>{const s=small.sessions[b.dataset.resume];try{const lines=selectRange(data,s.range);start(b.dataset.resume,s.range,lines,Math.max(0,lines.findIndex(l=>l.id===s.lineId)));}catch(err){toast('前回の範囲を復元できません。範囲を選び直してください。');}});

  // Search selection is independent from the user's individual role and range.
  const groupRoles=ctx.roles(),stored=small.groupSearch||{};
  const groupState={roles:Array.isArray(stored.roles)?[...new Set(stored.roles)].filter(r=>groupRoles.includes(r)):[],allowOthers:stored.allowOthers===true,sort:['score','script','length'].includes(stored.sort)?stored.sort:'score'};
  let groupHost,groupOutput,groupResults=[],groupLimit=20,groupScroll=0;
  const launch=holder.querySelector('[data-group-search-launch]');
  launch.onclick=()=>openGroupSearch();
  function openGroupSearch(restore=false){
   if(!restore){groupScroll=0;groupLimit=20;}
   openSheet('シーン検索',groupSearchMarkup(groupRoles,groupState),{wide:true,setup:sheet=>{
    groupHost=sheet.querySelector('.group-search');groupOutput=groupHost.querySelector('[data-group-results]');
    groupHost.addEventListener('click',handleGroupClick);
    drawGroup(!restore);sheet.querySelector('.sheet-body').scrollTop=groupScroll;
   }});
  }
  function drawGroup(reset=true){
   if(reset)groupLimit=20;
   const found=searchPracticeScenes(data,groupState.roles,groupState);
   groupResults=found.matches.length?found.matches:found.partial;
   const partial=!found.matches.length&&found.partial.length>0;
   groupHost.querySelectorAll('[data-group-role]').forEach(b=>b.setAttribute('aria-pressed',String(groupState.roles.includes(groupRoles[Number(b.dataset.groupRole)]))));
   groupHost.querySelectorAll('[data-group-mode]').forEach(b=>b.setAttribute('aria-pressed',String(groupState.allowOthers===(b.dataset.groupMode==='flex'))));
   groupHost.querySelectorAll('[data-group-sort]').forEach(b=>b.setAttribute('aria-pressed',String(groupState.sort===b.dataset.groupSort)));
   groupHost.querySelector('.group-search-count').textContent=!groupState.roles.length?'参加する役を選択してください':groupState.roles.length+'人を選択 · '+found.matches.length+'件'+(partial?'（全員が出る区間なし）':'')+(groupState.allowOthers?' · 不在の役は全体の25%以下':'');
   groupOutput.innerHTML=partial?'<p class="subtle">一部のメンバーで練習できる候補</p>':'';
   if(!groupResults.length&&groupState.roles.length)groupOutput.innerHTML='<p class="subtle">該当する区間がありません。役や条件を変更してください。</p>';
   groupOutput.insertAdjacentHTML('beforeend',groupResults.slice(0,groupLimit).map(p=>groupResultMarkup(p,groupRoles,partial)).join('')+(groupResults.length>groupLimit?'<button type="button" class="secondary group-more" data-group-more>さらに表示</button>':''));
  }
  function saveGroup(){small.groupSearch={...groupState,roles:[...groupState.roles]};save();drawGroup();}
  function handleGroupClick(e){
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-group-role')){const r=groupRoles[Number(b.dataset.groupRole)];groupState.roles=groupState.roles.includes(r)?groupState.roles.filter(x=>x!==r):[...groupState.roles,r];saveGroup();}
   else if(b.hasAttribute('data-group-mode')){groupState.allowOthers=b.dataset.groupMode==='flex';saveGroup();}
   else if(b.hasAttribute('data-group-sort')){groupState.sort=b.dataset.groupSort;saveGroup();}
   else if(b.hasAttribute('data-group-more')){groupLimit+=20;drawGroup(false);}
   else if(b.hasAttribute('data-group-result')){const p=groupResults.find(x=>x.id===b.dataset.groupResult);if(p){groupScroll=groupHost.closest('.sheet-body').scrollTop;openGroup(p);}}
  }
  function openGroup(p){
   const range={scene:p.scene,from:p.from,to:p.to};
   openSheet('練習区間',`<button type="button" class="secondary group-back-search" data-back-search>${icon('back')} 検索結果に戻る</button><div class="practice-mode-summary"><strong>${esc(p.title)}</strong><p class="subtle">${esc(p.sceneTitle)} · ${p.from}–${p.to}番 · 全${p.length}件</p><p>${p.byRole.map(r=>esc(r.role)+' '+r.count+'件').join(' / ')}</p>${p.otherCount?`<p class="subtle">不在の役：${p.others.map(r=>esc(r.role)+' '+r.count+'件').join('、')}</p>`:''}</div><button type="button" class="primary group-open-script" data-group-open>台本を開く</button><h3 class="group-individual-heading">個人練習（${esc(small.role)}）</h3>${modeOptionsMarkup('data-group-individual')}<div class="practice-mode-error"></div>`,{setup:sheet=>{
    sheet.querySelector('[data-back-search]').onclick=()=>openGroupSearch(true);
    sheet.querySelector('[data-group-open]').onclick=()=>{closeSheet({immediate:true});showGroupScript(p,range);};
    sheet.querySelectorAll('[data-group-individual]').forEach(b=>b.onclick=()=>{scene.value=range.scene;from.value=range.from;to.value=range.to;update();beginPractice(b.dataset.groupIndividual,range,sheet.querySelector('.practice-mode-error'),true);});
   }});
  }
  function showGroupScript(p,range){
   cleanup();player.stop();
   const lines=selectRange(data,range),chosen=new Set(groupState.roles);
   holder.innerHTML=`<div class="reader-top"><div class="reader-heading"><button class="icon-button" data-group-back aria-label="シーン検索に戻る">${icon('back')}</button><div><h1>集団練習</h1><span class="practice-current-label">${esc(p.title)} · ${p.length}件</span></div></div></div><div class="page-scroll reader-scroll group-script-scroll" tabindex="0"><div class="script-body"></div></div>`;
   const body=holder.querySelector('.script-body');body.style.setProperty('--font',small.font+'px');body.style.setProperty('--reader-leading',small.leading);
   for(const line of lines){const node=speechNode(line,ctx,{words:false});node.classList.remove('mine');node.classList.add('group-speech');node.classList.toggle('group-absent',!chosen.has(line.speaker));node.style.setProperty('--role-color',chosen.has(line.speaker)?GROUP_COLORS[groupRoles.indexOf(line.speaker)%GROUP_COLORS.length]:'var(--muted)');body.append(node);}
   const onProgress=()=>{for(const node of body.querySelectorAll('[data-id]'))updateSpeech(node,progress[node.dataset.id]);};
   window.addEventListener('progresschange',onProgress);cleanup=()=>window.removeEventListener('progresschange',onProgress);
   holder.querySelector('[data-group-back]').onclick=()=>{chooser();holder.querySelector('[data-group-search-launch]')?.click();};
   holder.querySelector('.group-script-scroll').scrollTop=0;
  }
 enhanceSelects(holder);
 }
 function start(mode,range,lines,index){cleanup();player.stop();if(mode==='cloze'||mode==='translation'){cleanup=mountCloze(holder,ctx,lines,range,index,chooser,mode);return;}let state=createSession(lines,small.role,mode,index??0),epoch=0,playingError='',revealed=new Set(),lineNodes=[],scroller,body,controls,stage,answerAudioId=null,answerAudioCleanup=()=>{};
 active={mode,range};const persist=()=>{small.sessions||={};if(state.phase==='complete')delete small.sessions[mode];else small.sessions[mode]={role:small.role,range,index:state.index,lineId:lines[state.index].id};save();};
 holder.innerHTML=`<div class="reader-top"><div class="reader-heading"><button class="icon-button" data-action="exit" aria-label="練習方法を選び直す">${icon('back')}</button><div><h1>${mode==='translation'?'和訳練習':mode==='cloze'?'穴埋め練習':'音声練習'}</h1><span class="practice-current-label">${esc(small.role)} · ${esc(practiceRangeLabel(range,sceneName(range.scene)))}</span></div></div><div class="session-heading-actions"><button type="button" class="icon-button line-audio-button" data-action="answer-audio" aria-label="セリフの音声を再生" hidden>${icon('audio')}</button><span class="reader-count" id="session-counter"></span></div></div><div class="session-progress" role="progressbar" aria-label="練習の進捗" aria-valuemin="0" aria-valuemax="${lines.length}" aria-valuenow="0"><span></span></div>`;
 if(mode==='cloze'){scroller=el('<div class="page-scroll rehearsal" tabindex="0" aria-label="穴埋め練習"></div>');body=el('<div class="script-body"></div>');body.style.setProperty('--font',small.font+'px');body.style.setProperty('--reader-leading',small.leading);scroller.append(body);holder.append(scroller);
  let scene='';for(const line of lines){if(scene!==line.scene){scene=line.scene;body.append(el(`<div class="scene-divider"><h2>${esc(sceneName(scene))}</h2></div>`));}const own=line.speaker===small.role,n=el(`<article class="speech ${own?'mine':''}" data-id="${esc(line.id)}"><div class="speech-head"><span class="speaker">${esc(line.speaker)}</span><span class="line-number">${line.ordinal.toString().padStart(3,'0')}</span></div>${directionCue(line)}<div class="line-content"></div></article>`);body.append(n);lineNodes.push(n);n.querySelector('[data-action=direction]')?.addEventListener('click',e=>{e.stopPropagation();showDirection(line);});if(!own)n.querySelector('.line-content').innerHTML=`<p lang="en" class="speech-text">${esc(line.text)}</p>`;}
 }else{stage=el('<div class="audio-stage"></div>');holder.append(stage);}
 controls=el('<div class="session-controls"></div>');holder.append(controls);holder.querySelector('[data-action=exit]').onclick=()=>{epoch++;persist();chooser();};
 const setPhase=event=>{state=transition(state,event,lines);persist();};
 function act(){if(state.phase==='complete')return;if(state.phase==='hidden'){revealed.add(lines[state.index].id);setPhase('reveal');paint();}else{epoch++;player.stop();setPhase('next');paint();if(mode==='audio')loadAudio();}}
 function previous(){if(state.index<=0)return;epoch++;player.stop();setPhase('previous');revealed.delete(lines[state.index].id);paint();if(mode==='audio')loadAudio();}
 function rate(level,review){const line=lines[state.index];ctx.setProgress(line.id,{...progress[line.id],...(level!==null?{level}:{}),...(review!==undefined?{review}:{}),updatedAt:Date.now()});paint();}
 function paint(){const complete=state.phase==='complete';holder.querySelector('#session-counter').textContent=`${Math.min(state.index+1,lines.length)} / ${lines.length}`;const bar=holder.querySelector('.session-progress');bar.setAttribute('aria-valuenow',complete?lines.length:state.index);bar.firstElementChild.style.width=`${(complete?1:state.index/lines.length)*100}%`;
  if(complete){answerAudioCleanup();answerAudioCleanup=()=>{};answerAudioId=null;holder.querySelector('[data-action=answer-audio]').hidden=true;player.stop();const content=el(`<div class="page-scroll"><div class="complete">${icon('check')}<h2>練習が終わりました</h2><p>全${lines.length}件 · 自分のセリフ${lines.filter(l=>l.speaker===small.role).length}件</p><div class="button-row">${button('もう一度','again','primary','refresh')}${button('練習範囲を変更','choose','secondary')}</div></div></div>`);if(scroller)scroller.replaceWith(content);if(stage)stage.replaceWith(content);controls.replaceChildren();content.querySelector('[data-action=again]').onclick=()=>start(mode,range,lines,0);content.querySelector('[data-action=choose]').onclick=chooser;return;}
  const line=lines[state.index],own=line.speaker===small.role,show=state.phase==='revealed';
  const answerButton=holder.querySelector('[data-action=answer-audio]');
  const nextAudioId=own&&show?line.id:null;
  answerButton.hidden=!nextAudioId;
  if(nextAudioId!==answerAudioId){
   answerAudioCleanup();answerAudioCleanup=()=>{};answerAudioId=nextAudioId;
   if(nextAudioId)answerAudioCleanup=bindLinePlayback(answerButton,{dataset:data.id,id:nextAudioId,rate:()=>small.rate});
  }
  if(mode==='cloze'){
   lineNodes.forEach((n,i)=>{const status=i===state.index?'current':i<state.index?'previous':'future';if(n.dataset.status!==status){n.dataset.status=status;n.className=`speech ${lines[i].speaker===small.role?'mine':''} ${status}`;n.style.contentVisibility=i===state.index?'visible':'';}if(lines[i].speaker===small.role){const desired=revealed.has(lines[i].id)?'revealed':i===state.index?'active':'hidden';if(n.dataset.content===desired)return;n.dataset.content=desired;const text=n.querySelector('.line-content');if(revealed.has(lines[i].id)){text.innerHTML=`<p lang="en" class="speech-text">${esc(lines[i].text)}</p>`;}else{text.innerHTML=`<button class="reveal-mask" ${i===state.index?'':'disabled'}>${i===state.index?'タップして正解を表示':'自分のセリフ'}</button>`;if(i===state.index)text.querySelector('button').onclick=act;}}});
   const n=lineNodes[state.index];n.onclick=e=>{if(!e.target.closest('button')&&state.index===lineNodes.indexOf(n))act();};const align=()=>{if(!n.isConnected)return;const r=n.getBoundingClientRect(),v=scroller.getBoundingClientRect();scroller.scrollTop+=r.top-v.top-Math.max(18,(scroller.clientHeight-r.height)/2);};align();requestAnimationFrame(align);
  }else{
   const phaseText={hidden:'あなたの番',revealed:'答え',ready:'準備中',playing:'相手のセリフを再生中',paused:'一時停止',cue:'再生が終了しました',missing:'音声なし・手動で進む',error:'再生できません'}[state.phase];
   stage.innerHTML=`<div class="audio-inner"><div class="eyebrow">${esc(sceneName(line.scene))} · セリフ ${line.ordinal}</div><div class="eyebrow" role="status">${phaseText}</div><h2 class="audio-speaker">${esc(line.speaker)}</h2>${directionCue(line)}${own?show?`<p class="audio-answer" lang="en">${esc(line.text)}</p>`:'<p class="audio-cue">自分のセリフを声に出してください。<br>答えを表示して確認できます。</p>':`<p class="audio-cue">${state.phase==='missing'?'このセリフの音声はありません。<br>内容を確認して次へ進めます。':state.phase==='error'?esc(playingError):'相手のセリフを聴きましょう。'}</p><details class="audio-note"><summary>相手のセリフを確認</summary><p class="audio-answer" lang="en">${esc(line.text)}</p></details>`}${!own&&['playing','paused','cue','error'].includes(state.phase)?`<div class="button-row">${button(state.phase==='playing'?'一時停止':state.phase==='paused'?'再生を続ける':'もう一度再生','transport','secondary',state.phase==='playing'?'pause':'play')}</div>`:''}${own?`<p class="audio-note">${show?'次へ進みましょう':'「正解を表示」で答えを確認できます'}</p>`:''}</div>`;
   stage.onclick=e=>{if(!e.target.closest('button,summary,details')&&own)act();};stage.querySelector('[data-action=direction]')?.addEventListener('click',e=>{e.stopPropagation();showDirection(line);});stage.querySelector('[data-action=transport]')?.addEventListener('click',async()=>{if(state.phase==='playing'){player.pause();setPhase('pause');paint();}else if(state.phase==='paused'){try{await player.resume();setPhase('playing');paint();}catch{playingError='再生を続けられません。もう一度再生してください。';state={...state,phase:'error'};paint();}}else loadAudio();});
  }
  controls.innerHTML=`<button class="secondary" data-action="previous" ${state.index===0?'disabled':''}>${icon('back')}<span>前へ</span></button><div class="subtle">${own?(show?'答えを確認して次へ':'自分のセリフを思い出す'):'相手のセリフ'}</div><div class="button-row">${own&&show?`<button class="icon-button" data-action="mark-review" aria-label="要復習にする" aria-pressed="${!!progress[line.id]?.review}">${icon('bookmark')}</button><button class="secondary" data-action="mastered">覚えた</button>`:''}<button class="primary" data-action="advance">${own&&!show?'正解を表示':state.phase==='playing'?'停止して次へ':'次へ'}${icon('arrow')}</button></div>`;
  controls.querySelector('[data-action=previous]').onclick=previous;controls.querySelector('[data-action=advance]').onclick=act;controls.querySelector('[data-action=mark-review]')?.addEventListener('click',()=>rate(null,!progress[line.id]?.review));controls.querySelector('[data-action=mastered]')?.addEventListener('click',()=>rate(2));
 }
 async function loadAudio(){if(mode!=='audio'||state.phase==='complete'||lines[state.index]?.speaker===small.role)return;const token=++epoch;player.stop();state={...state,phase:'ready'};playingError='';paint();try{const clip=await getClip(data.id,lines[state.index].id);if(disposed||token!==epoch)return;if(!clip){setPhase('missing');paint();return;}setPhase('playing');paint();await player.play(clip,{rate:small.rate,onended:()=>{if(disposed||token!==epoch)return;setPhase('ended');if(document.hidden){paint();return;}setPhase('next');paint();loadAudio();},onerror:err=>{if(disposed||token!==epoch)return;playingError=err.message;setPhase('error');paint();}});}catch(err){if(disposed||token!==epoch)return;playingError=err.name==='NotAllowedError'?'再生にはタップが必要です。「もう一度再生」を押してください。':err.name==='NotSupportedError'?'この音声を再生できません。形式とファイルの破損を確認し、追加し直してください。':`音声を再生できません。${err.message}`;state={...state,phase:'error'};paint();}}
 const key=e=>{if(isSheetOpen()||e.target.closest('button,input,select,textarea,summary,a'))return;if(e.code==='Space'||e.key==='Enter'){e.preventDefault();act();}else if(e.key==='ArrowLeft'){e.preventDefault();previous();}};
 const hide=()=>{if(document.hidden&&state.phase==='playing'){player.pause();setPhase('pause');paint();}};
 if(mode==='audio')ctx.stickTarget?.('audio',stage,direction=>{if(direction<0){previous();return;}if(state.phase==='complete')return;epoch++;player.stop();const next=state.index+1;state=next>=lines.length?{...state,index:lines.length,phase:'complete'}:createSession(lines,small.role,'audio',next);persist();paint();if(state.phase!=='complete')loadAudio();});
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);cleanup=()=>{ctx.stickTarget?.('audio',null);epoch++;persist();answerAudioCleanup();answerAudioCleanup=()=>{};player.stop();window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);};persist();paint();if(mode==='audio')loadAudio();
 }
 chooser();return ()=>{disposed=true;cleanup();player.stop();};
}
