(function(){
'use strict';
const globalEvents=[];let globalEventsInstalled=false;
const questionFolds=new Map();let savingScope='';
function globalEvent(target,type,handler,capture=false){globalEvents.push({target,type,handler,capture});}
function installGlobalEvents(){if(globalEventsInstalled)return;for(const e of globalEvents)e.target.addEventListener(e.type,e.handler,e.capture);globalEventsInstalled=true;}
function removeGlobalEvents(){for(const e of globalEvents)e.target.removeEventListener?.(e.type,e.handler,e.capture);globalEventsInstalled=false;}


let LESSON={id:'',days:[]},KEY='',COURSE_META=[],LOCAL_COURSES={},IS_CLOUD=true,READ_ONLY=false;
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state={day:2,answers:{},completed:{},notes:{},updated:''},base={},pending={},saving=false,timer=null,ready=!IS_CLOUD,storageOK=true,reviewMode=false,stacked=false,zoom=false,cloudUrl='',lastSaved='',scopeTimes={},scopeErrors={},conflicts={},loading=false;
let allQ=LESSON.days.flatMap(d=>d.questions),ids=new Set(allQ.flatMap(q=>q.parts.map(p=>p.id))),dirty=new Set();
let SCRIPTURE_ANCHORS={},baseVersions={},engineGeneration=0,verifiedWrites=false;
const bookZh={"Genesis": "創世記", "Exodus": "出埃及記", "Leviticus": "利未記", "Numbers": "民數記", "Deuteronomy": "申命記", "Joshua": "約書亞記", "Judges": "士師記", "Ruth": "路得記", "1 Samuel": "撒母耳記上", "2 Samuel": "撒母耳記下", "1 Kings": "列王紀上", "2 Kings": "列王紀下", "1 Chronicles": "歷代志上", "2 Chronicles": "歷代志下", "Ezra": "以斯拉記", "Nehemiah": "尼希米記", "Esther": "以斯帖記", "Job": "約伯記", "Psalms": "詩篇", "Proverbs": "箴言", "Ecclesiastes": "傳道書", "Song of Songs": "雅歌", "Isaiah": "以賽亞書", "Jeremiah": "耶利米書", "Lamentations": "耶利米哀歌", "Ezekiel": "以西結書", "Daniel": "但以理書", "Hosea": "何西阿書", "Joel": "約珥書", "Amos": "阿摩司書", "Obadiah": "俄巴底亞書", "Jonah": "約拿書", "Micah": "彌迦書", "Nahum": "那鴻書", "Habakkuk": "哈巴谷書", "Zephaniah": "西番雅書", "Haggai": "哈該書", "Zechariah": "撒迦利亞書", "Malachi": "瑪拉基書", "Matthew": "馬太福音", "Mark": "馬可福音", "Luke": "路加福音", "John": "約翰福音", "Acts": "使徒行傳", "Romans": "羅馬書", "1 Corinthians": "哥林多前書", "2 Corinthians": "哥林多後書", "Galatians": "加拉太書", "Ephesians": "以弗所書", "Philippians": "腓立比書", "Colossians": "歌羅西書", "1 Thessalonians": "帖撒羅尼迦前書", "2 Thessalonians": "帖撒羅尼迦後書", "1 Timothy": "提摩太前書", "2 Timothy": "提摩太後書", "Titus": "提多書", "Philemon": "腓利門書", "Hebrews": "希伯來書", "James": "雅各書", "1 Peter": "彼得前書", "2 Peter": "彼得後書", "1 John": "約翰一書", "2 John": "約翰二書", "3 John": "約翰三書", "Jude": "猶大書", "Revelation": "啟示錄"};
function zhRef(ref){for(const [en,zh]of Object.entries(bookZh))if(ref===en)return zh;else if(ref.startsWith(en+' '))return ref.replace(en,zh);return ref;}
function bibleUrl(ref,version){return 'https://www.biblegateway.com/passage/?search='+encodeURIComponent(ref)+'&version='+encodeURIComponent(version);}
function scriptureSources(ref){return '<details class="scripture-source"><summary>試讀：當代譯本2023 ＋ BSB · 來源與版本比較</summary><p>中文：Biblica® 聖經，當代譯本™開放資源（繁體）。版權所有 ©1979, 2005, 2007, 2012, 2023 Biblica, Inc. <a href="https://ebible.org/details.php?id=cmncbt" target="_blank" rel="noopener noreferrer">來源</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>。經文未改寫；合併經節依原譯本標示。</p><p lang="en">Biblica® Open Chinese Contemporary Bible™ (Traditional Script). Copyright ©1979, 2005, 2007, 2012, 2023 by Biblica, Inc. “Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.</p><p>「Biblica」是國際聖經協會在美國專利和商標局註冊的商標。獲得授權使用。</p><p>English: Berean Standard Bible (BSB), <a href="https://berean.bible/terms.htm" target="_blank" rel="noopener noreferrer">public domain</a> · <a href="https://berean.bible/downloads.htm" target="_blank" rel="noopener noreferrer">來源</a>。比較原譯本：<a href="'+esc(bibleUrl(ref,'CNVT'))+'" target="_blank" rel="noopener noreferrer">新譯本</a> · <a href="'+esc(bibleUrl(ref,'CSB'))+'" target="_blank" rel="noopener noreferrer">CSB</a>（另開來源頁）。</p></details>';}
function scriptureHTML(ref){
 const data=LESSON.scriptureReadings,keys=data?.version===1?data.passages?.[ref]:null;
 if(!Array.isArray(keys)||!keys.length||!keys.every(k=>typeof data.verses?.[k]?.zh==='string'&&Array.isArray(data.verses[k].en)))return '<p class="scripture-error" role="status">這段經文尚未載入，答案與草稿仍保留。</p><button type="button" class="btn scripture-retry">重新載入經文</button>'+scriptureSources(ref);
 const empty='<span class="scripture-variant">此譯本未列本節正文，請參閱來源。</span>';
 return '<div class="scripture-text '+(stacked?'stacked':'')+'"><div class="scripture-head"><span>當代譯本・繁體2023</span><span lang="en">English · BSB</span></div><div class="scripture-scroll" tabindex="0" role="region" aria-label="'+esc(zhRef(ref))+' / '+esc(ref)+' 中英經文，可上下捲動">'+keys.map(k=>{const v=data.verses[k];return '<div class="scripture-row"><p lang="zh-Hant"><sup>'+esc(v.label)+'</sup> '+(v.zh?esc(v.zh):empty)+'</p><p lang="en">'+v.en.map(e=>'<span><sup>'+esc(v.bridged?e.number:v.label)+'</sup> '+(e.text?esc(e.text):empty)+'</span>').join(' ')+'</p></div>';}).join('')+'</div></div>'+scriptureSources(ref)+'<button type="button" class="btn scripture-close">收合經文</button>';
}
function refHTML(ref){return '<details class="scripture-panel" data-reference="'+esc(ref)+'"><summary><span>'+esc(zhRef(ref))+' <small lang="en">'+esc(ref)+'</small></span><span class="read-action"><span class="read-open-label">展開中英經文</span><span class="read-close-label">收合經文</span></span></summary><div class="scripture-body" aria-live="polite"></div></details>';}
async function retryScripture(panel){
 const generation=engineGeneration,id=LESSON.id,body=panel.querySelector('.scripture-body');
 body.innerHTML='<p role="status">正在載入經文…</p>';
 try{const r=await rpc('openCourse',id);if(generation!==engineGeneration||LESSON.id!==id||!panel.isConnected)return;if(r.lessonData?.id!==id)throw Error('Wrong course');LESSON.scriptureReadings=r.lessonData.scriptureReadings;body.innerHTML=scriptureHTML(panel.dataset.reference);}
 catch{if(generation!==engineGeneration||LESSON.id!==id||!panel.isConnected)return;body.innerHTML='<p class="scripture-error" role="status">暫時無法載入經文。請確認網路或重新登入；答案與草稿仍保留。</p><button type="button" class="btn scripture-retry">再試一次</button>'+scriptureSources(panel.dataset.reference);}
}

function notesItem(questionId){const data=LESSON.notesReferences;if(data?.version!==1)return null;return questionId==='__intro'?data.intro:data.questions?.[questionId];}
function notesPanel(questionId){const lecture=notesItem(questionId)?.kind==='lecture';return '<details class="notes-panel" data-notes-question="'+esc(questionId)+'"><summary><span>'+(lecture?'Lecture 講課參考':'Notes 文字參考')+' <small>'+(lecture?'上一課講課':'經文釋義')+'</small></span><span class="notes-action"><span class="notes-open-label">展開參考</span><span class="notes-close-label">收合</span></span></summary><div class="notes-body" aria-live="polite"></div></details>';}
function safeDriveURL(url){return typeof url==='string'&&/^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view(?:[?#].*)?$/.test(url)?url:'';}
function sourceLabel(resource,lesson){
 const names={'原始教材':['文字','原講義 PDF'],'講課':['音檔','講課'],'經文釋義音檔':['音檔','經文釋義'],'研經題音檔':['音檔','研經題']},type=names[resource.kind];
 const lang=resource.lang==='中文'?'中文':resource.lang==='English'?'English':'語言未標示';
 if(LESSON.series){
  const tag='L'+String(lesson).padStart(2,'0')+' · '+lang+' · '+resource.kind;
  return tag+(resource.pdfPage?' · PDF p.'+resource.pdfPage:resource.label?' · '+resource.label:'');
 }
 const course=Number.isInteger(lesson)&&lesson>=0&&lesson<=30?'L'+String(lesson).padStart(2,'0'):'課次未標示';
 return (type?type[0]:'來源')+'・'+lang+'・'+course+'・'+(type?type[1]:resource.label||'類型未標示');
}
function lectureButton(resource,lesson){
 if(LESSON.series)return '';
 if(resource.kind!=='講課'||!safeDriveURL(resource.url)||!['中文','English'].includes(resource.lang)||!Number.isInteger(lesson)||lesson<0||lesson>30)return '';
 const source=resource.url.match(/\/d\/([\w-]+)\//)[1];
 return '<button type="button" class="btn lecture-entry" data-lecture-course="romans-2026-2027-'+String(lesson).padStart(2,'0')+'" data-lecture-language="'+(resource.lang==='中文'?'zh':'en')+'" data-lecture-source="'+esc(source)+'">文字＋原音・'+esc(resource.lang)+'・L'+String(lesson).padStart(2,'0')+'・講課聽讀</button>';
}
function sourceLinks(resources,lesson){
 return [...resources].filter(r=>safeDriveURL(r.url)).sort((a,b)=>(a.kind==='原始教材'?0:1)-(b.kind==='原始教材'?0:1)).map(r=>'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceLabel(r,lesson))+'</a>'+lectureButton(r,lesson)).join('');
}
function notesSources(){return '<div class="notes-links">'+sourceLinks((LESSON.resources||[]).filter(r=>r.kind==='原始教材'),LESSON.number)+'</div>';}
function referenceAudio(resources,lesson){
 const rs=resources.filter(r=>['講課','經文釋義音檔','研經題音檔'].includes(r.kind)&&safeDriveURL(r.url));
 return rs.length?'<details class="reference-audio"><summary>音檔連結（另開）</summary><div class="notes-links">'+sourceLinks(rs,lesson)+'</div></details>':'<p class="small">目前沒有可用的對應音檔連結。</p>';
}
let notesAudio=null;
function notesAudioResource(lesson,lang){
 if(!Number.isInteger(lesson)||!['中文','English'].includes(lang))return null;
 const resources=lesson===LESSON.number?LESSON.resources:lesson===Math.max(0,LESSON.number-1)?LESSON.previousResources:[];
 const matches=(resources||[]).filter(r=>r.kind==='經文釋義音檔'&&r.lang===lang&&safeDriveURL(r.url));
 return matches.length===1?matches[0]:null;
}
function notesAudioHTML(lessons){
 return [...lessons].map(lesson=>'<details class="notes-audio"><summary>可選聽讀 · L'+esc(lesson)+' Notes 原音</summary><p class="small">完整經文釋義原音，可一邊聽一邊讀；尚未逐段同步。</p><div class="notes-audio-choices">'+['中文','English'].map(lang=>notesAudioResource(lesson,lang)?'<button type="button" class="btn" data-notes-audio-lesson="'+lesson+'" data-notes-audio-lang="'+lang+'">聽 '+lang+' 原音</button>':'<span class="small">'+lang+' 原音尚未提供</span>').join('')+'</div><div class="notes-links">'+sourceLinks(['中文','English'].map(lang=>notesAudioResource(lesson,lang)).filter(Boolean),lesson)+'</div><div class="notes-audio-slot"></div></details>').join('');
}
function stopNotesAudio(returnFocus=false){
 if(!notesAudio)return;
 const {slot,button}=notesAudio;notesAudio=null;slot.replaceChildren();
 if(returnFocus&&button.isConnected)button.focus({preventScroll:true});
}
function openNotesAudio(button){
 const lesson=Number(button.dataset.notesAudioLesson),lang=button.dataset.notesAudioLang,resource=notesAudioResource(lesson,lang),slot=button.closest('.notes-audio')?.querySelector('.notes-audio-slot');
 if(!resource||!slot)return;
 stopNotesAudio();window.BSFLectureReader?.stopPlayback();
 notesAudio={slot,button};
 slot.innerHTML='<div class="notes-audio-player"><div class="notes-audio-controls"><strong>L'+lesson+' · '+esc(lang)+' 原音</strong><button type="button" class="btn notes-audio-close">關閉原音</button><button type="button" class="btn notes-audio-expand" aria-expanded="false">放大播放器</button><button type="button" class="btn notes-audio-retry">重開播放器</button></div><div class="notes-audio-frame"></div><p class="small">請按播放器內的播放／暫停鍵。'+
 '<a class="notes-audio-original" href="'+esc(resource.url)+'" target="_blank" rel="noopener noreferrer">音檔・'+esc(lang)+'・L'+lesson+'・原始經文釋義（另開）</a></p><details class="notes-audio-help"><summary>無法播放或出現 Google 登入？</summary><p>放大播放器，完成 Google 的必要 Cookie 提示。若仍無法存取，可另開上方原始音檔。iPhone 可在 Google Drive 播放後回來讀文字；暫停或關閉請回原播放器操作。文字與草稿會保留。</p></details></div>';
 const frame=document.createElement('iframe');frame.title='L'+lesson+' '+lang+' Notes 經文釋義原音';frame.src=resource.url.replace(/\/view(?:[?#].*)?$/,'/preview');frame.referrerPolicy='no-referrer';frame.allow='encrypted-media';
 slot.querySelector('.notes-audio-frame').append(frame);
 slot.querySelector('.notes-audio-original').onclick=()=>stopNotesAudio();
}
function notesProblem(questionId){
 const data=LESSON.notesReferences,item=notesItem(questionId);
 if(!data)return 'NOTES_MISSING';
 if(data.version!==1)return 'NOTES_VERSION';
 if(!item||!Array.isArray(item.sectionIds)||!['intro','lecture','previous','background','reviewed','personal','no-notes','unmatched'].includes(item.kind))return 'NOTES_MAPPING';
 const sections=item.sectionIds.map(id=>data.sections?.[id]);
 if(sections.some(s=>!s||!Number.isInteger(s.sourceLesson)||s.sourceLesson<0||s.sourceLesson>30||!['zh','en'].every(lang=>typeof s[lang]?.title==='string'&&safeDriveURL(s[lang]?.sourceUrl)&&Array.isArray(s[lang]?.paragraphs)&&s[lang].paragraphs.length&&s[lang].paragraphs.every(p=>typeof p.text==='string'&&p.text.trim()&&Number.isInteger(p.pdfPage)&&p.pdfPage>0&&Number.isInteger(p.printedPage)&&p.printedPage>0))))return 'NOTES_SECTION';
 if(!sections.length&&!['lecture','no-notes','unmatched'].includes(item.kind))return 'NOTES_SECTION';
 return '';
}
function notesFailure(code,afterRetry=false){
 const message=afterRetry?'重新讀取後，這題的參考資料仍有缺漏或格式異常。請先閱讀原講義；反覆重試不會補齊資料。':'這題的參考資料尚未取得完整內容，可重新載入一次。';
 return '<div class="notes-error" data-notes-error="'+esc(code)+'"><p role="status">'+message+'答案與草稿仍保留。</p><p class="small">參考狀態：'+esc(code)+'</p>'+(afterRetry?'':'<button class="btn notes-retry" type="button">重新載入參考</button>')+notesSources()+'</div><button type="button" class="btn notes-close">收合參考</button>';
}
function alignedNotesGroups(section){
 const alignment=section.parallelAlignment;
 if(alignment?.version!==1||alignment.reviewState!=='boundary-reviewed'||!Array.isArray(alignment.groups)||!alignment.groups.length)return null;
 for(const lang of ['zh','en']){
  if(!section[lang]?.sourceSha256||alignment.sourceHashes?.[lang]!==section[lang].sourceSha256)return null;
  const indexes=[];
  for(const group of alignment.groups){
   if(!Array.isArray(group?.[lang])||!group[lang].every(Number.isInteger))return null;
   indexes.push(...group[lang]);
  }
  if(indexes.length!==section[lang].paragraphs.length||!indexes.every((index,i)=>index===i))return null;
 }
 return alignment.groups.every(group=>group.zh.length+group.en.length>0)?alignment.groups:null;
}
function notesParagraphs(paragraphs){return paragraphs.map(p=>'<p>'+esc(p.text)+'</p><div class="notes-location">PDF '+esc(p.pdfPage)+' · 印刷頁 '+esc(p.printedPage)+' · 段落 '+esc(p.paragraph)+'</div>').join('');}
function notesLanguage(lang,paragraphs){return '<section class="notes-language" lang="'+(lang==='zh'?'zh-Hant':'en')+'"><h4>'+(lang==='zh'?'中文原文':'English original')+'</h4>'+(paragraphs.length?notesParagraphs(paragraphs):'<p class="notes-unmatched">'+(lang==='zh'?'此組未找到對應中文，請參閱原講義。':'No matching English paragraph in this excerpt. See the original PDF.')+'</p>')+'</section>';}
function notesExcerpt(section){
 const groups=alignedNotesGroups(section);
 let html='';
 if(groups){
  html+='<nav class="notes-pair-nav" aria-label="中英對照段落"><button type="button" class="btn" data-notes-step="-1" disabled aria-label="上一組中英段落">← 上一組</button><button type="button" class="btn notes-pair-position" data-notes-step="0" aria-label="回到目前這組開頭">第 1 / '+groups.length+' 組</button><button type="button" class="btn" data-notes-step="1" '+(groups.length===1?'disabled':'')+' aria-label="下一組中英段落">下一組 →</button></nav>';
  html+='<div class="notes-parallel notes-aligned '+(stacked?'stacked':'')+'">'+groups.map((group,index)=>'<div class="notes-pair" data-notes-pair="'+index+'"><p class="notes-pair-label">對照 '+(index+1)+' / '+groups.length+'</p>'+['zh','en'].map(lang=>notesLanguage(lang,group[lang].map(i=>section[lang].paragraphs[i]))).join('')+'</div>').join('')+'</div>';
 }else{
  html+='<p class="notes-alignment-pending" role="status">這段尚未核對逐段對應，以下保留完整中英文原文。可用原講義對照；無須反覆重新載入。</p><div class="notes-parallel notes-unverified '+(stacked?'stacked':'')+'">'+['zh','en'].map(lang=>notesLanguage(lang,section[lang].paragraphs)).join('')+'</div>';
 }
 return html+'<div class="notes-links notes-originals">'+['zh','en'].map(lang=>'<a class="notes-original" href="'+esc(section[lang].sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceLabel({kind:'原始教材',lang:lang==='zh'?'中文':'English'},section.sourceLesson))+'</a>').join('')+'</div>';
}
function notesPairIndex(excerpt){
 const rows=Array.from(excerpt.querySelectorAll('.notes-pair')),body=excerpt.closest('.notes-body'),nav=excerpt.querySelector('.notes-pair-nav');
 if(!rows.length||!body||!nav)return 0;
 const top=Math.max(body.getBoundingClientRect().top,nav.getBoundingClientRect().bottom)+8;
 const index=rows.findIndex(row=>row.getBoundingClientRect().bottom>top);
 return index<0?rows.length-1:index;
}
function updateNotesPairNav(excerpt){
 const nav=excerpt.querySelector('.notes-pair-nav');if(!nav)return;
 const count=excerpt.querySelectorAll('.notes-pair').length,index=notesPairIndex(excerpt);
 nav.querySelector('.notes-pair-position').textContent='第 '+(index+1)+' / '+count+' 組';
 nav.querySelector('[data-notes-step="-1"]').disabled=index===0;
 nav.querySelector('[data-notes-step="1"]').disabled=index===count-1;
}
function scrollNotesPair(excerpt,index){
 const rows=excerpt.querySelectorAll('.notes-pair'),body=excerpt.closest('.notes-body'),nav=excerpt.querySelector('.notes-pair-nav');
 const row=rows[Math.max(0,Math.min(rows.length-1,index))];if(!row||!body||!nav)return;
 body.scrollTop+=row.getBoundingClientRect().top-body.getBoundingClientRect().top-nav.getBoundingClientRect().height-4;
 updateNotesPairNav(excerpt);
}
function preserveNotesPosition(change){
 const positions=Array.from(document.querySelectorAll('.notes-panel[open] .notes-excerpt[open]')).filter(excerpt=>excerpt.querySelector('.notes-pair-nav')).map(excerpt=>({excerpt,index:notesPairIndex(excerpt),visible:excerpt.getBoundingClientRect().top<excerpt.closest('.notes-body').getBoundingClientRect().bottom&&excerpt.getBoundingClientRect().bottom>excerpt.closest('.notes-body').getBoundingClientRect().top}));
 change();
 const restored=new Set();for(const {excerpt,index,visible} of positions){const body=excerpt.closest('.notes-body');if(visible&&!restored.has(body)){scrollNotesPair(excerpt,index);restored.add(body);}}
}
function archiveNotesHTML(qid){
 const prev=LESSON.days[0].questions.some(q=>q.id===qid)&&LESSON.number>0;
 const n=LESSON.number-(prev?1:0);
 const notes=prev?LESSON.previousNotes:LESSON.archiveNotes;
 const resources=prev?LESSON.previousResources:LESSON.resources;
 const label=(prev?'上一課 / Previous':'本課 / Current')+' · L'+String(n).padStart(2,'0');
 const columns=['zh','en'].map(lang=>{
  const block=notes?.[lang],title=lang==='zh'?'中文':'English';
  if(!block?.pages?.length)return '<section><b>'+title+'</b><p>未找到獨立釋義 / Notes unavailable</p></section>';
  return '<section lang="'+(lang==='zh'?'zh-Hant':'en')+'"><b>'+title+'</b>'+block.pages.map((page,i)=>
   '<details class="archive-page" '+(i===0?'open':'')+'><summary>PDF · '+esc(page.page)+'</summary>'+
    page.paragraphs.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>').join('')+'</section>';
 });
 return '<p class="notes-context">'+esc(label)+' · 整課釋義，按原檔頁次閱讀 / Full lesson notes by PDF page</p>'+
  '<div class="notes-links">'+sourceLinks((resources||[]).filter(r=>r.kind==='經文釋義'),n)+'</div>'+
  '<div class="archive-text'+(stacked?' stacked':'')+'">'+columns.join('')+'</div>'+
  notesAudioHTML([n])+referenceAudio(resources||[],n)+'<p class="small">講課未附文字稿。表格與註腳請核對 PDF。 / No lecture transcript. See PDF for layout and footnotes.</p>'+
  '<button type="button" class="btn notes-close">收合參考</button>';
}
function archiveExtras(){
 if(!LESSON.series)return '';
 const group=(list,label)=>!list?.length?'':'<details class="archive-extras"><summary>'+esc(label)+' ('+list.length+')</summary><div class="notes-links">'+list.map(r=>{
  const url=safeDriveURL(r.url)||(/^https:\/\/docs\.google\.com\/document\/d\/[\w-]+\/edit(?:\?.*)?$/.test(r.url)?r.url:'');
  return url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(r.label)+'</a>':'';
 }).join('')+'</div></details>';
 return group(LESSON.supplements,'教義原音及背誦經文 / Doctrine & Focus Verses')+group(LESSON.unclassified,'錄音待核對 / Audio to verify');
}
function notesHTML(questionId,afterRetry=false){
 if(LESSON.series)return archiveNotesHTML(questionId);
 const item=notesItem(questionId),data=LESSON.notesReferences;
 const problem=notesProblem(questionId);if(problem)return notesFailure(problem,afterRetry);
 const sections=item.sectionIds.map(id=>data.sections?.[id]);
 let html='<p class="notes-context">'+esc(item.kind==='lecture'?'這題回顧上一課 Lecture 講課。':item.basis)+'</p>';
 if(item.kind==='lecture'){
  html+='<p class="reference-unavailable">L'+esc(item.sourceLesson)+' 講課可開啟「文字＋原音」邊聽邊讀；Notes 經文釋義是另一份教材。</p>'+referenceAudio(item.resources||[],item.sourceLesson);
 }else if(!sections.length)html+=notesSources();
 if(sections.length)html+=notesAudioHTML(new Set(sections.map(s=>s.sourceLesson)));
 for(const [i,s]of sections.entries()){
  html+='<details class="notes-excerpt" '+(i===0?'open':'')+'><summary><span class="notes-lesson">'+(s.sourceLesson===LESSON.number?'本課':'來源課次')+' L'+esc(s.sourceLesson)+'</span> '+esc(s.zh.title)+'<small lang="en">'+esc(s.en.title)+'</small></summary>'+notesExcerpt(s)+'</details>';
 }
 if(sections.length){
  html+='<p class="small">原文節錄；完整上下文、表格與註腳請見原講義。各語言頁碼依原檔標示。</p>';

 }
 return html+'<button type="button" class="btn notes-close">收合參考</button>';
}
let notesRefresh=null;
async function retryNotes(panel){
 if(!panel||panel.dataset.loading==='true')return;
 const generation=engineGeneration,id=LESSON.id,body=panel.querySelector('.notes-body');panel.dataset.loading='true';body.innerHTML='<p role="status">正在載入 Notes 參考…</p>';
 try{
  if(!notesRefresh||notesRefresh.generation!==generation||notesRefresh.id!==id){const request={generation,id};notesRefresh=request;request.promise=rpc('openCourse',id).finally(()=>{if(notesRefresh===request)notesRefresh=null;});}
  const r=await notesRefresh.promise;
  if(generation!==engineGeneration||LESSON.id!==id||!panel.isConnected)return;
  if(r?.lessonData?.id!==id){const e=Error('Reference course mismatch');e.code=r?.error||'NOTES_COURSE';throw e;}
  LESSON.notesReferences=r.lessonData.notesReferences;body.innerHTML=notesHTML(panel.dataset.notesQuestion,true);
  // Repair other failed disclosures without replacing normal reading or answers.
  document.querySelectorAll('.notes-panel').forEach(other=>{if(other!==panel&&other.querySelector('[data-notes-error]'))other.querySelector('.notes-body').innerHTML=notesHTML(other.dataset.notesQuestion,true);});
 }catch(e){
  if(generation!==engineGeneration||LESSON.id!==id||!panel.isConnected)return;
  const auth=e.code==='UNAUTHORIZED',invalid=e.code==='NOTES_COURSE';
  if(invalid){body.innerHTML=notesFailure('NOTES_COURSE',true);return;}
  body.innerHTML='<div data-notes-error="'+(auth?'NOTES_AUTH':'NOTES_CONNECTION')+'"><p role="status">'+(auth?'需要重新連接登入才能讀取參考。':'暫時無法載入參考，請確認網路後重試。')+'答案與草稿仍保留。</p><button class="btn notes-retry" type="button">'+(auth?'重新連接參考':'重試連線')+'</button>'+notesSources()+'</div><button type="button" class="btn notes-close">收合參考</button>';
 }finally{delete panel.dataset.loading;}
}

function toast(t){$('#toast').textContent=t;$('#toast').hidden=false;setTimeout(()=>$('#toast').hidden=true,4000);}
function status(t,error=false){$('#saveStatus').textContent=t;$('#saveStatus').classList.toggle('savewarn',error);}
function dialog(title,html){$('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=html;$('#infoDialog').showModal();}
function localSave(){if(READ_ONLY)return true;try{const draft={},bases={},versions={};for(const k of Object.keys(pending)){draft[k]=pending[k];bases[k]=valueAt(base,k);versions[k]=baseVersions[k]||'';}const raw=JSON.stringify({format:'bsf-draft-v2',day:state.day,_pending:draft,_base:bases,_versions:versions});localStorage.setItem(KEY,raw);if(!IS_CLOUD&&localStorage.getItem(KEY)!==raw)throw Error('LOCAL_SAVE');storageOK=true;return true;}catch(e){storageOK=false;status('此瀏覽器無法保存草稿，請先備份再離開',true);return false;}}
function validState(s){return s&&typeof s==='object'&&s.answers&&typeof s.answers==='object'&&!Array.isArray(s.answers)&&s.completed&&typeof s.completed==='object'&&s.notes&&typeof s.notes==='object';}
function normalize(s){if(!validState(s))throw Error('檔案格式不符');let a={},c={},n={};for(let id of ids)if(typeof s.answers[id]==='string')a[id]=s.answers[id].slice(0,30000);for(let q of allQ)c[q.id]=s.completed[q.id]===true;for(let d of LESSON.days)if(typeof s.notes[d.id]==='string')n[d.id]=s.notes[d.id].slice(0,30000);return {day:LESSON.days.some(d=>d.id===+s.day)?+s.day:LESSON.days[0].id,answers:a,completed:c,notes:n,updated:s.updated||''};}
function questionAnswered(q){return q.parts.length>0&&q.parts.every(p=>(state.answers[p.id]||'').trim().length>0);}
function dayFinished(d){return d.questions.length>0&&d.questions.every(questionAnswered);}
function dayHasDraft(d){return IS_CLOUD&&d.questions.some(q=>q.parts.some(p=>Object.prototype.hasOwnProperty.call(pending,'a:'+p.id)));}
function dayProgress(d){
 if(dayFinished(d))return 'done';
 const started=d.questions.some(q=>q.parts.some(p=>(state.answers[p.id]||'').trim()))||(state.notes[d.id]||'').trim();
 if(started)return 'progress';
 return IS_CLOUD&&!ready?'unknown':'open';
}
function updateProgress(){if(READ_ONLY){$('#progress').value=0;$('#progressText').textContent='唯讀驗證版 · 尚未開放筆記保存';return;}document.querySelectorAll('[data-question-state]').forEach(el=>{const q=allQ.find(q=>q.id===el.dataset.questionState),answered=q&&questionAnswered(q);el.textContent=answered?'已填寫':q?.parts.some(p=>(state.answers[p.id]||'').trim())?'填寫中':'尚未填寫';el.classList.toggle('answered',!!answered);});const n=allQ.filter(questionAnswered).length;$('#progress').max=allQ.length||1;$('#progress').value=n;$('#progressText').textContent=allQ.length?LESSON.title+' 已填寫 '+n+' / '+allQ.length+' 題組':'導論 · 個人研讀筆記';document.querySelectorAll('.daybtn').forEach(b=>{const d=LESSON.days.find(d=>d.id===+b.dataset.day);const progress=dayProgress(d),label={open:'未開始',progress:'進行中',done:'已完成',unknown:'待同步'}[progress];b.dataset.progress=progress;const draft=progress==='done'&&dayHasDraft(d);b.querySelector('.day-state').textContent=progress==='done'?(draft?'✓ 待存':'✓ 完成'):label;b.classList.toggle('day-done',progress==='done');b.setAttribute('aria-label',dayZh(d)+'，'+label+(draft?'，待保存':''));b.setAttribute('title',draft?'題目都已填寫；草稿尚未保存':progress==='unknown'?'尚未讀取雲端進度':'依每個答案欄是否有文字自動判斷');});}
function dayRange(d){return String(d.id)+(d.end?'–'+d.end:'');}
function dayZh(d){return '第'+(d.end?dayRange(d):['一','二','三','四','五','六'][d.id-1])+'天';}
function adjacentDay(step){const index=LESSON.days.findIndex(d=>d.id===state.day);return LESSON.days[index+step]?.id??state.day;}
function nav(){ $('#days').innerHTML=LESSON.days.map(d=>'<button class="daybtn" data-day="'+d.id+'" aria-current="'+(!reviewMode&&state.day===d.id)+'"><span class="day-label">'+dayZh(d)+'</span><span class="day-short" aria-hidden="true">'+dayRange(d)+'天</span><span class="day-state"></span><small>Day '+dayRange(d)+' · '+d.questions.map(q=>q.id).join('、')+' 題</small></button>').join('');document.querySelectorAll('.daybtn').forEach(b=>b.onclick=()=>{go(+b.dataset.day);});}
function foldKey(qid){const day=LESSON.days.find(d=>d.questions.some(q=>q.id===qid));return JSON.stringify([LESSON.id,day?.id,qid]);}
function isQuestionFolded(qid){if(reviewMode)return false;const key=foldKey(qid);if(!questionFolds.has(key)){try{questionFolds.set(key,sessionStorage.getItem('bsf-question-fold:'+key)==='1');}catch{questionFolds.set(key,false);}}return questionFolds.get(key);}
function setQuestionFolded(qid,folded){const card=document.getElementById('q-'+qid);if(!card||reviewMode)return;const key=foldKey(qid);questionFolds.set(key,folded);try{if(folded)sessionStorage.setItem('bsf-question-fold:'+key,'1');else sessionStorage.removeItem('bsf-question-fold:'+key);}catch{}
 if(folded&&notesAudio&&card.contains(notesAudio.slot))stopNotesAudio();
 const body=card.querySelector('.question-layout'),toggle=card.querySelector('.question-toggle');
 body.hidden=folded;card.classList.toggle('question-folded',folded);toggle.setAttribute('aria-expanded',String(!folded));toggle.setAttribute('aria-label',(folded?'展開':'收合')+'第 '+qid+' 題');toggle.textContent=folded?'展開 ▾':'收合 ▴';
 if(folded){toggle.focus({preventScroll:true});card.querySelector('.qhead').scrollIntoView({block:'nearest'});}
}
globalEvent(document,'click',e=>{const button=e.target.closest('[data-question-toggle]');if(button){const id=button.dataset.questionToggle;setQuestionFolded(id,button.classList.contains('question-collapse-bottom')||!isQuestionFolded(id));}});
function questionHTML(q){
 const folded=isQuestionFolded(q.id);
 const control=reviewMode?'':'<button type="button" class="btn question-toggle" data-question-toggle="'+esc(q.id)+'" aria-controls="question-body-'+esc(q.id)+'" aria-expanded="'+!folded+'" aria-label="'+(folded?'展開':'收合')+'第 '+esc(q.id)+' 題">'+(folded?'展開 ▾':'收合 ▴')+'</button>';
 const head='<div class="qhead"><span class="qnum">第 '+esc(q.id)+' 題 <span class="small">Question '+esc(q.id)+'</span></span>'+(READ_ONLY?'':'<span class="question-state" data-question-state="'+esc(q.id)+'"></span>')+control+(READ_ONLY?'':'<span class="save-label question-save-summary" data-save-label="q:'+esc(q.id)+'"></span>')+'</div>';
 const prompt='<div class="question-prompt"><div class="qbody '+(stacked?'stacked':'')+'"><div class="parallel"><div class="lang" lang="zh-Hant"><span class="langlabel">中文原題</span><p>'+esc(q.zh)+'</p></div><div class="lang" lang="en"><span class="langlabel">ENGLISH ORIGINAL</span><p>'+esc(q.en)+'</p></div></div></div>'+(q.notice?'<p class="note">'+esc(q.notice)+'</p>':'')+(q.note?'<div class="note">'+esc(q.note)+'</div>':'')+((q.refs||[]).length?'<section class="refwrap"><div class="small">相關經文・Scripture references</div>'+q.refs.map(refHTML).join('')+'</section>':'')+'</div>';
 const answers=READ_ONLY?'':'<div class="question-answers">'+q.parts.map(p=>'<div class="answerarea"><label for="answer-'+esc(p.id)+'">'+esc(p.zh)+'<small lang="en">'+esc(p.en)+'</small></label><textarea id="answer-'+esc(p.id)+'" data-answer="'+esc(p.id)+'" maxlength="30000" placeholder="在這裡寫下你的想法，中英文都可以…">'+esc(state.answers[p.id]||'')+'</textarea><div class="answerfoot"><span>自己的話，慢慢寫。</span><span id="count-'+esc(p.id)+'">'+(state.answers[p.id]||'').length+' 字</span></div></div>').join('')+saveBar('q:'+q.id)+'</div>';
 return '<article class="question'+(folded?' question-folded':'')+'" id="q-'+esc(q.id)+'">'+head+'<div class="question-layout" id="question-body-'+esc(q.id)+'"'+(folded?' hidden':'')+'>'+prompt+notesPanel(q.id)+answers+(reviewMode?'':'<div class="question-collapse-footer"><button type="button" class="btn question-collapse-bottom" data-question-toggle="'+esc(q.id)+'" aria-label="收合第 '+esc(q.id)+' 題">收合此題 ▴</button></div>')+'</div></article>';
}
function dayHTML(d){if(READ_ONLY)return '<div class="dayhead"><h2>'+dayZh(d)+' · Day '+dayRange(d)+'</h2></div><section class="reading'+(stacked?' stacked':'')+'"><div class="parallel"><div class="lang" lang="zh-Hant"><h3>'+esc(d.zh)+'</h3><p>'+esc(d.summaryZh)+'</p></div><div class="lang" lang="en"><h3>'+esc(d.en)+'</h3><p>'+esc(d.summaryEn)+'</p></div></div>'+((d.refs||[]).length?d.refs.map(refHTML).join(''):reviewResources(d))+'</section>'+(LESSON.number===0?archiveExtras()+notesPanel('__intro'):'')+d.questions.map(questionHTML).join('');return '<div class="dayhead"><h2>'+dayZh(d)+' <span class="small">Day '+dayRange(d)+'</span></h2><p class="mobilehint">小螢幕也可用「改為上下對照」。</p></div><section class="reading'+(stacked?' stacked':'')+'"><div class="parallel"><div class="lang"><span class="langlabel">今天的研讀</span><h3>'+esc(d.zh)+'</h3><p>'+esc(d.summaryZh)+'</p></div><div class="lang" lang="en"><span class="langlabel">TODAY’S STUDY</span><h3>'+esc(d.en)+'</h3><p>'+esc(d.summaryEn)+'</p></div></div>'+(d.refs.length?'<div class="referencebar"><p class="small">點經文出處即可在此頁展開中英對照，答案欄仍留在下方。</p>'+d.refs.map(refHTML).join('')+'</div>':reviewResources(d))+'</section>'+(LESSON.number===0?archiveExtras()+notesPanel('__intro'):'')+d.questions.map(questionHTML).join('')+'<section class="journaling"><h3>今天想帶走的一句話</h3><p class="small">我的領受、禱告，或想在小組提出的問題。</p><textarea data-note="'+d.id+'" aria-label="第'+d.id+'天的領受與禱告" maxlength="30000" placeholder="記下一點你今天想繼續思想的事…">'+esc(state.notes[d.id]||'')+'</textarea>'+saveBar('n:'+d.id)+'</section>';}
function render(){stopNotesAudio();renderCourseHeader();nav();const d=LESSON.days.find(d=>d.id===state.day);$('#content').innerHTML='<div class="savehelp '+(!READ_ONLY&&IS_CLOUD?'savehelp-routine':'')+'">'+(READ_ONLY?'這是登入與讀取的唯讀驗證版；筆記保存尚未開放。原版筆記不受影響。':IS_CLOUD?'輸入先留草稿；按「儲存答案」，顯示「已存到雲端」才完成保存。':'這是本機備份版：答案保存在此瀏覽器。不會同步至 Google。 / Saved in this browser only.')+'</div>'+(reviewMode?'<div class="dayhead"><h2>'+esc(LESSON.title)+'・本課回顧</h2><p class="small">一起看看這六天讀到的、寫下的。</p><button id="print" class="btn">列印／存成 PDF</button></div>'+LESSON.days.map(dayHTML).join(''):dayHTML(d)+'<div class="daynav"><button id="prev" class="btn" '+(d.id===1?'disabled':'')+'>前一天</button><button id="dayTop" class="btn">回到天數</button><button id="next" class="btn primary">'+(d.id===LESSON.days[LESSON.days.length-1].id?'本課回顧':'下一天')+'</button></div>');document.querySelectorAll('[data-answer]').forEach(el=>el.addEventListener('input',()=>{state.answers[el.dataset.answer]=el.value;$('#count-'+el.dataset.answer).textContent=el.value.length+' 字';change('a:'+el.dataset.answer,el.value);}));document.querySelectorAll('[data-complete]').forEach(el=>el.addEventListener('change',()=>{state.completed[el.dataset.complete]=el.checked;change('c:'+el.dataset.complete,el.checked);updateProgress();}));document.querySelectorAll('[data-note]').forEach(el=>el.addEventListener('input',()=>{state.notes[el.dataset.note]=el.value;change('n:'+el.dataset.note,el.value);}));if($('#prev'))$('#prev').onclick=()=>go(adjacentDay(-1));if($('#next'))$('#next').onclick=()=>state.day===LESSON.days[LESSON.days.length-1].id?review():go(adjacentDay(1));if($('#dayTop'))$('#dayTop').onclick=()=>{$('#days').scrollIntoView?.({block:'start',behavior:'smooth'});document.querySelector('.daybtn[aria-current="true"]')?.focus?.({preventScroll:true});};if($('#print'))$('#print').onclick=()=>{document.querySelectorAll('textarea').forEach(t=>{t.style.height=t.scrollHeight+'px'});window.print();};document.querySelectorAll('[data-save]').forEach(el=>el.onclick=()=>saveScope(el.dataset.save));updateSaveUI();updateProgress();}
function scopeKeys(scope){if(scope.startsWith('n:'))return [scope];const q=allQ.find(q=>'q:'+q.id===scope);return q?[...q.parts.map(p=>'a:'+p.id),'c:'+q.id]:[];}
function saveBar(scope){return '<div class="savebar"><button type="button" class="btn primary" data-save="'+scope+'">'+(scope.startsWith('n:')?'儲存這段筆記':'儲存答案')+'</button><span class="save-label" role="status" aria-live="polite" data-save-label="'+scope+'"></span></div>';}
function updateSaveUI(){if($('#courseSelect'))$('#courseSelect').disabled=saving||loading;document.querySelectorAll('[data-save]').forEach(el=>{el.disabled=saving||loading;});document.querySelectorAll('[data-save-label]').forEach(el=>{const scope=el.dataset.saveLabel,keys=scopeKeys(scope),hasDraft=keys.some(k=>Object.prototype.hasOwnProperty.call(pending,k));el.classList.toggle('unsaved',hasDraft);el.textContent=scopeErrors[scope]||(keys.some(k=>conflicts[k])?'有兩份不同內容，展開後按儲存答案比較':saving&&savingScope===scope?'正在儲存並核對…':hasDraft&&IS_CLOUD?'草稿尚未存到雲端':IS_CLOUD?(scopeTimes[scope]?'已存到雲端 · '+scopeTimes[scope]:ready?'已讀取雲端答案':'尚未連接 Google，可先寫草稿'):'已保存在此瀏覽器');});}
function globalStatus(){const n=Object.keys(pending).length;status(n?'草稿在此裝置，尚未存入 Google':ready?'已讀取 Google 筆記':'Google 尚未連接，可先寫草稿',!ready);}
function setEntry(key,value){const id=key.slice(2);if(key.startsWith('a:')){if(value===null)delete state.answers[id];else state.answers[id]=value;}if(key.startsWith('n:')){if(value===null)delete state.notes[id];else state.notes[id]=value;}if(key.startsWith('c:'))state.completed[id]=value===true;const selector=key.startsWith('a:')?'[data-answer="'+id+'"]':key.startsWith('n:')?'[data-note="'+id+'"]':'[data-complete="'+id+'"]';document.querySelectorAll(selector).forEach(el=>{if(key.startsWith('c:'))el.checked=value===true;else{const next=value===null?'':String(value);if(el.value!==next)el.value=next;}});if(key.startsWith('a:')&&$('#count-'+id))$('#count-'+id).textContent=(value===null?'':String(value)).length+' 字';}
function valueAt(values,key){return Object.prototype.hasOwnProperty.call(values,key)?values[key]:null;}
function mergeRemote(remote,versions={}){const keys=new Set([...Object.keys(base),...Object.keys(remote),...Object.keys(pending)]);for(const k of keys){const current=valueAt(remote,k),revision=versions[k]||'';if(Object.prototype.hasOwnProperty.call(pending,k)){if(current===pending[k]){delete pending[k];delete conflicts[k];base[k]=current;baseVersions[k]=revision;setEntry(k,current);}else{if(current!==valueAt(base,k)||revision!==(baseVersions[k]||''))conflicts[k]=true;else delete conflicts[k];}}else{setEntry(k,current);base[k]=current;baseVersions[k]=revision;delete conflicts[k];}}for(const scope of Object.keys(scopeErrors))if(scopeKeys(scope).every(k=>!Object.prototype.hasOwnProperty.call(pending,k)&&!conflicts[k]))delete scopeErrors[scope];}
async function rpc(method,arg){const g=engineGeneration,r=await window.bsfApi(method,arg);if(g!==engineGeneration)throw Error('STALE_VIEW');return r;}
async function refreshCloud(initial){
 if(READ_ONLY||!IS_CLOUD||loading||saving)return;const generation=engineGeneration;loading=true;updateSaveUI();status('正在讀取雲端答案…');
 try{const r=initial===undefined?await rpc('getStudyState',LESSON.id):initial;if(!r||!r.ok)throw Error('無法讀取答案');
  mergeRemote(r.values||{},r.versions||{});ready=true;verifiedWrites=r.writeProtocol===1;cloudUrl=r.sheetUrl||'';localSave();globalStatus();
 }catch(e){if(generation!==engineGeneration)return;ready=false;status('Google 暫時未連接，可先寫草稿；稍後再按重新讀取雲端',true);}
 finally{if(generation===engineGeneration){loading=false;updateSaveUI();updateProgress();}}
}
function go(day){reviewMode=false;state.day=day;localSave();render();document.querySelector('.dayhead')?.scrollIntoView?.({block:'start',behavior:'smooth'});refreshCloud();}
function review(){reviewMode=true;render();window.scrollTo({top:0,behavior:'smooth'});refreshCloud();}
function change(key,value){state.updated=new Date().toISOString();pending[key]=value;dirty.add(key);for(const scope of Object.keys(scopeErrors))if(scopeKeys(scope).includes(key))delete scopeErrors[scope];localSave();if(IS_CLOUD)globalStatus();else status(storageOK?'已保存在此瀏覽器':'本機保存失敗，請備份',!storageOK);updateSaveUI();updateProgress();}
function entries(){const r={};for(let k in state.answers)r['a:'+k]=state.answers[k];for(let k in state.completed)r['c:'+k]=state.completed[k];for(let k in state.notes)r['n:'+k]=state.notes[k];return r;}
function showComparison(scope,keys,remote,versions={}){const display=v=>v===null?'（尚無答案）':v===true?'已想過這題':v===false?'尚未勾選':v||'（空白）';dialog('選擇要保存的內容', '<p>這一題有兩份不同內容。請比較後選擇；其他題不會改動。</p>'+keys.map(k=>'<h3>'+esc(k.startsWith('c:')?'完成標記':'第 '+k.slice(2)+' 題／筆記')+'</h3><p>目前這頁的草稿</p><div class="comparebox">'+esc(display(pending[k]))+'</div><p>雲端已保存的內容</p><div class="comparebox">'+esc(display(valueAt(remote,k)))+'</div>').join('')+'<div class="toolbar"><button class="btn primary" id="keepDraft">保存我的草稿</button><button class="btn" id="useCloud">使用雲端內容</button></div><p class="small">也可以關閉視窗繼續修改，兩份內容都會保留。</p>');$('#keepDraft').onclick=()=>{for(const k of keys){base[k]=valueAt(remote,k);baseVersions[k]=versions[k]||'';delete conflicts[k];}localSave();$('#infoDialog').close();saveScope(scope);};$('#useCloud').onclick=()=>{for(const k of keys){const v=valueAt(remote,k);setEntry(k,v);base[k]=v;baseVersions[k]=versions[k]||'';delete pending[k];delete conflicts[k];}localSave();$('#infoDialog').close();render();globalStatus();};}
async function saveScope(scope){
 if(READ_ONLY)return;if(!IS_CLOUD){if(localSave())toast('已保存在此瀏覽器');return;}if(saving||loading)return;
 const generation=engineGeneration,keys=scopeKeys(scope);saving=true;savingScope=scope;delete scopeErrors[scope];updateSaveUI();
 try{
  status('正在核對並儲存這一題…');
  // Older deployments retain their pre-read path. New deployments validate
  // base revisions and read back under the server lock, in one round trip.
  if(!ready||!verifiedWrites||keys.some(k=>conflicts[k])){
   const latest=await rpc('getStudyState',LESSON.id);if(!latest?.ok)throw Error('無法讀取雲端');
   ready=true;verifiedWrites=latest.writeProtocol===1;const remote=latest.values||{},versions=latest.versions||{};mergeRemote(remote,versions);
   const different=keys.filter(k=>Object.prototype.hasOwnProperty.call(pending,k)&&(valueAt(remote,k)!==valueAt(base,k)||(versions[k]||'')!==(baseVersions[k]||'')));
   if(different.length){showComparison(scope,different,remote,versions);return;}
  }
  const changed=keys.filter(k=>Object.prototype.hasOwnProperty.call(pending,k));if(!changed.length){globalStatus();return;}
  const sent={},expected={};for(const k of changed){sent[k]=pending[k];expected[k]=baseVersions[k]||'';}
  const r=await rpc('saveStudyChanges',{lesson:LESSON.id,scope,changes:sent,expectedVersions:expected});
  if(!r?.ok){
   if(r?.error==='CONFLICT'){
    const fresh=await rpc('getStudyState',LESSON.id);
    if(fresh?.ok){const remote=fresh.values||{},versions=fresh.versions||{};mergeRemote(remote,versions);const different=changed.filter(k=>Object.prototype.hasOwnProperty.call(pending,k)&&(valueAt(remote,k)!==valueAt(base,k)||(versions[k]||'')!==(baseVersions[k]||'')));if(different.length){showComparison(scope,different,remote,versions);return;}}
   }
   throw Error('雲端剛有更新，請再按儲存來比較');
  }
  let verified;
  if(r.verified===true){
   if(!r.verifiedValues||!r.versions||changed.some(k=>!Object.prototype.hasOwnProperty.call(r.verifiedValues,k)||r.verifiedValues[k]!==sent[k]||typeof r.versions[k]!=='string'||!/^[a-f0-9]{64}$/.test(r.versions[k])))throw Error('儲存核對回應不完整');
   verified={ok:true,values:r.verifiedValues,versions:r.versions};
  }else{
   if(Object.prototype.hasOwnProperty.call(r,'verified'))throw Error('儲存核對尚未成功');
   verified=await rpc('getStudyState',LESSON.id);
  }
  if(!verified?.ok||changed.some(k=>valueAt(verified.values||{},k)!==sent[k])||!Number.isFinite(Date.parse(r.savedAt)))throw Error('儲存後讀取確認未完成');
  for(const k of changed){base[k]=sent[k];baseVersions[k]=verified.versions?.[k]||'';if(pending[k]===sent[k]){delete pending[k];delete conflicts[k];dirty.delete(k);}}
  scopeTimes[scope]=new Date(r.savedAt).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'});localSave();const newer=keys.some(k=>Object.prototype.hasOwnProperty.call(pending,k));
  status(newer?'先前送出的版本已保存；後來修改的草稿尚未保存':'這一題已存到雲端，並讀回確認');toast(newer?'較新的草稿仍待保存':'已儲存這一題');
 }catch(e){if(generation!==engineGeneration)return;scopeErrors[scope]=e.code==='NOTES_PERMISSION_REQUIRED'?'管理者尚未完成 Google 寫入授權；草稿保留，請稍後再試。':'尚未確認 Google 保存結果，請保留草稿，稍後手動重新讀取再試。';status(scopeErrors[scope],true);}
 finally{if(generation===engineGeneration){saving=false;savingScope='';localSave();updateSaveUI();updateProgress();}}
}
function backup(){const blob=new Blob([JSON.stringify({format:'bsf-study-backup-v1',lesson:LESSON.id,exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=LESSON.title+'答案-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('已下載備份檔');}
$('#backup').onclick=backup;$('#restore').onclick=()=>$('#importFile').click();$('#importFile').onchange=async e=>{let file=e.target.files[0];if(!file)return;try{if(file.size>3000000)throw Error('檔案過大');let data=JSON.parse(await file.text());if(data.format!=='bsf-study-backup-v1'||data.lesson!==LESSON.id)throw Error('這個備份屬於其他課程，請先切換到對應課程再匯入');let incoming=normalize(data.state);let changes=0;for(let id of ids)if(incoming.answers[id]&&!state.answers[id]){state.answers[id]=incoming.answers[id];change('a:'+id,incoming.answers[id]);changes++;}for(let d of LESSON.days)if(incoming.notes[d.id]&&!state.notes[d.id]){state.notes[d.id]=incoming.notes[d.id];change('n:'+d.id,incoming.notes[d.id]);changes++;}for(let q of allQ)if(incoming.completed[q.id]&&!state.completed[q.id]){state.completed[q.id]=true;change('c:'+q.id,true);}localSave();render();toast('已補入 '+changes+' 筆空白答案；既有內容未覆蓋。');}catch(err){dialog('無法匯入','<p>'+esc(err.message)+'</p>');}e.target.value='';};$('#review').onclick=review;$('#fontToggle').onclick=()=>preserveNotesPosition(()=>{zoom=!zoom;document.body.classList.toggle('bigfont',zoom);$('#fontToggle').setAttribute('aria-pressed',zoom);$('#fontToggle').textContent=zoom?'恢復字級':'放大文字';});$('#layoutToggle').onclick=()=>preserveNotesPosition(()=>{stacked=!stacked;$('#layoutToggle').textContent=stacked?'改為左右對照':'改為上下對照';$('#layoutToggle').setAttribute('aria-pressed',stacked);document.querySelectorAll('.qbody,.reading,.scripture-text,.notes-parallel').forEach(e=>e.classList.toggle('stacked',stacked));});$('#closeDialog').onclick=()=>$('#infoDialog').close();
globalEvent(window,'beforeunload',e=>{if(IS_CLOUD&&Object.keys(pending).length){e.preventDefault();e.returnValue='';}});
$('#reloadCloud').onclick=()=>refreshCloud();
function loadCourseLocal(c){LESSON=c;KEY='bsf-study:'+c.id;allQ=c.days.flatMap(d=>d.questions);ids=new Set(allQ.flatMap(q=>q.parts.map(p=>p.id)));dirty=new Set();state={day:1,answers:{},completed:{},notes:{},updated:''};base={};pending={};baseVersions={};scopeTimes={};scopeErrors={};conflicts={};reviewMode=false;ready=!IS_CLOUD;verifiedWrites=false;storageOK=true;if(READ_ONLY)return;try{const raw=localStorage.getItem(KEY);if(raw){const saved=JSON.parse(raw);if(LESSON.days.some(d=>d.id===+saved.day))state.day=+saved.day;const allowed=new Set([...ids].map(id=>'a:'+id).concat(allQ.map(q=>'c:'+q.id),c.days.map(d=>'n:'+d.id)));if(saved.format==='bsf-draft-v2'){for(const k of Object.keys(saved._pending||{}))if(allowed.has(k)&&((k.startsWith('c:')&&typeof saved._pending[k]==='boolean')||(!k.startsWith('c:')&&typeof saved._pending[k]==='string'&&saved._pending[k].length<=30000))){pending[k]=saved._pending[k];base[k]=valueAt(saved._base||{},k);baseVersions[k]=saved._versions?.[k]||'';setEntry(k,pending[k]);}}else if(validState(saved)){state=normalize(saved);for(const k of Object.keys(saved._pending||{}))if(allowed.has(k)){pending[k]=saved._pending[k];base[k]=valueAt(saved._base||{},k);}const values=entries();for(const k in values)if(!Object.prototype.hasOwnProperty.call(base,k)&&!Object.prototype.hasOwnProperty.call(pending,k)&&values[k])pending[k]=values[k];}}}catch(e){storageOK=false;status('草稿無法讀取，請保留瀏覽器並匯入備份',true);}}
function renderCourseHeader(){$('#heroTitle').textContent=LESSON.title;$('#heroTopic').textContent=LESSON.topic+' / '+LESSON.topicEn;$('#heroPassage').textContent=LESSON.passage?zhRef(LESSON.passage)+' · '+LESSON.passage:'';$('#heroMeeting').textContent=LESSON.series?LESSON.year:LESSON.meeting?'小組討論 '+LESSON.meeting.replaceAll('-','/'):'討論日期待確認';$('#courseSelect').innerHTML=COURSE_META.map(c=>'<option value="'+c.id+'" '+(c.available===false?'disabled':'')+' '+(c.id===LESSON.id?'selected':'')+'>L'+String(c.number).padStart(2,'0')+' · '+esc(c.topic)+(c.series?'':' · '+(c.meeting||'日期待確認'))+'</option>').join('');$('#resources').innerHTML=sourceLinks(LESSON.resources||[],LESSON.number)+(LESSON.folderUrl?'<a href="'+esc(LESSON.folderUrl)+'" target="_blank" rel="noopener">資料夾・本課 Google Drive</a>':'');document.title='同行｜'+LESSON.title;}
function reviewResources(d){if(d.id!==1)return '<div class="referencebar small">今天未另列經文出處，請對照原始教材研讀。</div>';const rs=(LESSON.number===0&&LESSON.series?LESSON.resources:LESSON.previousResources||[]).filter(r=>r.kind==='講課'||r.kind==='原始教材');const label=LESSON.number===0?'本課導論教材':'上一課 L'+String(LESSON.number-1).padStart(2,'0')+' · 經文釋義與講課';return '<div class="referencebar"><h3>'+label+'</h3><p class="small">先讀文字講義；音檔可另外開啟回聽。</p><div class="notes-links">'+sourceLinks(rs,Math.max(0,LESSON.number-1))+'</div>'+'</div>';}
async function selectCourse(id){if(saving||loading)return;localSave();if(!IS_CLOUD){loadCourseLocal(LOCAL_COURSES[id]);render();return;}loading=true;updateSaveUI();status('正在開啟課程與雲端答案…');try{const r=await rpc('getStudyState',id);if(!r||!r.ok||!r.lessonData)throw Error('課程載入失敗');loadCourseLocal(r.lessonData);if(r.lessonData){LESSON=r.lessonData;allQ=LESSON.days.flatMap(d=>d.questions);ids=new Set(allQ.flatMap(q=>q.parts.map(p=>p.id)));}mergeRemote(r.values||{},r.versions||{});ready=true;cloudUrl=r.sheetUrl||'';localSave();render();globalStatus();window.scrollTo({top:0,behavior:'smooth'});}catch(e){status('課程暫時無法開啟，原答案保留，請重試',true);$('#courseSelect').value=LESSON.id;}finally{loading=false;updateSaveUI();}}
$('#courseSelect').onchange=e=>selectCourse(e.target.value);
async function init(initialStudyState){loadCourseLocal(LESSON);if(READ_ONLY){$('#modeBadge').textContent='私人課程 · 唯讀';for(const id of ['localWarning','reloadCloud','backup','restore'])$('#'+id).hidden=true;render();status('已從私人 Google Drive 讀取；此版未開放筆記保存');return;}for(const id of ['backup','restore'])$('#'+id).hidden=false;$('#modeBadge').textContent=IS_CLOUD?'Google 筆記':'本機開發預覽';$('#localWarning').hidden=!!IS_CLOUD;$('#reloadCloud').hidden=!IS_CLOUD;render();if(IS_CLOUD)await refreshCloud(initialStudyState);else status(storageOK?'已準備好 · 保存在此瀏覽器':'無法使用本機保存，請先備份',!storageOK);}
globalEvent(document,'toggle',e=>{const panel=e.target;if(!(panel instanceof HTMLDetailsElement)||!panel.classList.contains('scripture-panel'))return;if(panel.open&&!panel.dataset.rendered){panel.querySelector('.scripture-body').innerHTML=scriptureHTML(panel.dataset.reference);panel.dataset.rendered='true';}},true);
function closeScripture(panel){if(!panel)return;panel.open=false;panel.querySelector('summary').focus();}
globalEvent(document,'click',e=>{if(e.target.closest('.scripture-retry'))retryScripture(e.target.closest('.scripture-panel'));if(e.target.closest('.scripture-close'))closeScripture(e.target.closest('.scripture-panel'));});
globalEvent(document,'keydown',e=>{if(e.key==='Escape'&&e.target.closest('.scripture-scroll')){e.preventDefault();closeScripture(e.target.closest('.scripture-panel'));}});
globalEvent(document,'toggle',e=>{const panel=e.target;if(!(panel instanceof HTMLDetailsElement)||!panel.classList.contains('notes-panel'))return;if(panel.open&&!panel.dataset.rendered){panel.querySelector('.notes-body').innerHTML=notesHTML(panel.dataset.notesQuestion);panel.dataset.rendered='true';}},true);
globalEvent(document,'click',e=>{if(e.target.closest('.notes-retry'))retryNotes(e.target.closest('.notes-panel'));if(e.target.closest('.notes-close')){const panel=e.target.closest('.notes-panel');panel.open=false;panel.querySelector('summary').focus();}});
globalEvent(document,'click',e=>{const button=e.target.closest('[data-notes-step]');if(button){const excerpt=button.closest('.notes-excerpt');scrollNotesPair(excerpt,notesPairIndex(excerpt)+Number(button.dataset.notesStep));}});
globalEvent(document,'scroll',e=>{if(e.target.classList?.contains('notes-body'))e.target.querySelectorAll('.notes-excerpt[open]').forEach(updateNotesPairNav);},true);
globalEvent(window,'resize',()=>document.querySelectorAll('.notes-panel[open] .notes-excerpt[open]').forEach(updateNotesPairNav));
globalEvent(document,'toggle',e=>{if(e.target.classList?.contains('notes-excerpt')&&e.target.open)updateNotesPairNav(e.target);},true);

globalEvent(document,'click',e=>{
 const start=e.target.closest('[data-notes-audio-lesson]');if(start)openNotesAudio(start);
 if(e.target.closest('.notes-audio-close'))stopNotesAudio(true);
 if(e.target.closest('.notes-audio-retry')&&notesAudio)openNotesAudio(notesAudio.button);
 const expand=e.target.closest('.notes-audio-expand');if(expand){const player=expand.closest('.notes-audio-player'),on=player.classList.toggle('expanded');expand.setAttribute('aria-expanded',String(on));expand.textContent=on?'縮小播放器':'放大播放器';}
});
globalEvent(document,'toggle',e=>{if(notesAudio&&!e.target.open&&e.target.contains?.(notesAudio.slot))stopNotesAudio();},true);
globalEvent(window,'pagehide',()=>stopNotesAudio());

// Default the overview to compact on phones without changing answer or draft state.
const overview=$('#lessonOverview');if(overview)overview.open=!window.matchMedia?.('(max-width:900px)').matches;
window.BSFStudy={async open(c,preview,options={}){installGlobalEvents();if(saving)throw Error('正在保存，請稍後再切換課次');if(LESSON.id===c.id&&!READ_ONLY&&!options.readOnly&&IS_CLOUD===!preview){loading=false;LESSON.scriptureReadings=c.scriptureReadings;LESSON.notesReferences=c.notesReferences;COURSE_META=options.catalog||COURSE_META;render();if(IS_CLOUD)await refreshCloud(options.initialStudyState);return;}if(KEY&&!READ_ONLY&&!localSave())throw Error('無法保留此課草稿，請先備份再切課');engineGeneration++;saving=false;loading=false;READ_ONLY=options.readOnly===true;IS_CLOUD=!preview;LESSON=c;COURSE_META=options.catalog||[c];LOCAL_COURSES={[c.id]:c};SCRIPTURE_ANCHORS=c.scriptureAnchors||{};await init(options.initialStudyState);},stopAudio:stopNotesAudio,isBusy(){return saving||loading;},setNavigationLoading(value,message){loading=value;updateSaveUI();if(message){status(message,true);if($('#courseSelect'))$('#courseSelect').value=LESSON.id;}},close(){stopNotesAudio();removeGlobalEvents();if(!READ_ONLY&&KEY)localSave();engineGeneration++;saving=false;loading=false;LESSON={id:'',days:[]};LOCAL_COURSES={};COURSE_META=[];SCRIPTURE_ANCHORS={};allQ=[];ids=new Set();state={day:1,answers:{},completed:{},notes:{}};pending={};base={};baseVersions={};verifiedWrites=false;KEY='';},backup,clearDraft(){if(KEY)localStorage.removeItem(KEY);pending={};base={};baseVersions={};},hasDraft(){return Object.keys(pending).length>0;}};

})();
