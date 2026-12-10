// Keep the active answer at its caret after a touch device changes orientation.
// This module never writes answers, storage or cloud state.
export function caretScrollDelta(top,height,viewportTop,viewportHeight){
 const margin=Math.min(16,Math.max(0,(viewportHeight-height)/2));
 const min=viewportTop+margin,max=viewportTop+viewportHeight-margin;
 return top<min?top-min:top+height>max?top+height-max:0;
}

export function revealCaret(field,win,doc){
 // A temporary, hidden mirror measures the caret after text wraps at the new width.
 // No text leaves the document, and the mirror is removed synchronously.
 const css=win.getComputedStyle(field),mirror=doc.createElement('div'),marker=doc.createElement('span');
 for(const key of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','wordSpacing','textIndent','textTransform','tabSize','direction','paddingTop','paddingRight','paddingBottom','paddingLeft','wordBreak'])mirror.style[key]=css[key];
 Object.assign(mirror.style,{position:'fixed',visibility:'hidden',pointerEvents:'none',left:'0',top:'0',boxSizing:'border-box',width:field.clientWidth+'px',whiteSpace:'pre-wrap',overflowWrap:'break-word'});
 mirror.setAttribute('aria-hidden','true');
 const position=field.selectionDirection==='backward'?field.selectionStart:field.selectionEnd;
 mirror.append(doc.createTextNode(field.value.slice(0,position)));
 marker.textContent=field.value.slice(position)||'\u200b';mirror.append(marker);doc.body.append(mirror);
 let top,height;
 try{const rect=marker.getClientRects()[0];top=rect.top-mirror.getBoundingClientRect().top;height=parseFloat(css.lineHeight)||rect.height||parseFloat(css.fontSize)*1.5;}
 finally{mirror.remove();}
 const pad=4;
 if(top<field.scrollTop+pad)field.scrollTop=Math.max(0,top-pad);
 else if(top+height>field.scrollTop+field.clientHeight-pad)field.scrollTop=top+height-field.clientHeight+pad;
 const caretTop=field.getBoundingClientRect().top+field.clientTop+top-field.scrollTop;
 const viewport=win.visualViewport;
 const delta=caretScrollDelta(caretTop,height,viewport?.offsetTop||0,viewport?.height||win.innerHeight);
 if(Math.abs(delta)>1)win.scrollBy({top:delta,left:0,behavior:'instant'});
}

export function installInputViewport(win=window,doc=document,reveal=revealCaret){
 let width=doc.documentElement.clientWidth,tracked=null,pending=null,composing=false,timer=0,frame=0;
 const events=[];
 const listen=(target,type,fn,capture=false)=>{if(target){target.addEventListener(type,fn,capture);events.push(()=>target.removeEventListener(type,fn,capture));}};
 const editable=el=>el?.matches?.('textarea[data-answer],textarea[data-note]')&&!el.disabled&&!el.readOnly;
 const snapshot=el=>({el,start:el.selectionStart,end:el.selectionEnd,direction:el.selectionDirection});
 const current=()=>{const el=doc.activeElement;return editable(el)?el:null;};
 const height=()=>doc.documentElement.style.setProperty('--visible-height',(win.visualViewport?.height||win.innerHeight)+'px');
 const cancel=()=>{win.clearTimeout(timer);win.cancelAnimationFrame(frame);pending=null;};
 const capture=()=>{const el=current();tracked=el?snapshot(el):null;};
 const apply=()=>{
  frame=0;const saved=pending;pending=null;
  if(!saved||composing||doc.visibilityState==='hidden'||current()!==saved.el||!saved.el.isConnected||!saved.el.getClientRects().length)return;
  if(win.visualViewport&&Math.abs(win.visualViewport.scale-1)>0.01)return;
  saved.el.setSelectionRange(saved.start,saved.end,saved.direction);
  reveal(saved.el,win,doc);capture();
 };
 const settle=()=>{win.clearTimeout(timer);win.cancelAnimationFrame(frame);if(pending&&!composing)timer=win.setTimeout(()=>{frame=win.requestAnimationFrame(apply);},220);};
 const begin=()=>{
  if(!win.matchMedia('(pointer: coarse)').matches)return;
  const el=current();if(!el)return;
  if(!pending)pending=tracked?.el===el?{...tracked}:snapshot(el);
  settle();
 };
 const resize=()=>{
  height();const next=doc.documentElement.clientWidth;
  if(Math.abs(next-width)>1){width=next;begin();}
  else if(pending)settle();
 };
 listen(doc,'focusin',capture);
 listen(doc,'focusout',()=>{cancel();tracked=null;});
 listen(doc,'selectionchange',()=>{if(!pending)capture();});
 listen(doc,'select',()=>{if(!pending)capture();},true);
 listen(doc,'input',()=>{capture();if(pending){pending=tracked?{...tracked}:null;settle();}},true);
 listen(doc,'compositionstart',()=>{composing=true;win.clearTimeout(timer);win.cancelAnimationFrame(frame);},true);
 listen(doc,'compositionend',()=>{composing=false;capture();if(pending){pending=tracked?{...tracked}:null;settle();}},true);
 // User navigation wins over an outstanding rotation adjustment.
 listen(doc,'pointerdown',cancel,true);listen(doc,'touchstart',cancel,true);listen(doc,'keydown',cancel,true);
 listen(doc,'pointerup',capture,true);listen(doc,'keyup',capture,true);
 listen(win,'orientationchange',begin);listen(win.screen?.orientation,'change',begin);
 listen(win,'resize',resize);listen(win.visualViewport,'resize',resize);
 listen(win,'pagehide',cancel);listen(doc,'visibilitychange',()=>{if(doc.visibilityState==='hidden')cancel();});
 height();
 return ()=>{cancel();for(const remove of events)remove();tracked=null;};
}
