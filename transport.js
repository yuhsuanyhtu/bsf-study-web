// Short-lived service session stays in memory, never in a URL or browser storage.
let credential='',expiresAt=0,generation=0,restorer=null,restoring=null,authFailureHandler=null;
const messages={LOGIN_EXPIRED:'登入頁已過期，請重新連接一次 Google。',DEVICE_LIMIT:'已記住的裝置數量已滿，請先登出不再使用的裝置。',NOTES_PERMISSION_REQUIRED:'管理者尚未完成 Google 試算表寫入授權；請保留草稿。',UNAUTHORIZED:'登入已失效或此帳號沒有使用權限，請重新登入。',FORBIDDEN:'這項操作目前未開放。',NOT_CONFIGURED:'Google 連線尚未設定完成。',BAD_REQUEST:'資料格式不符，尚未儲存。',BUSY:'另一筆保存正在進行，請稍後手動重試。',INVALID_STORE:'筆記表格式異常，原資料已保留；請聯絡管理者。',READBACK_FAILED:'尚未確認保存結果，請保留草稿後重新讀取。',SERVICE_UNAVAILABLE:'Google 暫時無法連線，請稍後手動重試。'};
export function setCredential(value,expiry=0,renew=false){credential=value;expiresAt=expiry;if(!renew)generation++;}
export function setSessionRestorer(fn){restorer=fn;}
export function setAuthFailureHandler(fn){authFailureHandler=fn;}
export function credentialExpiry(){return expiresAt;}
export async function restoreSession(force=false){
 if(!force&&credential&&(!expiresAt||Date.now()<expiresAt-30000))return;
 if(!restorer){const e=Error('請先登入 Google');e.code='UNAUTHORIZED';throw e;}
 if(restoring)return restoring;const start=generation;
 const pending=(async()=>{const r=await restorer();if(start!==generation)throw Error('登入狀態已改變，請重新登入。');if(!r?.session){const e=Error('請先登入 Google');e.code='UNAUTHORIZED';throw e;}setCredential(r.session,r.expiresAt,true);return r;})();
 restoring=pending;try{return await pending;}catch(e){if(start===generation&&e.code==='UNAUTHORIZED')authFailureHandler?.(e);throw e;}finally{if(restoring===pending)restoring=null;}
}
export function clearCredential(){credential='';expiresAt=0;generation++;}
export async function request(method,extra={},options={}){
 const endpoint=(globalThis.BSF_CONFIG||{}).bridgeUrl;
 if(!endpoint || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint))throw Error('Google 筆記連線尚在設定，請使用原版入口。');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 try{
  const r=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'follow',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({method,...extra}),signal:controller.signal});
  if(!r.ok)throw Error('Google 暫時無法連線，請稍後手動重試。');
  let data;try{data=await r.json();}catch{throw Error('Google 回應格式不正確，尚未取得資料；請稍後重試。');}
  if(!data?.ok){if(data?.error==='CONFLICT')return data;const error=Error(messages[data?.error]||'未取得資料，請稍後重試。');error.code=data?.error;throw error;}
  return data;
 }catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Error('連線未完成，請檢查網路後手動重試。');throw e;}finally{clearTimeout(timer);}
}
export async function api(method,arg){
 const start=generation;
 if(!credential || expiresAt && Date.now()>=expiresAt){if(!restorer){clearCredential();const e=Error('請先登入 Google');e.code='UNAUTHORIZED';throw e;}await restoreSession(true);}
 if(start!==generation)throw Error('登入狀態已改變，請重新登入。');
 try{return await send();}catch(e){
  if(e.code!=='UNAUTHORIZED'||start!==generation)throw e;
  credential='';expiresAt=0;if(!restorer)throw e;
  await restoreSession(true);if(start!==generation)throw Error('登入狀態已改變，請重新登入。');
  // Only an explicit pre-operation authentication rejection is retryable, never a timed-out write.
  return send();
 }
 async function send(){const result=await request(method,{arg,session:credential});if(start!==generation)throw Error('登入狀態已改變，請重新登入。');return result;}
}
export async function signOut(){
 const old=credential;clearCredential();
 if(old){try{await request('signOut',{session:old},{keepSession:true});return true;}catch{return false;}}
 return true;
}
