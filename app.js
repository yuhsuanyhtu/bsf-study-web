import {weeklyCourse,requestedCourse} from './course-schedule.js?v=c75dc9d9adf0';
import {mountLectureReader,parseLectureRoute,lectureRoute} from './lecture-reader.js?v=8ba4bdc6d988';
import {api,request,setCredential,clearCredential,signOut,setSessionRestorer,restoreSession,credentialExpiry,setAuthFailureHandler} from './transport.js?v=aa8f9b8269a9';
import {indexedDeviceStore,createDeviceManager} from './device-auth.js?v=5461e1ed7f20';
import {installInputViewport} from './input-viewport.js?v=bfb355f4af94';
const $=s=>document.querySelector(s),config=window.BSF_CONFIG||{};
if(config.notesEnabled)$('#welcomeDescription').textContent='對照中英文讀經，逐題記下你的想法與領受。';
let preview=false,lesson,courses=[],features={},epoch=0,expiryTimer,changing=false,signInAttempt=0,googleLoading,restoreReading=false;
let lectureDialog,lectureReader,lectureOpener;
let weekly={course:null,reason:'no-upcoming'},entryOpened=false,restoreLessonId='';
function closeLecture(clearRoute=true){
 const hadReader=!!lectureReader;lectureReader?.destroy();lectureReader=null;window.BSFLectureReader=null;lectureDialog?.close();lectureDialog?.remove();lectureDialog=null;
 if(clearRoute&&hadReader&&parseLectureRoute(location.hash))history.replaceState(null,'',location.pathname+location.search);
 if(lectureOpener?.isConnected)lectureOpener.focus({preventScroll:true});lectureOpener=null;
}
async function openLecture(courseId,language,sourceId){
 if(preview||!lesson||!courses.some(c=>c.id===courseId&&c.available!==false))return;
 closeLecture(false);window.BSFStudy?.stopAudio?.();lectureOpener=document.activeElement;
 const dialog=document.createElement('dialog');dialog.id='lectureDialog';dialog.className='lecture-dialog';dialog.setAttribute('aria-label','講課文字與原音');
 lectureDialog=dialog;document.body.append(dialog);
 lectureReader=mountLectureReader(dialog,{load:async({courseId,language})=>{const r=await api('getLectureTranscript',{courseId,language});return r.transcript;},onClose:()=>closeLecture(),onRoute:(courseId,language)=>history.replaceState(null,'',lectureRoute(courseId,language)),onPlayerOpen:()=>window.BSFStudy?.stopAudio?.()});
 window.BSFLectureReader=lectureReader;dialog.addEventListener('cancel',event=>{event.preventDefault();closeLecture();});dialog.showModal();
 history.replaceState(null,'',lectureRoute(courseId,language));await lectureReader.open(courseId,language,{sourceId});
}
function openLectureRoute(){const target=parseLectureRoute(location.hash);if(target&&lesson)openLecture(target.courseId,target.language);}
document.addEventListener('click',e=>{const button=e.target.closest?.('[data-lecture-course]');if(button)openLecture(button.dataset.lectureCourse,button.dataset.lectureLanguage,button.dataset.lectureSource);});
window.addEventListener('hashchange',()=>{if(parseLectureRoute(location.hash))openLectureRoute();else closeLecture(false);});
window.addEventListener('pagehide',()=>lectureReader?.stopPlayback());
const AUTO_PAUSE_KEY='bsf-auto-signin-paused';
let automaticAttempted=false,automaticPause='',logoutCleanup=Promise.resolve(true);
function pauseReason(){try{return automaticPause||localStorage.getItem(AUTO_PAUSE_KEY)||'';}catch{return automaticPause||'storage-unavailable';}}
function pauseAutomatic(reason){automaticPause=reason;try{localStorage.setItem(AUTO_PAUSE_KEY,reason);}catch{}}
function enableAutomatic(){automaticPause='';try{localStorage.removeItem(AUTO_PAUSE_KEY);}catch{}}
function cancelGooglePrompt(){try{window.google?.accounts.id.cancel();}catch{}}
const devices=createDeviceManager({store:indexedDeviceStore(config.googleClientId+'|'+config.bridgeUrl),request,clientId:config.googleClientId});
const show=(view)=>{for(const name of ['loginView','coursesView'])$('#'+name).hidden=name!==view;$('#portal').hidden=false;$('#studyView').hidden=true;};
function reset(){closeLecture(false);cancelGooglePrompt();document.querySelector('#logoutDialog')?.remove();epoch++;clearTimeout(expiryTimer);setSessionRestorer(null);clearCredential();window.BSFStudy?.close();lesson=null;courses=[];features={};entryOpened=false;changing=false;preview=false;$('#studyView').replaceChildren();$('#lessonCards').replaceChildren();$('#studyYears').replaceChildren();$('#signOut').hidden=true;$('#identity').textContent='私人研經筆記';$('#portalStatus').textContent='';show('loginView');document.title='BSF 私人研經筆記';}
$('#brand').onclick=e=>{e.preventDefault();if(lesson)showCourses();else show('loginView');};
async function logout(){
 pauseAutomatic('signed-out');signInAttempt++;setSessionRestorer(null);devices.cancel();const remote=signOut();
 const forgotten=logoutCleanup=devices.forget().catch(()=>false);reset();restoreReading=false;
 try{localStorage.setItem('bsf-device-signout',String(Date.now()));}catch{}
 $('#loginHelp').textContent='已登出，已解除這台裝置的自動登入。';
 if(window.google)google.accounts.id.disableAutoSelect();
 const ok=await forgotten;await remote;
 await prepareSignIn();if(!ok)$('#loginHelp').textContent='此裝置已登出；雲端撤銷尚未確認，連線恢復後會補送。';
}
$('#signOut').onclick=()=>{
 const study=window.BSFStudy;if(!study?.hasDraft()){logout();return;}
 const dialog=document.createElement('dialog');dialog.id='logoutDialog';dialog.setAttribute('aria-labelledby','logoutTitle');
 const title=document.createElement('h2');title.id='logoutTitle';title.textContent='離開前，處理這台裝置的草稿';
 const text=document.createElement('p');text.textContent='目前課次未保存的內容仍在這台裝置；其他課草稿也會保留。共用電腦請先備份，再清理各課草稿。';dialog.append(title,text);
 const buttons=[['保留草稿並登出',()=>logout()],['下載備份後登出',()=>{study.backup();return logout();}],['清除此課草稿並登出',()=>{try{study.clearDraft();return logout();}catch{text.textContent='無法清除本機草稿，請先備份並檢查瀏覽器。';return false;}}],['取消',()=>{}]];
 for(const [label,action] of buttons){const button=document.createElement('button');button.textContent=label;button.className='secondary';button.onclick=()=>{if(action()===false)return;dialog.close();dialog.remove();};dialog.append(button);}
 dialog.addEventListener('cancel',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
};
function showCourses(){
 closeLecture();window.BSFStudy?.stopAudio?.();
 $('#signOut').hidden=false;show('coursesView');$('#lessonCards').replaceChildren();
 const years=new Map();
 for(const c of courses)if(c.series&&!years.has(c.series))years.set(c.series,c);
 const buttons=new Map([['',$('#openRomans')]]);
 $('#studyYears').replaceChildren();
 for(const [key,meta] of years){
  const b=document.createElement('button');b.className='course-card';b.type='button';
  for(const [tag,val] of [['span',meta.year],['h2',meta.seriesZh],['p',meta.seriesEn],['b','查看課次 ›']]){
   const e=document.createElement(tag);e.textContent=val;b.append(e);
  }
  $('#studyYears').append(b);buttons.set(key,b);
 }
 $('#lessonList').hidden=true;
 let showing=lesson?.series||'';
 function showYear(key,focus){
  const selected=years.get(key);
  showing=key;
  $('#listTitle').textContent=(selected?selected.seriesZh+' '+selected.year:'羅馬書 2026–2027')+' · 選擇課次';
  $('#lessonCards').replaceChildren();
  for(const [k,b] of buttons)b.setAttribute('aria-expanded',String(k===key&&!$('#lessonList').hidden));
  for(const c of courses.filter(row=>(row.series||'')===key)){
  const button=document.createElement('button');button.className='lesson-card';button.disabled=c.available===false;
  const material=c.materials?(c.materials.zh?'中文 ✓':'缺中文')+' · '+(c.materials.en?'English ✓':'缺英文'):'中英文教材';
  for(const [tag,text] of [['span','L'+String(c.number).padStart(2,'0')+' · '+(c.year||'2026–2027')],['h3',c.topic],['small',c.topicEn],['small',c.series?(c.number?c.questionCount+' 題 / Questions':'導論與補充教材 / Introduction'):c.meeting||'日期待確認'],['small',material],['small',c.audioMissing||'']]){const el=document.createElement(tag);el.textContent=text;button.append(el);}
  button.onclick=()=>openStudy(c.id);$('#lessonCards').append(button);
 }
  if(focus)$('#listTitle').scrollIntoView?.({block:'start'});
 }
 for(const [key,b] of buttons)b.onclick=()=>{
  $('#lessonList').hidden=showing===key&&!$('#lessonList').hidden;
  showYear(key,!$('#lessonList').hidden);
 };
 showYear(showing,false);
 const target=weekly.course;
 $('#resumeTitle').textContent=target?.title||'選擇研讀課次';$('#resumeTopic').textContent=target?target.topic+' · '+target.topicEn:'依自己的進度，選一課開始。';
 $('#resumeLabel').textContent=target?'L'+String(target.number).padStart(2,'0')+' · 下次討論 '+target.meeting+(weekly.reason==='unavailable'?' · 教材尚未開放':''):weekly.reason==='ambiguous'?'同一討論日期有多個課次，請先選課。':'目前沒有已確認的下次討論日期，請自行選課。';
 $('#continueStudy').textContent=weekly.reason==='scheduled'?'研讀第 '+target.number+' 課':'查看課次';
 if(preview){$('#resumeTitle').textContent=lesson.title;$('#continueStudy').textContent='繼續研讀';}

}
async function openStudy(id=lesson?.id){
 if(changing||window.BSFStudy?.isBusy?.())return;
 const selected=courses.find(c=>c.id===id);if(!selected||selected.available===false)return;
 closeLecture();window.BSFStudy?.stopAudio?.();
 const start=epoch;changing=true;window.BSFStudy?.setNavigationLoading?.(true);
 try{
  $('#portalStatus').textContent='正在讀取課程…';let next=lesson;
  const needsShell=!$('#studyView').children.length;
  const [r,html]=await Promise.all([
   preview?null:api(features.openStudy===true?'openStudy':'openCourse',id),
   needsShell?fetch('study-shell.html?v=e0eb15a8178f').then(response=>{if(!response.ok)throw Error('課程介面未載入');return response.text();}):null
  ]);
  if(start!==epoch)return;
  if(!preview){next=r.lessonData;if(next?.id!==id)throw Error('課程資料不符，請重試');}
  if(needsShell){
   $('#studyView').innerHTML=html;
   const back=document.createElement('button');back.id='backCourses';back.className='btn study-back';back.textContent='我的課程';back.setAttribute('aria-label','回到我的課程');$('#courseSelect').before(back);
   $('#studyEngine')?.remove();const script=document.createElement('script');script.id='studyEngine';script.src='study-core.js?v=adca8db1c7a3';await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.body.append(script);});if(start!==epoch){window.BSFStudy?.close();return;}
   $('#backCourses').onclick=()=>showCourses();
  }
  $('#portal').hidden=true;$('#studyView').hidden=false;
  await window.BSFStudy.open(next,preview,{readOnly:!preview&&!config.notesEnabled,catalog:courses.filter(c=>c.series===next.series),initialStudyState:r?.studyState});if(start!==epoch)return;
  try{const pos=JSON.parse(localStorage.getItem('bsf-last-position')||'null');if(pos?.lesson===id)document.getElementById(pos.id)?.focus({preventScroll:false});}catch{}
  lesson=next;$('#studyScheduleNotice').textContent=next.series?next.seriesZh+' · '+next.year+' · '+next.seriesEn:weekly.course?(weekly.course.id===id?'本週研讀':'本週進度 L'+weekly.course.number)+' · 下次討論 '+weekly.course.meeting:'討論日期待確認 · 可自行選課';$('#courseSelect').onchange=e=>openStudy(e.target.value);$('#portalStatus').textContent='';
  try{localStorage.setItem('bsf-last-lesson',lesson.id);}catch{}
 }catch(e){if(start!==epoch)return;$('#portalStatus').textContent=e.message||'尚未開啟課程，原草稿保留';window.BSFStudy?.setNavigationLoading?.(false,e.message);}
 finally{if(start===epoch){changing=false;window.BSFStudy?.setNavigationLoading?.(false);}}
}
$('#continueStudy').onclick=()=>preview?openStudy():weekly.reason==='scheduled'?openStudy(weekly.course.id):($('#lessonList').hidden=false);
window.bsfApi=(method,arg)=>api(method,arg);
if(config.localPreview&&['localhost','127.0.0.1'].includes(location.hostname)){
 $('#previewEntry').hidden=false;
 $('#openPreview').onclick=async()=>{signInAttempt++;cancelGooglePrompt();try{const r=await fetch('local-preview.json',{cache:'no-store'});if(!r.ok)throw Error();lesson=await r.json();courses=[lesson];preview=true;$('#identity').textContent='本機預覽 · 未連接 Google';showCourses();}catch{$('#loginHelp').textContent='本機課程尚未準備好，請確認私人資料檔。';}};
}
const retry=document.createElement('button');retry.className='secondary';retry.textContent='重新連接';retry.hidden=true;$('#googleSignIn').after(retry);
function scheduleRenewal(){
 clearTimeout(expiryTimer);expiryTimer=setTimeout(async()=>{try{await restoreSession(true);scheduleRenewal();}catch(e){handleRestoreError(e);}},Math.max(1000,credentialExpiry()-Date.now()-60000));
}
function handleRestoreError(e){
 if(e.code==='UNAUTHORIZED'){if(!courses.length&&!$('#googleSignIn').hidden)return;restoreReading=!$('#studyView').hidden;restoreLessonId=lesson?.id||'';reset();prepareSignIn({automatic:true,message:'需要重新確認 Google 身分；原課程位置與草稿仍保留。'});}
 else if(e.message!=='CANCELLED')$('#portalStatus').textContent='暫時無法恢復連線，已載入的題目與草稿仍保留。';
}
async function loadCourses(session,attempt=epoch){
 const r=config.catalogEnabled&&Array.isArray(session.courses)&&session.courses.length?session:await api(config.catalogEnabled?'listCourses':'openCourse',config.catalogEnabled?undefined:'romans-2026-2027-11');if(attempt!==epoch)return;
 features=r.features||{};
 if(config.catalogEnabled){if(!Array.isArray(r.courses)||!r.courses.length)throw Error('課程列表未取得，請重新連接。');courses=r.courses;}else courses=[r.lessonData];
 weekly=weeklyCourse(courses);
 const explicit=requestedCourse(courses,location),lectureTarget=parseLectureRoute(location.hash);
 const restored=restoreReading&&courses.find(c=>c.id===restoreLessonId&&c.available!==false);
 lesson=restored||explicit.course||(weekly.reason==='scheduled'?weekly.course:null)||courses.find(c=>c.available!==false)||courses[0];
 if(!lesson)throw Error('尚無可用課程');
 preview=false;$('#identity').textContent=session.email;showCourses();retry.hidden=true;
 const shouldEnter=!entryOpened;entryOpened=true;
 if(restoreReading){restoreReading=false;if(restored)await openStudy(restored.id);else $('#portalStatus').textContent='原課程暫時無法開啟，草稿保留，請選擇課次。';}
 else if(shouldEnter&&!lectureTarget&&location.hash!=='#courses'){
  if(explicit.explicit){if(explicit.course)await openStudy(explicit.course.id);else{$('#lessonList').hidden=false;$('#portalStatus').textContent='指定課次目前無法開啟，請從列表選擇。';}}
  else if(weekly.reason==='scheduled')await openStudy(weekly.course.id);
  else $('#lessonList').hidden=false;
 }

 openLectureRoute();
}
async function acceptSession(session,attempt){
 if(attempt!==epoch)return;automaticAttempted=false;cancelGooglePrompt();setCredential(session.session,session.expiresAt);setSessionRestorer(()=>session.device?devices.resume(false,session.device.id):Promise.resolve(null));
 scheduleRenewal();$('#googleSignIn').hidden=true;$('#identity').textContent=session.email;$('#signOut').hidden=false;
 try{await loadCourses(session,attempt);}catch(e){if(attempt!==epoch)return;$('#loginHelp').textContent='已登入；課程暫時未能載入。請重新連接，無需再次選帳號。';retry.hidden=false;retry.onclick=async()=>{try{await loadCourses(session,attempt);}catch(error){$('#loginHelp').textContent=error.message;}};}
}
function loadGoogle(){
 if(window.google)return Promise.resolve();if(googleLoading)return googleLoading;
 googleLoading=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
  const timer=setTimeout(()=>{googleLoading=null;script.remove();reject(Error('Google 登入載入逾時，請重新連接。'));},15000);
  script.onload=()=>{clearTimeout(timer);resolve();};script.onerror=()=>{clearTimeout(timer);googleLoading=null;script.remove();reject(Error('Google 登入暫時無法載入，請重新連接。'));};document.head.append(script);
 });return googleLoading;
}
async function prepareSignIn({automatic=false,message}={}){
 if(!config.googleClientId)return;cancelGooglePrompt();const start=epoch,attempt=++signInAttempt;retry.hidden=true;$('#googleSignIn').hidden=false;$('#googleSignIn').replaceChildren();$('#loginHelp').textContent='正在準備 Google 登入…';
 try{
  const [challenge]=await Promise.all([request('challenge'),loadGoogle()]);if(start!==epoch||attempt!==signInAttempt)return;let submitted=false,manualChosen=false;
  const canAuto=automatic&&!automaticAttempted&&!pauseReason(),current=()=>start===epoch&&attempt===signInAttempt;
  google.accounts.id.initialize({client_id:config.googleClientId,nonce:challenge.nonce,auto_select:canAuto,itp_support:true,use_fedcm_for_button:true,button_auto_select:!pauseReason(),callback:async({credential})=>{
   if(submitted||!current()||pauseReason()&&!manualChosen)return;submitted=true;cancelGooglePrompt();$('#googleSignIn').hidden=true;
   $('#loginHelp').textContent='正在確認身分並進入課程…';
   try{
    if(!await logoutCleanup){logoutCleanup=devices.forget().catch(()=>false);if(!await logoutCleanup)throw Error('上次登出的雲端撤銷尚未確認，請重新連接後再登入。');}
    let device;try{if(challenge.deviceProtocol===1)device=await devices.prepare(challenge.nonce);}catch(e){if(e.message==='CANCELLED')return;if(e.code==='DEVICE_REVOKING')throw e;}
    if(!current())return;
    const session=await request('signIn',{credential,...(device?{device}:{})});if(!current()||pauseReason()&&!manualChosen)return;
    let remembered=false;try{remembered=await devices.accept(session);}catch{}
    if(device&&!remembered){const e=Error('其他分頁已改變登入狀態，請重新連接。');e.code='DEVICE_CHANGED';throw e;}
    if(!current())return;if(manualChosen)enableAutomatic();
    await acceptSession(session,start);
    if(!remembered)$('#portalStatus').textContent='已登入。這台裝置尚未啟用30天保持登入；下次會先嘗試 Google 自動登入。';
   }catch(e){if(!current())return;if(e.code==='UNAUTHORIZED')pauseAutomatic('manual-required');
    if(e.code==='DEVICE_CHANGED'){ $('#loginHelp').textContent=e.message;retry.hidden=false;retry.onclick=restoreOrSignIn; }
    else await prepareSignIn({message:e.code==='UNAUTHORIZED'?'這個 Google 帳號目前無法使用，請按按鈕選擇有權限的帳號。':e.message});
   }
  }});
  google.accounts.id.renderButton($('#googleSignIn'),{theme:'outline',size:'large',text:'continue_with',locale:'zh_TW',click_listener:()=>{if(!current()||submitted)return;manualChosen=true;}});
  $('#loginHelp').textContent=message||(pauseReason()==='signed-out'?'你已登出。需要使用時，按 Google 按鈕繼續。':'若 Google 允許，會直接進入課程；未自動進入時，請按 Google 按鈕繼續。');
  if(!canAuto){if(pauseReason()){try{google.accounts.id.disableAutoSelect();}catch{}}return;}
  automaticAttempted=true;
  try{google.accounts.id.prompt(notification=>{if(!current()||submitted)return;if(notification.isSkippedMoment?.()||notification.isDismissedMoment?.())$('#loginHelp').textContent='請按 Google 按鈕繼續；已登入的帳號通常不需要再輸入密碼。';});}
  catch{if(current()&&!submitted)$('#loginHelp').textContent='請按 Google 按鈕繼續。';}
 }catch(e){if(start!==epoch||attempt!==signInAttempt)return;$('#loginHelp').textContent=e.message;retry.hidden=false;retry.onclick=()=>prepareSignIn();}
}
async function restoreOrSignIn(){
 const attempt=epoch;retry.hidden=true;
 if(pauseReason()==='signed-out'){logoutCleanup=devices.forget().catch(()=>false);await prepareSignIn();return;}
 $('#loginHelp').textContent='正在恢復這台裝置的登入…';
 try{const session=await devices.resume(true);if(attempt!==epoch)return;if(session){await acceptSession(session,attempt);return;}}
 catch(e){if(attempt!==epoch)return;if(e.code!=='UNAUTHORIZED'&&e.message!=='DEVICE_STORAGE'){ $('#loginHelp').textContent='目前無法連線；這台裝置的登入記錄仍保留，請重新連接。';retry.hidden=false;retry.onclick=restoreOrSignIn;return;}}
 await prepareSignIn({automatic:true});
}
document.addEventListener('focusin',e=>{if(lesson&&e.target.matches?.('textarea[data-answer],textarea[data-note]')){try{localStorage.setItem('bsf-last-position',JSON.stringify({lesson:lesson.id,id:e.target.id}));}catch{}}});
window.addEventListener('storage',e=>{if(e.key==='bsf-device-signout'){pauseAutomatic('signed-out');signInAttempt++;setSessionRestorer(null);devices.cancel();reset();restoreReading=false;prepareSignIn();}});
window.addEventListener('online',()=>{
 if(pauseReason()==='signed-out'){restoreOrSignIn();return;}
 if(courses.length)restoreSession().then(scheduleRenewal).catch(handleRestoreError);
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&courses.length)restoreSession().then(scheduleRenewal).catch(handleRestoreError);});
setAuthFailureHandler(handleRestoreError);
if(config.googleClientId)restoreOrSignIn();

installInputViewport();
