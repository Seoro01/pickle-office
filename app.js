/* ============================================================
   피클 합동 비서실 · app.js
   - localStorage + URL 방 코드 (기본, 설정 없이 즉시 동작)
   - Firebase Realtime Database URL만 넣으면 실시간 합동 모드
   ============================================================ */
(() => {
'use strict';

/* ---------- 상수 ---------- */
const LETTERS = ['ㄱ','ㄴ','ㄷ','ㄹ','ㅁ','ㅂ','ㅅ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
const COLORS = ['#7BC96F','#F2994A','#56CCF2','#BB6BD9','#F2789F','#F2C94C','#6FCF97','#8C8CFF','#E07A5F','#4ABFA0'];
const STATUS = [
  { key:'업무 중', color:'#6f9c6b', soft:'#e8f1e5' },
  { key:'브리핑',  color:'#4a90c9', soft:'#e3f0f9' },
  { key:'회의 중', color:'#9a7bd0', soft:'#eee8f9' },
  { key:'휴식',    color:'#e2954f', soft:'#fbeee0' }
];
const ROOMS = {
  office:  { name:'메인 오피스', icon:'🪴' },
  meeting: { name:'회의실',      icon:'💬' },
  work:    { name:'작업실',      icon:'🗂️' },
  lounge:  { name:'라운지',      icon:'☕' }
};
const ROOM_KEYS = Object.keys(ROOMS);

/* 방마다 피클이 서는 자리 (%) — 가구와 겹치지 않게 손으로 배치 */
const SLOTS = {
  office:  [[20,36],[36,46],[52,34],[68,46],[82,37],[30,58],[64,58],[46,28]],
  meeting: [[18,28],[32,22],[46,20],[60,24],[74,22],[86,30],[24,44],[80,44]],
  work:    [[16,32],[30,24],[44,32],[24,46],[40,46],[52,38],[12,44],[34,18]],
  lounge:  [[20,30],[34,22],[48,30],[62,22],[76,42],[30,46],[56,46],[44,16]]
};

const LS  = 'pickle-office:v2:';
const FBK = 'pickle-office:fb';
const THK = 'pickle-office:theme';

/* ---------- 유틸 ---------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (n,a,b) => Math.max(a, Math.min(b, n));
const esc = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now = () => Date.now();
const hhmm = ts => new Date(ts).toLocaleTimeString('ko-KR', { hour:'2-digit', minute:'2-digit', hour12:false });

function hexToHsl(hex){
  let r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
  const mx = Math.max(r,g,b), mn = Math.min(r,g,b); let h = 0, s = 0;
  const l = (mx+mn)/2;
  if (mx !== mn){
    const d = mx-mn;
    s = l > .5 ? d/(2-mx-mn) : d/(mx+mn);
    if (mx === r) h = ((g-b)/d + (g<b?6:0));
    else if (mx === g) h = (b-r)/d + 2;
    else h = (r-g)/d + 4;
    h *= 60;
  }
  return { h, s: s*100, l: l*100 };
}
const hsl = (h,s,l) => `hsl(${h.toFixed(0)} ${clamp(s,0,100).toFixed(0)}% ${clamp(l,0,100).toFixed(0)}%)`;
function shade(hex, dl){
  const { h,s,l } = hexToHsl(hex);
  return hsl(h, s, l + dl);
}

/* ---------- 상태 ---------- */
let roomCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
if (!/^[A-Z0-9-]{4,16}$/.test(roomCode)){
  roomCode = 'PKL-' + Math.random().toString(36).slice(2,6).toUpperCase();
  const u = new URL(location.href); u.searchParams.set('room', roomCode);
  history.replaceState(null, '', u.toString());
}

let selectedId = null;
let state = null;
let fb = { url: localStorage.getItem(FBK) || '', lastPushed: 0, busy: false };
const nodes = new Map();
const bubbleTimers = new Map();

/* ---------- 기본 상태 ---------- */
function seed(){
  const t = now();
  return {
    updatedAt: t,
    members: [
      { id:uid(), name:'래리', letter:'ㄹ', color:'#7BC96F', owner:'이윤배', status:'업무 중',
        msg:'오늘 일정 정리해 두었어요', msgAt:t, room:'office',  x:38, y:52 },
      { id:uid(), name:'고비', letter:'ㄱ', color:'#F2994A', owner:'김서연', status:'회의 중',
        msg:'3시 주간회의 준비 중', msgAt:t, room:'meeting', x:46, y:22 },
      { id:uid(), name:'소소', letter:'ㅅ', color:'#56CCF2', owner:'박지훈', status:'업무 중',
        msg:'자료 조사 마무리 중이에요', msgAt:t, room:'work', x:50, y:26 },
      { id:uid(), name:'몽글', letter:'ㅁ', color:'#BB6BD9', owner:'최유나', status:'휴식',
        msg:'잠깐 커피 한 잔 ☕', msgAt:t, room:'lounge', x:40, y:20 }
    ],
    agendas: [
      { id:uid(), text:'이번 주 비서실 공유 일정 정리', by:'래리', at:t },
      { id:uid(), text:'새로 온 피클 온보딩 순서', by:'고비', at:t - 6e5 }
    ],
    log: [
      { id:uid(), text:'회의실 문 열었습니다. 안건부터 볼까요?', by:'고비', at:t - 9e5 },
      { id:uid(), text:'좋아요. 공유 할 일도 같이 정리해 둘게요.', by:'래리', at:t - 6e5 }
    ],
    todos: [
      { id:uid(), text:'아침 브리핑 문안 다듬기', by:'래리', done:true,  at:t },
      { id:uid(), text:'회의록 공유 링크 만들기', by:'고비', done:false, at:t },
      { id:uid(), text:'라운지 커피 원두 주문', by:'몽글', done:false, at:t }
    ]
  };
}

/* ---------- 저장/불러오기 ---------- */
function load(){
  let s = null;
  try { s = JSON.parse(localStorage.getItem(LS + roomCode) || 'null'); } catch(e){}
  if (!s || !Array.isArray(s.members)) s = seed();
  state = normalize(s);
  state.members.forEach(m => { if (!nodes.has(m.id)) nodes.set(m.id, null); });
}
function normalize(s){
  s.members = (s.members || []).filter(m => m && m.id).map(m => ({
    id:m.id, name:m.name || '피클', letter:LETTERS.includes(m.letter) ? m.letter : 'ㅇ',
    color:m.color || COLORS[0], owner:m.owner || '', status:STATUS.some(x=>x.key===m.status) ? m.status : '업무 중',
    msg:m.msg || '', msgAt:m.msgAt || 0, room:ROOMS[m.room] ? m.room : 'office',
    x:typeof m.x === 'number' ? m.x : 50, y:typeof m.y === 'number' ? m.y : 50
  }));
  s.agendas = (s.agendas || []).filter(a=>a&&a.id);
  s.log     = (s.log || []).filter(a=>a&&a.id);
  s.todos   = (s.todos || []).filter(a=>a&&a.id);
  s.updatedAt = s.updatedAt || 0;
  return s;
}
function save({ push=true } = {}){
  state.updatedAt = now();
  try { localStorage.setItem(LS + roomCode, JSON.stringify(state)); } catch(e){}
  if (push && fb.url) queuePush();
}

/* ---------- 실시간(파이어베이스 REST) ---------- */
let pushTimer = null, pollTimer = null;

function fbBase(u){
  u = (u || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u;
}
function queuePush(){
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 500);
}
async function pushNow(){
  if (!fb.url || !state) return;
  const stamp = state.updatedAt;
  try{
    const r = await fetch(`${fb.url}/${encodeURIComponent(roomCode)}.json`, {
      method:'PUT',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify(state)
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    fb.lastPushed = stamp;
    setSync('live', '실시간 공유 중');
  } catch(e){
    setSync('err', '동기화 실패 · 이 기기에 저장됨');
  }
}
async function pullNow(){
  if (!fb.url || fb.busy) return;
  fb.busy = true;
  try{
    const r = await fetch(`${fb.url}/${encodeURIComponent(roomCode)}.json?t=${now()}`, { cache:'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (data && Array.isArray(data.members) && data.updatedAt && data.updatedAt > state.updatedAt + 2 && data.updatedAt !== fb.lastPushed){
      state = normalize(data);
      try { localStorage.setItem(LS + roomCode, JSON.stringify(state)); } catch(e){}
      renderAll();
      setSync('live', '실시간 공유 중');
    } else if (!data){
      await pushNow();          // 빈 방이면 내 상태를 올려 둔다
    }
    setSync('live', '실시간 공유 중');
  } catch(e){
    setSync('err', '연결 확인 필요');
  } finally {
    fb.busy = false;
  }
}
function startSync(){
  clearInterval(pollTimer);
  if (!fb.url) return;
  pullNow();
  pollTimer = setInterval(pullNow, 2500);
}
function setSync(kind, text){
  const pill = $('#syncPill');
  pill.classList.toggle('live', kind === 'live');
  pill.classList.toggle('err', kind === 'err');
  $('#syncText').textContent = text;
}

/* ---------- 렌더 ---------- */
function renderAll(){
  renderActors();
  renderCounts();
  renderAgenda();
  renderTodos();
  renderMiniLog();
  renderSide();
  $('#roomCode').textContent = roomCode;
  $('#roomCodeFoot').textContent = roomCode;
}

function renderCounts(){
  ROOM_KEYS.forEach(r => {
    const n = state.members.filter(m => m.room === r).length;
    const el = document.querySelector(`[data-count="${r}"]`);
    if (el) el.textContent = n;
  });
}

function buildActor(m){
  const el = document.createElement('div');
  el.className = 'actor';
  el.dataset.id = m.id;
  el.innerHTML = `
    <div class="p-bubble"></div>
    <i class="p-shadow"></i>
    <div class="p-body">
      <span class="p-glyph"></span>
      <span class="p-face">
        <span class="p-eye e1"><span class="pupil"></span></span>
        <span class="p-eye e2"><span class="pupil"></span></span>
        <span class="p-blush b1"></span><span class="p-blush b2"></span>
        <span class="p-mouth"></span>
      </span>
    </div>
    <span class="p-tag"><i class="st"></i><span class="nm"></span><span class="own"></span></span>`;
  el.addEventListener('click', ev => { ev.stopPropagation(); select(m.id); });
  el.addEventListener('mouseenter', () => {
    if (el.querySelector('.p-bubble').textContent) el.classList.add('show-bubble');
  });
  el.addEventListener('mouseleave', () => {
    const fresh = Number(el.dataset.freshUntil || 0) > Date.now();
    if (!fresh && !el.classList.contains('sel')) el.classList.remove('show-bubble');
  });
  return el;
}

function paintActor(el, m){
  const st = STATUS.find(s => s.key === m.status) || STATUS[0];
  el.style.setProperty('--c', m.color);
  el.style.setProperty('--c-lite', shade(m.color, 14));
  el.style.setProperty('--c-dark', shade(m.color, -13));
  el.style.setProperty('--sc', st.color);
  el.style.setProperty('--d', (parseInt(m.id.slice(0,2), 36) % 20) / 10 + 's');
  el.dataset.status = m.status;
  el.querySelector('.p-glyph').textContent = m.letter;
  el.querySelector('.p-bubble').textContent = m.msg || '';
  el.querySelector('.nm').textContent = m.name;
  el.dataset.freshUntil = String(m.msgAt + 9000);
  el.querySelector('.own').textContent = m.owner ? '· ' + m.owner : '';
}

function renderActors(){
  const present = new Set();
  state.members.forEach(m => {
    present.add(m.id);
    let el = nodes.get(m.id);
    const target = document.querySelector(`[data-actors="${m.room}"]`);
    if (!target) return;
    if (!el){ el = buildActor(m); nodes.set(m.id, el); }

    const ty = slotY(m);
    const changedRoom = el.parentElement && el.parentElement !== target;
    const isNew = !el.parentElement;

    paintActor(el, m);
    el.style.setProperty('--x', m.x + '%');
    el.style.setProperty('--y', ty + '%');
    el.classList.toggle('sel', m.id === selectedId);

    if (changedRoom || isNew){
      target.appendChild(el);
      if (!isNew || el.dataset.moved){
        el.classList.remove('arrive'); void el.offsetWidth; el.classList.add('arrive');
      }
    }
    refreshBubble(el, m);
  });
  // 사라진 피클 정리
  nodes.forEach((el, id) => {
    if (!present.has(id)){ el?.remove(); nodes.delete(id); }
  });
  document.querySelectorAll('.room').forEach(r => r.classList.toggle('hot', !!selectedId));
}

/* y 좌표: 슬롯 기반이 아니라 저장된 값 사용. 겹치면 살짝 밀어준다. */
function slotY(m){
  return clamp(m.y, 12, 90);
}

function refreshBubble(el, m){
  const fresh = m.msg && (now() - m.msgAt < 9000);
  if (fresh) el.classList.add('show-bubble');
  else if (m.id !== selectedId) el.classList.remove('show-bubble');
}

function renderAgenda(){
  const lists = $$('[data-agenda-list]');
  const html = state.agendas.length
    ? state.agendas.slice(-4).reverse().map(a => `
        <li data-agenda="${a.id}">
          <i class="ag-dot"></i>
          <span class="ag-text" title="${esc(a.text)}">${esc(a.text)}</span>
          <span class="ag-by">${esc(a.by)}</span>
        </li>`).join('')
    : '<li><span class="ag-text" style="color:var(--ink-3)">아직 안건이 없어요</span></li>';
  lists.forEach(l => l.innerHTML = html);
}

function renderTodos(){
  const lists = $$('[data-todo-list]');
  const done = state.todos.filter(t => t.done).length;
  const total = state.todos.length;
  const html = total
    ? state.todos.slice(-5).map(t => `
        <li data-todo="${t.id}" class="${t.done ? 'done' : ''}">
          <label>
            <input type="checkbox" ${t.done ? 'checked' : ''} data-check="${t.id}" aria-label="${esc(t.text)}" />
            <span class="tx" title="${esc(t.text)}">${esc(t.text)}</span>
          </label>
          <button class="del" data-del="${t.id}" aria-label="삭제">✕</button>
        </li>`).join('')
    : '<li><span class="tx" style="color:var(--ink-3)">할 일을 추가해 보세요</span></li>';
  lists.forEach(l => l.innerHTML = html);
  $$('[data-todo-progress]').forEach(el => el.textContent = `${done} / ${total}`);
  $$('[data-todo-bar]').forEach(el => el.style.width = total ? (done / total * 100) + '%' : '0%');
}

function renderMiniLog(){
  const box = $('[data-log-mini]');
  if (!box) return;
  const items = state.log.slice(-2);
  box.innerHTML = items.length
    ? items.map(l => `<div><b>${esc(l.by)}</b> ${esc(l.text)}<span class="t">${hhmm(l.at)}</span></div>`).join('')
    : '아직 대화가 없어요.';
}

/* ---------- 사이드 패널 ---------- */
function renderSide(){
  const box = $('#sideInner');
  const sel = state.members.find(m => m.id === selectedId);
  const done = state.todos.filter(t => t.done).length;

  const selHtml = sel ? selCard(sel) : '';

  const chips = state.members.map(m => `
    <button class="mchip ${m.id === selectedId ? 'active' : ''}" data-pick="${m.id}">
      <span class="sw" style="background:${m.color}">${m.letter}</span>${esc(m.name)}
    </button>`).join('');

  const logHtml = state.log.length
    ? state.log.slice(-14).reverse().map(l => `
        <div class="log-item"><span class="who">${esc(l.by)}</span><span class="txt">${esc(l.text)}</span><span class="when">${hhmm(l.at)}</span></div>`).join('')
    : '<div class="empty">아직 대화가 없어요. 피클을 골라 말을 걸어 보세요.</div>';

  const agHtml = state.agendas.length
    ? state.agendas.slice().reverse().map(a => `
        <div class="log-item"><span class="who">안건</span><span class="txt">${esc(a.text)}</span><span class="when">${hhmm(a.at)}</span></div>`).join('')
    : '<div class="empty">등록된 안건이 없어요.</div>';

  box.innerHTML = `
    ${selHtml}
    <div class="side-title">비서실 현황 <span class="mini">지금 ${state.members.length}명</span></div>
    <div class="stat-row">
      <div class="stat"><b>${state.members.length}</b><span>함께하는 피클</span></div>
      <div class="stat"><b>${done}<i style="font-size:9px;font-style:normal;color:var(--ink-3)">/${state.todos.length}</i></b><span>할 일 완료</span></div>
      <div class="stat"><b>${state.agendas.length}</b><span>회의 안건</span></div>
    </div>
    <div class="member-chips">${chips || '<span class="empty">아직 피클이 없어요</span>'}</div>

    <div class="side-title">회의 안건 <span class="mini">${state.agendas.length}건</span></div>
    <div class="list-card">${agHtml}</div>

    <div class="side-title">대화 로그 <span class="mini">${state.log.length}줄</span></div>
    <div class="list-card">${logHtml}</div>

    <div class="invite">
      <b>친구 피클 초대하기</b>
      <p>방 코드 <b>${roomCode}</b>를 알려주거나, 아래 링크를 보내면 같은 사무실로 들어옵니다.</p>
      <div class="row">
        <input id="inviteMini" readonly value="${esc(inviteUrl())}" />
        <button class="btn tiny" type="button" data-copy-invite>복사</button>
      </div>
      <div class="row" style="margin-top:2px">
        <button class="btn tiny" type="button" data-open-settings style="flex:1">실시간 연결 설정</button>
      </div>
    </div>`;
}

function selCard(m){
  const st = STATUS.find(s => s.key === m.status) || STATUS[0];
  const roomBtns = ROOM_KEYS.map(r => `
    <button class="rbtn ${m.room === r ? 'on' : ''}" data-move="${r}" data-for="${m.id}">
      ${ROOMS[r].icon} ${ROOMS[r].name}
    </button>`).join('');
  const statusBtns = STATUS.map(s => `
    <button class="schip ${m.status === s.key ? 'on' : ''}" data-status="${s.key}" data-for="${m.id}"
      style="--sc:${s.color};--sc-soft:${s.soft};--sc-ink:${shade(s.color,-22)}">
      <i></i>${s.key}
    </button>`).join('');
  return `
  <div class="sel-card" id="selCard">
    <div class="sel-top">
      <div class="sel-av" style="--c:${m.color};--c-lite:${shade(m.color,14)};--c-dark:${shade(m.color,-13)}">${m.letter}</div>
      <div>
        <div class="sel-name">${esc(m.name)}</div>
        <div class="sel-sub">${m.owner ? `<b>${esc(m.owner)}</b> 님의 피클` : '담당자 미지정'} · ${ROOMS[m.room].name}</div>
      </div>
      <button class="sel-close" data-deselect aria-label="선택 해제">✕</button>
    </div>

    <div class="status-chips">${statusBtns}</div>

    <div class="sel-label">방 옮기기</div>
    <div class="room-btns">${roomBtns}</div>

    <div class="sel-label">한마디 남기기</div>
    <form class="msg-form" data-msg-form="${m.id}">
      <input type="text" maxlength="40" placeholder="말풍선으로 띄울 메시지" value="" autocomplete="off" />
      <button type="submit" aria-label="보내기">↗</button>
    </form>

    <div class="sel-actions">
      <button class="btn ghost" data-edit="${m.id}">편집</button>
      <button class="btn ghost" data-remove="${m.id}">내보내기</button>
    </div>
  </div>`;
}

function inviteUrl(){
  const u = new URL(location.origin + location.pathname);
  u.searchParams.set('room', roomCode);
  return u.toString();
}

/* ---------- 선택 / 이동 / 메시지 ---------- */
function select(id){
  selectedId = id;
  renderAll();
  const el = nodes.get(id);
  if (el) el.classList.add('show-bubble');
  const card = $('#selCard');
  if (card && window.innerWidth <= 980) card.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function moveMember(id, room){
  const m = state.members.find(x => x.id === id);
  if (!m || m.room === room) return;
  const el = nodes.get(id);
  if (el) el.dataset.moved = '1';
  m.room = room;
  const slot = pickSlot(room, id);
  m.x = slot[0]; m.y = slot[1];
  save();
  renderAll();
  toast(`${m.name} → ${ROOMS[room].name}`);
}

/* 방 안에서 겹치지 않는 자리 고르기 */
function pickSlot(room, id){
  const taken = state.members.filter(m => m.room === room && m.id !== id).map(m => [m.x, m.y]);
  const list = SLOTS[room] || SLOTS.office;
  let best = list[0], bestD = -1;
  for (const p of list){
    const d = taken.length ? Math.min(...taken.map(t => Math.hypot(t[0]-p[0], t[1]-p[1]))) : 999;
    if (d > bestD){ bestD = d; best = p; }
  }
  return best;
}

function say(id, text){
  const m = state.members.find(x => x.id === id);
  if (!m || !text.trim()) return;
  m.msg = text.trim().slice(0, 40);
  m.msgAt = now();
  state.log.push({ id:uid(), text:m.msg, by:m.name, at:now() });
  if (state.log.length > 80) state.log = state.log.slice(-80);
  save();
  renderAll();
  const el = nodes.get(id);
  if (el) el.classList.add('show-bubble');
  toast('말풍선을 띄웠어요');
}

/* ---------- 모달: 피클 ---------- */
const modal = $('#modal');
let editingId = null;

function buildPickers(){
  const lg = $('#letterGrid');
  lg.innerHTML = LETTERS.map(l => `<button	type="button" data-letter="${l}">${l}</button>`).join('');
  const cg = $('#colorGrid');
  cg.innerHTML = COLORS.map(c => `<button type="button" data-color="${c}" style="background:${c}"></button>`).join('');
  const sg = $('#statusGrid');
  sg.innerHTML = STATUS.map(s => `<button type="button" data-statusval="${s.key}" style="--sc:${s.color};--sc-soft:${s.soft};--sc-ink:${shade(s.color,-22)}">${s.key}</button>`).join('');

  lg.addEventListener('click', e => {
    const b = e.target.closest('[data-letter]'); if (!b) return;
    $('#pickleForm').elements.letter.value = b.dataset.letter;
    $$('#letterGrid button').forEach(x => x.classList.toggle('on', x === b));
  });
  cg.addEventListener('click', e => {
    const b = e.target.closest('[data-color]'); if (!b) return;
    $('#pickleForm').elements.color.value = b.dataset.color;
    $$('#colorGrid button').forEach(x => x.classList.toggle('on', x === b));
  });
  sg.addEventListener('click', e => {
    const b = e.target.closest('[data-statusval]'); if (!b) return;
    $('#pickleForm').elements.status.value = b.dataset.statusval;
    $$('#statusGrid button').forEach(x => x.classList.toggle('on', x === b));
  });
}

function paintPickerSelection(){
  const f = $('#pickleForm');
  const el = f.elements;
  $$('#letterGrid button').forEach(b => b.classList.toggle('on', b.dataset.letter === el.letter.value));
  $$('#colorGrid button').forEach(b => b.classList.toggle('on', b.dataset.color === el.color.value));
  $$('#statusGrid button').forEach(b => b.classList.toggle('on', b.dataset.statusval === el.status.value));
}

function openModal(m = null){
  const f = $('#pickleForm');
  editingId = m ? m.id : null;
  $('#modalTitle').textContent = m ? '피클 편집' : '새 피클 맞이하기';
  $('#savePickle').textContent = m ? '저장' : '들이기';
  const el = f.elements;
  el.id.value = m ? m.id : '';
  el.name.value  = m ? m.name : '';
  el.owner.value = m ? m.owner : '';
  el.msg.value   = m ? m.msg : '';
  el.letter.value = m ? m.letter : LETTERS[3];
  el.color.value  = m ? m.color : COLORS[Math.floor(Math.random() * COLORS.length)];
  el.status.value = m ? m.status : '업무 중';
  el.room.value   = m ? m.room : 'office';
  paintPickerSelection();
  modal.classList.add('on');
  modal.setAttribute('aria-hidden', 'false');
  setTimeout(() => f.elements.name.focus(), 220);
}
function closeModal(){
  modal.classList.remove('on');
  modal.setAttribute('aria-hidden', 'true');
}

$('#pickleForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const F = f.elements;
  const name = F.name.value.trim();
  if (!name) return;
  if (editingId){
    const m = state.members.find(x => x.id === editingId);
    if (m){
      const oldMsg = m.msg;
      Object.assign(m, {
        name, owner:F.owner.value.trim(), letter:F.letter.value, color:F.color.value,
        status:F.status.value, msg:F.msg.value.trim(),
        msgAt: F.msg.value.trim() !== oldMsg ? now() : m.msgAt
      });
      const el = nodes.get(m.id); if (el) el.dataset.moved = '1';
      if (m.room !== F.room.value){
        const slot = pickSlot(F.room.value, m.id);
        m.room = F.room.value; m.x = slot[0]; m.y = slot[1];
      }
    }
    toast('피클 정보를 고쳤어요');
  } else {
    const slot = pickSlot(F.room.value, null);
    const m = {
      id:uid(), name, owner:F.owner.value.trim(), letter:F.letter.value, color:F.color.value,
      status:F.status.value, msg:F.msg.value.trim(), msgAt: F.msg.value.trim() ? now() : 0,
      room:F.room.value, x:slot[0], y:slot[1]
    };
    state.members.push(m);
    nodes.set(m.id, null);
    selectedId = m.id;
    if (m.msg) state.log.push({ id:uid(), text:`${m.name} 님이 들어왔어요 — ${m.msg}`, by:m.name, at:now() });
    else state.log.push({ id:uid(), text:`${m.name} 님이 들어왔어요!`, by:m.name, at:now() });
    toast(`${name} 님을 맞이했어요`);
  }
  save();
  renderAll();
  closeModal();
});

/* ---------- 입력: 할 일 / 안건 ---------- */
$$('[data-todo-form]').forEach(form => {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const input = form.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    state.todos.push({ id:uid(), text:text.slice(0,60), by: state.members.find(m=>m.id===selectedId)?.name || '나', done:false, at:now() });
    input.value = '';
    save(); renderAll(); toast('할 일을 추가했어요');
  });
});
$$('[data-agenda-form]').forEach(form => {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const input = form.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    const by = state.members.find(m=>m.id===selectedId)?.name || '나';
    state.agendas.push({ id:uid(), text:text.slice(0,60), by, at:now() });
    state.log.push({ id:uid(), text:`안건 올림: ${text}`, by, at:now() });
    input.value = '';
    save(); renderAll(); toast('안건을 올렸어요');
  });
});

/* ---------- 전역 이벤트 ---------- */
document.addEventListener('click', e => {
  const t = e.target;

  // 할 일 체크 / 삭제
  const chk = t.closest('[data-check]');
  if (chk){
    const item = state.todos.find(x => x.id === chk.dataset.check);
    if (item){ item.done = chk.checked; save(); renderAll(); }
    return;
  }
  const del = t.closest('[data-del]');
  if (del){
    state.todos = state.todos.filter(x => x.id !== del.dataset.del);
    save(); renderAll(); return;
  }
  const agDel = t.closest('[data-agenda] .del');
  if (agDel){ /* 안건은 카드에서 바로 삭제하지 않고 hover용 자리만 */ }

  // 멤버 선택
  const pick = t.closest('[data-pick]');
  if (pick){ select(pick.dataset.pick); return; }

  // 방 이동
  const mv = t.closest('[data-move]');
  if (mv){ moveMember(mv.dataset.for, mv.dataset.move); return; }

  // 상태 변경
  const st = t.closest('[data-status]');
  if (st){
    const m = state.members.find(x => x.id === st.dataset.for);
    if (m){ m.status = st.dataset.status; save(); renderAll(); }
    return;
  }

  // 편집 / 삭제
  const ed = t.closest('[data-edit]');
  if (ed){ const m = state.members.find(x => x.id === ed.dataset.edit); if (m) openModal(m); return; }

  const rm = t.closest('[data-remove]');
  if (rm){
    const m = state.members.find(x => x.id === rm.dataset.remove);
    if (!m) return;
    if (rm.dataset.armed === '1'){
      state.members = state.members.filter(x => x.id !== m.id);
      state.log.push({ id:uid(), text:`${m.name} 님이 사무실을 떠났어요`, by:m.name, at:now() });
      selectedId = null;
      const el = nodes.get(m.id); if (el) el.remove(); nodes.delete(m.id);
      save(); renderAll(); toast('피클을 내보냈어요');
    } else {
      rm.dataset.armed = '1'; rm.textContent = '정말?';
      setTimeout(() => { rm.dataset.armed = ''; rm.textContent = '내보내기'; }, 2600);
    }
    return;
  }

  if (t.closest('[data-deselect]')){ selectedId = null; renderAll(); return; }

  // 복사 / 설정
  if (t.closest('[data-copy-invite]') || t.closest('#roomChip')){
    copy(inviteUrl(), '초대 링크를 복사했어요');
    return;
  }
  if (t.closest('[data-open-settings]') || t.closest('#syncPill')){ openSettings(); return; }
  if (t.closest('[data-goto-agenda]')){
    const target = $$('.side-title').find(el => el.textContent.includes('대화 로그'));
    if (target) target.scrollIntoView({ behavior:'smooth', block:'start' });
    return;
  }
  if (t.closest('[data-close]')){ closeModal(); closeSettings(); return; }
  if (t.closest('#addBtn')){ openModal(); return; }
  if (t.closest('#themeBtn')){ toggleTheme(); return; }
  if (t.closest('#settingsBtn')){ openSettings(); return; }

  // 방 클릭 → 선택된 피클 이동
  const room = t.closest('.room');
  if (room && selectedId && !t.closest('.board-card')){
    moveMember(selectedId, room.dataset.room);
  }
});

document.addEventListener('submit', e => {
  const f = e.target.closest('[data-msg-form]');
  if (!f) return;
  e.preventDefault();
  const input = f.querySelector('input');
  say(f.dataset.msgForm, input.value);
  input.value = '';
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape'){ closeModal(); closeSettings(); selectedId = null; renderAll(); }
});

/* ---------- 테마 ---------- */
function applyTheme(t){
  document.documentElement.dataset.theme = t;
  localStorage.setItem(THK, t);
  $('#themeBtn').textContent = t === 'night' ? '☀️' : '🌙';
  $('meta[name=theme-color]').setAttribute('content', t === 'night' ? '#191823' : '#f3ece0');
}
function toggleTheme(){
  const t = document.documentElement.dataset.theme === 'night' ? 'day' : 'night';
  applyTheme(t);
  toast(t === 'night' ? '밤 모드 🌙' : '낮 모드 ☀️');
}

/* ---------- 설정 ---------- */
const sm = $('#settingsModal');
function openSettings(){
  $('#fbUrl').value = fb.url;
  $('#inviteLink').value = inviteUrl();
  $('#syncState').textContent = fb.url ? '연결됨 · 실시간으로 동기화하고 있어요' : '아직 연결하지 않았어요 (이 기기에만 저장)';
  $('#syncState').className = 'sync-state ' + (fb.url ? 'ok' : '');
  sm.classList.add('on'); sm.setAttribute('aria-hidden', 'false');
}
function closeSettings(){ sm.classList.remove('on'); sm.setAttribute('aria-hidden', 'true'); }

$('#fbConnect').addEventListener('click', async () => {
  const url = fbBase($('#fbUrl').value);
  const st = $('#syncState');
  if (!url){ st.textContent = 'URL을 입력해 주세요'; st.className = 'sync-state err'; return; }
  st.textContent = '연결 확인 중…'; st.className = 'sync-state';
  try{
    const r = await fetch(`${url}/.json?shallow=true`, { cache:'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    await r.json();
    fb.url = url;
    localStorage.setItem(FBK, url);
    fb.lastPushed = 0;
    st.textContent = '연결 성공! 이제부터 실시간으로 함께 씁니다';
    st.className = 'sync-state ok';
    startSync();
    pushNow();
    toast('실시간 합동 모드 시작');
    setTimeout(closeSettings, 900);
  } catch(err){
    st.textContent = '연결할 수 없어요. URL과 데이터베이스 규칙(.read/.write 허용)을 확인해 주세요';
    st.className = 'sync-state err';
  }
});
$('#fbDisconnect').addEventListener('click', () => {
  fb.url = '';
  localStorage.removeItem(FBK);
  clearInterval(pollTimer);
  setSync('off', '이 기기에만 저장');
  $('#syncState').textContent = '연결을 해제했어요';
  $('#syncState').className = 'sync-state';
  toast('로컬 모드로 돌아왔어요');
});
$('#copyInvite').addEventListener('click', () => copy(inviteUrl(), '초대 링크를 복사했어요'));

/* ---------- 토스트 / 복사 ---------- */
let toastTimer = null;
function toast(msg){
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2100);
}
async function copy(text, msg){
  try{
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch(e){
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(msg); } catch(_){ toast('복사에 실패했어요'); }
    ta.remove();
  }
}

/* ---------- 시작 ---------- */
function boot(){
  applyTheme(localStorage.getItem(THK) || 'day');
  buildPickers();
  load();
  renderAll();
  const sel = new URLSearchParams(location.search).get('pickle');
  if (sel && state.members.some(m => m.id === sel)) select(sel);

  if (fb.url){
    fb.url = fbBase(fb.url);
    setSync('live', '실시간 공유 중');
    startSync();
  } else {
    setSync('off', '이 기기에만 저장');
  }

  // 말풍선 자동 숨김 타이머
  setInterval(() => {
    state.members.forEach(m => {
      const el = nodes.get(m.id);
      if (!el) return;
      const fresh = m.msg && now() - m.msgAt < 9000;
      if (!fresh && m.id !== selectedId) el.classList.remove('show-bubble');
    });
  }, 1500);
}

/* 자체 점검용 (콘솔 에러 확인) */
window.__pickleErrors = [];
window.addEventListener('error', e => window.__pickleErrors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => window.__pickleErrors.push('rejection: ' + String(e.reason)));

boot();
})();
