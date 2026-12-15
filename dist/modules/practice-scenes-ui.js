import {esc} from './ui.js';
import {PRACTICE_GROUPS} from './practice-scenes.js';

const rangeMatches=(p,range)=>range?.scene===p.group&&Number(range.from)===p.from&&Number(range.to)===p.to;

export function practicePickerMarkup(parts,range){
 if(!parts.length)return '';
 const selected=parts.find(p=>rangeMatches(p,range));
 return `<section class="practice-picker" aria-label="練習パート">
  <div class="practice-picker-heading"><h2>シーンから選ぶ</h2><p>担当する役の出番があるパートを強調しています。ページは配布台本の印刷番号（目安）です。</p></div>
  ${PRACTICE_GROUPS.map((group,i)=>{
   const rows=parts.filter(p=>p.group===group.id),own=rows.reduce((n,p)=>n+p.ownCount,0);
   const opened=selected?selected.group===group.id:i===0;
   return `<details class="practice-group" ${opened?'open':''}>
    <summary><span>${esc(group.title)}<small>${rows.length}パート · 自分のセリフ ${own}件</small></span><span class="practice-disclosure" aria-hidden="true">⌄</span></summary>
    <div class="practice-list">${rows.map(p=>{
     const mine=p.ownCount>0,chosen=selected?.id===p.id;
     const pages=`p.${p.pageStart}–${p.pageEnd}`;
     return `<button type="button" class="practice-part${mine?' has-role':''}${chosen?' is-selected':''}" data-practice-id="${esc(p.id)}"
        data-role-density="${p.ownedPercent>=30?'high':p.ownedPercent>=10?'medium':'low'}"
        aria-pressed="${chosen}" aria-haspopup="dialog" aria-label="${esc(p.id+' '+p.title+'、台本 '+pages+'、自分のセリフ'+p.ownCount+'件')}">
      <span class="practice-part-number">${esc(p.id.slice(1))}</span>
      <span class="practice-part-main"><strong>${esc(p.title)}</strong><small>${esc(pages)} · ${esc(p.summary)}</small>
      ${mine?`<span class="practice-meter" aria-label="暗記済み ${p.memorizedPercent}%"><span style="width:${p.memorizedPercent}%"></span></span>`:''}</span>
      <span class="practice-part-status">${mine?`<strong>${p.ownCount}件</strong><small>暗記済 ${p.memorizedPercent}%${p.review?' · 要復習'+p.review+'件':''}</small>`:'<small>出番なし</small>'}</span>
    </button>`;
    }).join('')}</div>
   </details>`;
  }).join('')}
 </section>`;
}

export const GROUP_COLORS=['#2563eb','#087f5b','#b45309','#9333ea','#be185d','#087e8b','#76551e','#64748b','#a23a34'];
export function groupSearchMarkup(roles,state){
 return `<section class="group-search" aria-label="シーン検索"><div class="practice-picker-heading"><h2>シーン検索</h2><p>集まったメンバーで練習できる区間を探す</p></div>
 <div class="group-role-grid" role="group" aria-label="参加する役">${roles.map((role,i)=>`<button type="button" class="group-role" data-group-role="${i}" aria-pressed="${state.roles.includes(role)}" style="--role-color:${GROUP_COLORS[i%GROUP_COLORS.length]}"><span aria-hidden="true" class="group-dot"></span>${esc(role)}</button>`).join('')}</div>
 <div class="group-search-options"><div class="group-mode" role="group" aria-label="検索条件"><button type="button" data-group-mode="exact" aria-pressed="${!state.allowOthers}">選んだ役のみ</button><button type="button" data-group-mode="flex" aria-pressed="${!!state.allowOthers}">他の役も許容</button></div><label class="group-sort">並び順<select data-group-sort><option value="score" ${state.sort==='score'?'selected':''}>練習適性順</option><option value="script" ${state.sort==='script'?'selected':''}>台本順</option><option value="length" ${state.sort==='length'?'selected':''}>セリフ数順</option></select></label></div>
 <p class="subtle group-search-count" aria-live="polite"></p><div data-group-results></div></section>`;
}
export function groupResultMarkup(p,roles,partial=false){
 const duration=p.seconds<60?'約'+p.seconds+'秒':'約'+Math.ceil(p.seconds/60)+'分';
 const color=r=>GROUP_COLORS[roles.indexOf(r)%GROUP_COLORS.length]||'#64748b';
 return `<button type="button" class="group-result" data-group-result="${esc(p.id)}"><span class="group-result-head"><strong>${esc(p.title)}</strong><small>${esc(p.sceneTitle)} · ${p.from}–${p.to}番${p.pages?' · p.'+p.pages.join('–')+'（目安）':''}</small></span>
 <span class="group-result-meta">${p.length}セリフ · ${duration} · ${p.covered}/${p.byRole.length}人に出番</span>
 <span class="group-meter" aria-hidden="true">${p.byRole.filter(r=>r.count).map(r=>`<i style="flex:${r.count};background:${color(r.role)}"></i>`).join('')}${p.otherCount?`<i style="flex:${p.otherCount};background:var(--muted)"></i>`:''}</span>
 <span class="group-counts">${p.byRole.map(r=>`<span style="--role-color:${color(r.role)}"><i class="group-dot"></i>${esc(r.role)} ${r.count}件</span>`).join('')}</span>
 <span class="group-result-note">${partial?'一部の役のみ':p.otherCount?'不在の役 '+p.otherCount+'件：'+p.others.map(r=>esc(r.role)+' '+r.count+'件').join('、'):'選んだ役だけで練習可能'}</span></button>`;
}
