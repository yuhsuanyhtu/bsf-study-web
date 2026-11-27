import {api,request,setCredential,clearCredential,signOut} from './transport.js';
const $=s=>document.querySelector(s),config=window.BSF_CONFIG||{};
let preview=false,lesson,epoch=0,expiryTimer;
const show=(view)=>{for(const name of ['loginView','coursesView'])$('#'+name).hidden=name!==view;$('#portal').hidden=false;$('#studyView').hidden=true;};
function reset(){epoch++;clearTimeout(expiryTimer);clearCredential();window.BSFStudy?.close();lesson=null;preview=false;$('#studyView').replaceChildren();$('#lessonCards').replaceChildren();$('#signOut').hidden=true;$('#identity').textContent='私人研經筆記';show('loginView');document.title='BSF 私人研經筆記';}
$('#brand').onclick=e=>{e.preventDefault();show(lesson?'coursesView':'loginView');};
$('#signOut').onclick=async()=>{const done=signOut();reset();$('#loginHelp').textContent='已登出，私人課程已從頁面清除。';if(window.google)google.accounts.id.disableAutoSelect();if(!await done)$('#loginHelp').textContent='此裝置已登出；Google 未確認撤銷連線，伺服器連線最長 15 分鐘後失效。';await prepareSignIn();};
function showCourses(){
 $('#signOut').hidden=false;show('coursesView');$('#lessonCards').replaceChildren();
 const button=document.createElement('button');button.className='lesson-card';
 for(const [tag,text] of [['span','L11 · 唯讀驗證版'],['h3',lesson.topic],['small',lesson.topicEn],['small','第十一課 · '+(lesson.meeting||'日期待確認')]]){const el=document.createElement(tag);el.textContent=text;button.append(el);}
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
  $('#portal').hidden=true;$('#studyView').hidden=false;await window.BSFStudy.open(lesson,preview,{readOnly:!preview});$('#portalStatus').textContent='';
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
  const challenge=await request('challenge');if(start!==epoch)return;
  google.accounts.id.initialize({client_id:config.googleClientId,nonce:challenge.nonce,auto_select:false,callback:async({credential})=>{
   const attempt=epoch;$('#loginHelp').textContent='正在驗證登入並取得私人課程…';
   try{
    const session=await request('signIn',{credential});if(attempt!==epoch)return;
    setCredential(session.session,session.expiresAt);
    const r=await api('openCourse','romans-2026-2027-11');if(attempt!==epoch)return;
    lesson=r.lessonData;preview=false;$('#identity').textContent=session.email;showCourses();
    expiryTimer=setTimeout(()=>{reset();$('#loginHelp').textContent='登入已到期，請重新登入；舊版筆記未受影響。';prepareSignIn();},Math.max(0,session.expiresAt-Date.now()));
   }catch(e){if(attempt!==epoch)return;clearCredential();$('#loginHelp').textContent=e.message;retry.hidden=false;}
  }});
  google.accounts.id.renderButton($('#googleSignIn'),{theme:'outline',size:'large',text:'signin_with',locale:'zh_TW'});
  $('#loginHelp').textContent='請選擇已允許的 Google 帳號。此版只讀取課程，不寫入筆記。';
 }catch(e){if(start!==epoch)return;$('#loginHelp').textContent=e.message;retry.hidden=false;}
}
if(config.googleClientId){
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=prepareSignIn;
 script.onerror=()=>{$('#loginHelp').textContent='Google 登入暫時無法載入，請重新整理頁面再試。';};document.head.append(script);
}
