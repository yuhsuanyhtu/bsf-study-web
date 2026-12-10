// Browser-held, non-exportable key. Only the public key and signed one-use proofs leave this device.
export function indexedDeviceStore(key){
 const db=()=>new Promise((resolve,reject)=>{if(!globalThis.indexedDB)return reject(Error('DEVICE_STORAGE'));const r=indexedDB.open('bsf-device-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('devices');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('DEVICE_STORAGE'));r.onblocked=()=>reject(Error('DEVICE_STORAGE'));});
 async function transact(mode,action){const d=await db();return new Promise((resolve,reject)=>{let value;const tx=d.transaction('devices',mode);const r=action(tx.objectStore('devices'));r.onsuccess=()=>{value=r.result;};tx.oncomplete=()=>{d.close();resolve(value);};tx.onerror=tx.onabort=()=>{d.close();reject(Error('DEVICE_STORAGE'));};});}
 async function update(fn){const d=await db();return new Promise((resolve,reject)=>{let value;const tx=d.transaction('devices','readwrite'),s=tx.objectStore('devices'),r=s.get(key);r.onsuccess=()=>{try{value=fn(r.result);if(value===undefined)s.delete(key);else s.put(value,key);}catch(e){tx.abort();}};tx.oncomplete=()=>{d.close();resolve(value);};tx.onerror=tx.onabort=()=>{d.close();reject(Error('DEVICE_STORAGE'));};});}
 return {get:()=>transact('readonly',s=>s.get(key)),put:v=>transact('readwrite',s=>s.put(v,key)),remove:()=>transact('readwrite',s=>s.delete(key)),update};
}
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export function createDeviceManager({store,request,clientId,cryptoApi=globalThis.crypto,now=()=>Date.now()}){
 let generation=0;
 const removeRecord=id=>store.update(current=>current?.id===id?undefined:current);
 const message=(purpose,id,nonce)=>['bsf-device-v1',clientId,purpose,id,nonce].join('\n');
 async function proof(record,purpose,nonce){return {id:record.id,nonce,signature:b64(await cryptoApi.subtle.sign('RSASSA-PKCS1-v1_5',record.privateKey,new TextEncoder().encode(message(purpose,record.id,nonce))))};}
 async function prepare(nonce){
  const start=generation;
  const previous=await store.get();if(previous?.status==='revoking'&&!await revoke(previous)){const e=Error('前一次登出尚未連接到 Google，請重新連接後再登入。');e.code='DEVICE_REVOKING';throw e;}
  const keys=await cryptoApi.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']);
  const publicKey=await cryptoApi.subtle.exportKey('jwk',keys.publicKey),id=[...cryptoApi.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const record={id,privateKey:keys.privateKey,publicKey,status:'pending',expiresAt:now()+30*86400000};
  if(start!==generation)throw Error('CANCELLED');await store.update(current=>{if(start!==generation||current?.status==='revoking')throw Error('CANCELLED');return record;});if(start!==generation){await removeRecord(record.id);throw Error('CANCELLED');}
  return {...await proof(record,'enroll',nonce),publicKey};
 }
 async function accept(session){let accepted=false;await store.update(record=>{if(!record||record.status==='revoking'||session.device?.id!==record.id)return record;accepted=true;return {...record,status:'active',expiresAt:session.device.expiresAt};});return accepted;}
 async function resume(includeCatalog=false,expectedId){
  const start=generation,record=await store.get();if(!record)return null;
  if(expectedId&&record.id!==expectedId){const e=Error('UNAUTHORIZED');e.code='UNAUTHORIZED';throw e;}
  if(record.status==='revoking'){await revoke(record);return null;}
  if(record.expiresAt<=now()){await removeRecord(record.id);return null;}
  try{
   const challenge=await request('deviceChallenge',{device:{id:record.id},purpose:'resume'});
   const signed=await proof(record,'resume',challenge.nonce);
   if(start!==generation)throw Error('CANCELLED');
   const r=await request('resumeDevice',{device:signed,includeCatalog});
   const current=await store.get();if(start!==generation||current?.id!==record.id||current.status==='revoking')throw Error('CANCELLED');
   const accepted=await accept(r);if(!accepted||start!==generation)throw Error('CANCELLED');return r;
  }catch(e){if(e.code==='UNAUTHORIZED'&&start===generation)await removeRecord(record.id);throw e;}
 }
 async function revoke(record){
  try{const c=await request('deviceChallenge',{device:{id:record.id},purpose:'revoke'});await request('revokeDevice',{device:await proof(record,'revoke',c.nonce)});}
  catch(e){if(e.code!=='UNAUTHORIZED')return false;}
  await store.update(latest=>latest?.id===record.id?undefined:latest);return true;
 }
 async function forget(){generation++;const record=await store.update(r=>r?{...r,status:'revoking'}:undefined);if(!record)return true;return revoke(record);}
 function cancel(){generation++;}
 return {prepare,accept,resume,forget,cancel};
}
