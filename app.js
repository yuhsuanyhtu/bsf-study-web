import {api,request,setCredential,clearCredential,signOut} from './transport.js';
const $=s=>document.querySelector(s),config=window.BSF_CONFIG||{};
if(config.notesEnabled)$('#welcomeDescription').textContent='第十一課中英文一起讀，逐題寫下領受。按「儲存答案」才會存入 Google；尚未保存的草稿留在這台裝置。';
let preview=false,lesson,epoch=0,expiryTimer;
const show=(view)=>{for(const name of ['loginView','coursesView'])$('#'+name).hidden=name!==view;$('#portal').hidden=false;$('#studyView').hidden=true;};
function reset(){document.querySelector('#logoutDialog')?.remove();epoch++;clearTimeout(expiryTimer);clearCredential();window.BSFStudy?.close();lesson=null;preview=false;$('#studyView').replaceChildren();$('#lessonCards').replaceChildren();$('#signOut').hidden=true;$('#identity').textContent='私人研經筆記';show('loginView');document.title='BSF 私人研經筆記';}
$('#brand').onclick=e=>{e.preventDefault();show(lesson?'coursesView':'loginView');};
async function logout(){const done=signOut();reset();$('#loginHelp').textContent='已登出，私人課程已從頁面清除。';if(window.google)google.accounts.id.disableAutoSelect();if(!await done)$('#loginHelp').textContent='此裝置已登出；Google 未確認撤銷連線，伺服器連線最長 15 分鐘後失效。';await prepareSignIn();}
$('#signOut').onclick=()=>{
 const study=window.BSFStudy;if(!study?.hasDraft()){logout();return;}
 const dialog=document.createElement('dialog');dialog.id='logoutDialog';dialog.setAttribute('aria-labelledby','logoutTitle');
 const title=document.createElement('h2');title.id='logoutTitle';title.textContent='離開前，處理這台裝置的草稿';
 const text=document.createElement('p');text.textContent='未保存的內容仍在這台裝置。保留後，下一次登入可繼續；共用電腦請先備份再清除。';dialog.append(title,text);
 const buttons=[['保留草稿並登出',()=>logout()],['下載備份後登出',()=>{study.backup();return logout();}],['清除本機草稿並登出',()=>{try{study.clearDraft();return logout();}catch{text.textContent='無法清除本機草稿，請先備份並檢查瀏覽器。';return false;}}],['取消',()=>{}]];
 for(const [label,action] of buttons){const button=document.createElement('button');button.textContent=label;button.className='secondary';button.onclick=()=>{if(action()===false)return;dialog.close();dialog.remove();};dialog.append(button);}
 dialog.addEventListener('cancel',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
};
function showCourses(){
 $('#signOut').hidden=false;show('coursesView');$('#lessonCards').replaceChildren();
 const button=document.createElement('button');button.className='lesson-card';
 for(const [tag,text] of [['span',config.notesEnabled?'L11 · 私人研經筆記':'L11 · 唯讀驗證版'],['h3',lesson.topic],['small',lesson.topicEn],['small','第十一課 · '+(lesson.meeting||'日期待確認')]]){const el=document.createElement(tag);el.textContent=text;button.append(el);}
 button.onclick=openStudy;$('#lessonCards').append(button);$('#resumeLabel').textContent='開啟第十一課';
}
async function openStudy(){
 const start=epoch;
 try{
  $('#portalStatus').textContent='正在讀取第十一課…';
  if(!preview){const r=await api('openCourse','romans-2026-2027-11');if(start!==epoch)return;lesson=r.lessonData;}
  if(!$('#studyView').children.length){
   const response=await fetch('study-shell.html');if(!response.ok)throw Error();const html=await response.text();if(start!==epoch)return;
   $('#studyView').innerHTML='<div class="study-back"><button id="backCourses">回到我的課程</button></div>'+html;
   const script=document.createElement('script');script.src='study-core.js';await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.body.append(script);});if(start!==epoch){window.BSFStudy?.close();return;}
   $('#backCourses').onclick=()=>show('coursesView');
  }
  $('#portal').hidden=true;$('#studyView').hidden=false;await window.BSFStudy.open(lesson,preview,{readOnly:!preview&&!config.notesEnabled});$('#portalStatus').textContent='';
 }catch(e){if(start!==epoch)return;$('#portalStatus').textContent=e.message||'尚未開啟研經頁，請稍後再試。';}
}
$('#continueStudy').onclick=openStudy;$('#openRomans').onclick=()=>{$('#lessonList').hidden=!$('#lessonList').hidden;};
window.bsfApi=(method,arg)=>api(method,arg);
if(config.localPreview&&['localhost','127.0.0.1'].includes(location.hostname)){
 $('#previewEntry').hidden=false;
 $('#openPreview').onclick=async()=>{try{const r=await fetch('local-preview.json',{cache:'no-store'});if(!r.ok)throw Error();lesson=await r.json();preview=true;$('#identity').textContent='本機預覽 · 未連接 Google';showCourses();}catch{$('#loginHelp').textContent='本機課程尚未準備好，請確認私人資料檔。';}};
}
const retry=document.createElement('button');retry.className='secondary';retry.textContent='重新連接 Google 登入';retry.hidden=true;retry.onclick=prepareSignIn;$('#googleSignIn').after(retry);
async function prepareSignIn(){
 if(!config.googleClientId||!window.google)return;
 const start=epoch;retry.hidden=true;$('#googleSignIn').replaceChildren();$('#loginHelp').textContent='正在準備 Google 登入…';
 try{
  const challenge=await request('challenge');if(start!==epoch)return;let submitted=false;
  google.accounts.id.initialize({client_id:config.googleClientId,nonce:challenge.nonce,auto_select:false,callback:async({credential})=>{
   if(submitted||start!==epoch)return;submitted=true;
   const attempt=epoch;$('#loginHelp').textContent='正在驗證登入並取得私人課程…';
   try{
    const session=await request('signIn',{credential});if(attempt!==epoch)return;
    setCredential(session.session,session.expiresAt);
    const r=await api('openCourse','romans-2026-2027-11');if(attempt!==epoch)return;
    lesson=r.lessonData;preview=false;$('#identity').textContent=session.email;showCourses();
    expiryTimer=setTimeout(()=>{reset();$('#loginHelp').textContent='登入已到期，請重新登入；本機未存草稿已保留，重新登入後可繼續。';prepareSignIn();},Math.max(0,session.expiresAt-Date.now()));
   }catch(e){if(attempt!==epoch)return;clearCredential();$('#loginHelp').textContent=e.message;retry.hidden=false;}
  }});
  google.accounts.id.renderButton($('#googleSignIn'),{theme:'outline',size:'large',text:'signin_with',locale:'zh_TW'});
  $('#loginHelp').textContent='請選擇已允許的 Google 帳號。'+(config.notesEnabled?'筆記僅在你按下儲存時寫入 Google。':'此版只讀取課程，不寫入筆記。');
 }catch(e){if(start!==epoch)return;$('#loginHelp').textContent=e.message;retry.hidden=false;}
}
if(config.googleClientId){
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=prepareSignIn;
 script.onerror=()=>{$('#loginHelp').textContent='Google 登入暫時無法載入，請重新整理頁面再試。';};document.head.append(script);
}
