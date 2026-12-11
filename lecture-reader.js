// Private Lecture reader. Mount only for the active authenticated study view.
const idPattern = /^[A-Za-z0-9_-]{10,200}$/;
const coursePattern = /^romans-2026-2027-(?:[0-2][0-9]|30)$/;
export function timestamp(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) throw Error('Invalid time');
  const n = Math.floor(seconds);
  return n >= 3600 ? `${Math.floor(n/3600)}:${String(Math.floor(n/60)%60).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`
    : `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
}
export function lectureRoute(courseId, language) {
  if (typeof courseId !== 'string' || !coursePattern.test(courseId) || !['zh','en'].includes(language)) throw Error('Invalid lecture route');
  return '#'+new URLSearchParams({lecture:courseId,lang:language});
}
export function parseLectureRoute(hash) {
  if (typeof hash !== 'string') return null;
  const params = new URLSearchParams(hash.replace(/^#/,''));
  const courseId = params.get('lecture'), language = params.get('lang');
  if (params.getAll('lecture').length !== 1 || params.getAll('lang').length !== 1) return null;
  try { lectureRoute(courseId,language); return {courseId,language}; } catch { return null; }
}
export function transcriptParagraphs(segments) {
  const paragraphs=[];
  let current=[];
  for(const segment of segments){
    const previous=current.at(-1);
    if(current.length&&(segment.end-current[0].start>25||segment.start-previous.end>1.5)){
      paragraphs.push(current);current=[];
    }
    current.push(segment);
    if(/[。！？.!?]["”’']?$/.test(segment.text.trim())){paragraphs.push(current);current=[];}
  }
  if(current.length)paragraphs.push(current);
  return paragraphs;
}
const shaPattern = /^[a-f0-9]{64}$/;
const flagPattern = /^[a-z][a-z-]{0,99}$/;
const validFlag = flag => typeof flag === 'string' && flagPattern.test(flag);
const BINDING_ERROR = '講課文字稿與原音來源不一致，請重新讀取。';

function sourceIdValid(id) {
  return typeof id === 'string' && idPattern.test(id);
}

export function validateTranscript(value, courseId, language, expectedSourceId) {
  lectureRoute(courseId, language);
  const evidence = value?.reviewEvidence;
  if (!value || value.version !== 2 || value.sourceLesson !== Number(courseId.slice(-2))
      || value.language !== language || !sourceIdValid(value.sourceId)
      || expectedSourceId && value.sourceId !== expectedSourceId || !shaPattern.test(value.sourceSha256)
      || !Number.isFinite(value.sourceDuration) || value.sourceDuration <= 0
      || value.reviewState !== 'model-cross-checked' || evidence?.version !== 1
      || evidence.humanListeningCompleted !== false || evidence.humanAccuracyMeasured !== false
      || !Number.isInteger(evidence.independentWindows) || evidence.independentWindows < 3
      || !Array.isArray(value.segments) || !value.segments.length || value.segments.length > 20000
      || !Array.isArray(value.qualityFlags) || value.qualityFlags.length > 20000
      || evidence.uncertainLocations !== value.qualityFlags.length) throw Error(BINDING_ERROR);
  const duration = value.sourceDuration;
  const validRange = item => item && Number.isFinite(item.start) && Number.isFinite(item.end)
    && item.start >= 0 && item.end >= item.start && item.end <= duration + 1;
  let previous = -1;
  const ids = new Set();
  for (const segment of value.segments) {
    if (!validRange(segment) || segment.start < previous || segment.start === segment.end
        || !Number.isInteger(segment.id) || segment.id < 0 || ids.has(segment.id)
        || typeof segment.text !== 'string' || !segment.text.trim() || segment.text.length > 10000
        || !Array.isArray(segment.reviewFlags) || segment.reviewFlags.length > 30
        || segment.reviewFlags.some(flag => !validFlag(flag))
        || segment.reviewState !== (segment.reviewFlags.length ? 'uncertain' : 'machine-unreviewed')) {
      throw Error('講課段落無法讀取，請重新讀取。');
    }
    ids.add(segment.id);
    previous = segment.start;
  }
  if (value.qualityFlags.some(flag => !validRange(flag) || !validFlag(flag.kind))) {
    throw Error('講課待確認位置無法讀取，請重新讀取。');
  }
  return value;
}

const findingLabels = {
  'leading-gap-review': '開頭可能有未辨識內容',
  'trailing-gap-review': '結尾可能有未辨識內容',
  'gap-review': '此處可能有未辨識內容',
  'low-confidence-review': '文字辨識信心較低',
  'consecutive-repeat-review': '有重複文字，待比對',
  'possible-silence-hallucination-review': '文字時間與靜音重疊',
  'tail-decoder-disagreement-review': '尾段辨識結果有差異',
  'sample-decoder-disagreement-review': '局部辨識結果有差異',
  'timestamp-uncertain-review': '此句時間待確認',
  'course-title-review': '課程名稱待確認',
  'scripture-reference-review': '經文出處待確認',
  'proper-term-review': '人名或專有詞待確認',
};

const errorMessages = {
  LECTURE_SOURCE_MISSING: '此課尚缺這個語言的講課原音及文字稿。',
  LECTURE_UNAVAILABLE: '講課文字稿目前無法取得，可另開可用的原音。',
  UNAUTHORIZED: '請重新登入 Google 再讀取講課文字。',
  FORBIDDEN: '目前無法開啟這份講課文字。',
};

export function mountLectureReader(root, {
  load, onClose=()=>{}, onPlayerOpen=()=>{}, onRoute=()=>{}, previewEnabled=true,
}) {
  const document = root.ownerDocument;
  let request, active, frame, playButton;
  const make = (tag, content) => {
    const element = document.createElement(tag);
    if (content) element.textContent = content;
    return element;
  };
  const button = (label, action) => {
    const element = make('button', label);
    element.className = 'btn';
    element.type = 'button';
    element.onclick = action;
    return element;
  };
  const leave = () => {
    close();
    onClose();
  };
  function stopPlayback() {
    frame?.remove();
    frame = null;
    if (playButton) {
      playButton.textContent = '開啟同頁播放器';
      playButton.setAttribute('aria-expanded', 'false');
    }
  }
  function clear() {
    stopPlayback();
    playButton = null;
    root.replaceChildren();
  }
  function close() {
    request?.abort();
    request = null;
    active = null;
    clear();
  }
  function heading(spec) {
    const bar = make('div');
    bar.className = 'lecture-heading';
    const lesson = spec.courseId.slice(-2);
    const language = spec.language === 'zh' ? '中文講課' : 'English Lecture';
    bar.append(make('h3', `L${lesson} · ${language}`), button('關閉講課閱讀', leave));
    const languages=make('div');languages.className='lecture-actions';
    for(const [language,label] of [['zh','中文'],['en','English']]){const choice=button(label,()=>open(spec.courseId,language));choice.disabled=spec.language===language;languages.append(choice);}
    bar.append(languages);root.append(bar);
  }
  function sourceLink(sourceId) {
    const source = make('a', '另開 BSF 原音');
    source.href = `https://drive.google.com/file/d/${sourceId}/view`;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.onclick=()=>stopPlayback();
    return source;
  }
  function playback(value) {
    const playerArea = make('div');
    playerArea.className = 'lecture-player-area';
    const actions = make('div');
    actions.className = 'lecture-actions';
    if (previewEnabled) {
      playButton = button('開啟同頁播放器', () => {
        if (frame) {
          stopPlayback();
          return;
        }
        onPlayerOpen();
        if (!playButton) return;
        frame = make('iframe');
        frame.src = `https://drive.google.com/file/d/${value.sourceId}/preview`;
        frame.title = `L${String(value.sourceLesson).padStart(2,'0')} ${value.language === 'zh' ? '中文' : 'English'} BSF 原音播放器`;
        frame.allow = 'encrypted-media';
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'no-referrer';
        frame.className = 'lecture-player';
        playerArea.append(frame);
        playButton.textContent = '關閉播放器';
        playButton.setAttribute('aria-expanded', 'true');
      });
      playButton.setAttribute('aria-expanded', 'false');
      actions.append(playButton);
      const expand=button('放大播放器',()=>{const on=playerArea.classList.toggle('expanded');expand.textContent=on?'縮小播放器':'放大播放器';expand.setAttribute('aria-expanded',String(on));});expand.setAttribute('aria-expanded','false');
      actions.append(expand,button('重開播放器',()=>{stopPlayback();playButton?.onclick();}));
    }
    actions.append(sourceLink(value.sourceId));
    playerArea.append(actions);
    if (previewEnabled) {
      const hint = make('p', '開啟後請按播放。若畫面要求 Cookie 或 Google 登入，請放大完成提示；也可先另開原音，再回來重開播放器。');
      hint.className = 'small';
      playerArea.append(hint);
    }
    root.append(playerArea);
  }
  function show(value, spec) {
    clear();
    heading(spec);
    const warnings = value.qualityFlags;
    const status = make('p', warnings.length
      ? '已做模型交叉校驗，部分文字仍待確認。時間為約略位置。'
      : '已做模型交叉校驗。文字與時間仍可能有誤。');
    status.className = 'lecture-status';
    root.append(status);
    playback(value);
    if (warnings.length) {
      const findings = make('details');
      findings.className = 'lecture-findings';
      const list = make('ul');
      for (const flag of warnings) {
        const range = `約 ${timestamp(flag.start)}–${timestamp(flag.end)}`;
        list.append(make('li', `${range}　${findingLabels[flag.kind] || '此處待比對原音'}`));
      }
      findings.append(make('summary', `${warnings.length} 個待確認位置`), list);
      root.append(findings);
    }
    const body = make('div');
    body.className = 'lecture-transcript';
    body.tabIndex = 0;
    body.lang = value.language === 'zh' ? 'zh-Hant' : 'en';
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', value.language === 'zh' ? '中文講課文字稿' : 'English lecture transcript');
    const joiner = value.language === 'en' ? ' ' : '';
    for (const group of transcriptParagraphs(value.segments)) {
      const paragraph = make('p');
      const time = make('span', `約 ${timestamp(group[0].start)}`);
      time.className = 'lecture-time';
      paragraph.append(time, make('span', group.map(s => s.text).join(joiner)));
      if (group.some(s => s.reviewFlags.length)) paragraph.append(make('small', '〔待確認〕'));
      body.append(paragraph);
    }
    root.append(body);
  }
  function fail(error, spec) {
    clear();
    heading(spec);
    const code = error?.code;
    const alert = make('p', errorMessages[code] || '暫時無法讀取講課文字稿，請再試一次。');
    alert.setAttribute('role', 'status');
    root.append(alert);
    const actions = make('div');
    actions.className = 'lecture-actions';
    if (!['LECTURE_SOURCE_MISSING', 'LECTURE_UNAVAILABLE', 'UNAUTHORIZED', 'FORBIDDEN'].includes(code)) {
      actions.append(button('重新讀取文字稿', () => open(spec.courseId, spec.language, spec)));
    }
    if (spec.sourceId && !['UNAUTHORIZED', 'FORBIDDEN'].includes(code)) actions.append(sourceLink(spec.sourceId));
    root.append(actions);
  }
  async function open(courseId, language, {sourceId}={}) {
    lectureRoute(courseId, language);onRoute(courseId,language);
    if (sourceId !== undefined && !sourceIdValid(sourceId)) throw Error(BINDING_ERROR);
    close();
    const spec = {courseId, language, sourceId};
    const pending = new AbortController();
    request = pending;
    active = spec;
    heading(spec);
    const status = make('p', '正在讀取這份講課文字稿…');
    status.setAttribute('role', 'status');
    root.append(status);
    try {
      const value = await load({courseId, language, signal:pending.signal});
      if (active !== spec) return false;
      show(validateTranscript(value, courseId, language, sourceId), spec);
      return true;
    } catch (error) {
      if (active === spec && error?.name !== 'AbortError') fail(error, spec);
      return false;
    } finally {
      if (request === pending) request = null;
    }
  }
  const onKey = event => {
    if (event.key === 'Escape' && active) {
      event.preventDefault();
      event.stopPropagation();
      leave();
    }
  };
  root.addEventListener('keydown', onKey);
  return {
    open, close, stopPlayback,
    destroy() {
      close();
      root.removeEventListener('keydown', onKey);
    },
  };
}
