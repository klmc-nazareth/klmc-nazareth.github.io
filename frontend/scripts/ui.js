/* 하단 메뉴·최근 검색어·당겨서 새로고침·입력 오류 표시·숫자 굴리기 */
'use strict';

/* ── 하단 메뉴 ───────────────────────────────── */
var navListTab = '';   // 마지막으로 보던 명단 탭 (하단 '명단'을 누르면 돌아갈 곳)

// 검색창과 파트 탭이 보이는 명단(찬양·공지 포함) 화면인지
function isListTab(key) {
  return key !== 'history' && key !== 'rules' && key !== 'me' && key !== 'edit';
}

function syncNav() {
  if (!elNav) return;
  if (state.tab && isListTab(state.tab)) navListTab = state.tab;
  var on = statsState.open ? 'stats'
    : (state.tab === 'history' || state.tab === 'rules') ? 'choir'
    : (state.tab === 'me' || state.tab === 'edit') ? 'me' : 'list';
  // 내 정보 화면에서는 '맨 위로' 버튼이 저장 버튼을 가리므로 숨깁니다.
  document.body.classList.toggle('no-top', on === 'me');
  var btns = elNav.querySelectorAll('[data-nav]');
  for (var i = 0; i < btns.length; i++) {
    var is = btns[i].getAttribute('data-nav') === on;
    btns[i].classList.toggle('on', is);
    if (is) btns[i].setAttribute('aria-current', 'page');
    else btns[i].removeAttribute('aria-current');
  }
}

function goNav(key) {
  if (!DATA) return;
  closeRecent();
  if (key === 'stats') {
    if (statsState.open) { try { elStats.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* 무시 */ } }
    else openStatsView();
    return;
  }
  function move() {
    var cur = state.tab;
    if (key === 'choir') { if (cur !== 'history' && cur !== 'rules') switchTab('history'); }
    else if (key === 'me') { if (cur !== 'me') switchTab('me'); }
    else if (!isListTab(cur)) {
      var ok = tabs.some(function (t) { return t.key === navListTab; });
      switchTab(ok ? navListTab : tabs[0].key);
    } else if (!wasStats) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  var wasStats = statsState.open;
  if (!wasStats) { move(); return; }
  closeStatsView();
  // 내 정보 수정 위에 통계를 연 경우: 히스토리를 두 칸 비워야 하므로 통계 칸이 빠진 뒤에 옮겨 갑니다.
  if (state.tab === 'edit') setTimeout(move, 80);
  else move();
}

/* ── 최근 검색어 (이 기기에만 저장, 로그아웃하면 지움) ── */
var RECENT_KEY = 'nasaret_recent_q';

function readRecent() {
  try {
    var a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 5) : [];
  } catch (e) { return []; }
}
function addRecent(q) {
  var v = String(q || '').trim();
  if (!v || state.tab === 'worship') return;
  var a = [v].concat(readRecent().filter(function (x) { return x !== v; })).slice(0, 5);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(a)); } catch (e) { /* 무시 */ }
}
function clearRecent() {
  try { localStorage.removeItem(RECENT_KEY); } catch (e) { /* 무시 */ }
}
function closeRecent() { if (elRecent) elRecent.hidden = true; }

function syncRecent() {
  if (!elRecent) return;
  var list = (document.activeElement === elQ && !elQ.value && state.tab !== 'worship') ? readRecent() : [];
  elRecent.hidden = !list.length;
  if (list.length) {
    elRecent.innerHTML = '<p>최근 검색어</p><div>' + list.map(function (x) {
      return '<button type="button" data-recent="' + esc(x) + '">' + esc(x) + '</button>';
    }).join('') + '</div>';
  }
}

function clearSearch() {
  elQ.value = '';
  elQC.hidden = true;
  state.q = '';
  if (DATA) render();
}

/* ── 입력칸 표시: 틀리면 흔들고 빨갛게, 맞게 고치면 초록 ── */
function fieldBox(input) { return input && input.closest ? input.closest('.lg-field, .edit-field') : null; }

function clearFieldMark(input) {
  var box = fieldBox(input);
  if (!box) return;
  box.classList.remove('bad', 'good', 'shake');
  input.removeAttribute('aria-invalid');
  var msg = box.querySelector('.fielderr');
  if (msg) msg.parentNode.removeChild(msg);
}

// shake=true: 제출할 때 틀린 칸. shake=false: 고치는 중에 다시 검사 (text 가 비면 맞는 값)
function markField(input, shake, text) {
  var box = fieldBox(input);
  if (!box) return;
  clearFieldMark(input);
  if (!shake && !text) { box.classList.add('good'); return; }
  box.classList.add('bad');
  input.setAttribute('aria-invalid', 'true');
  if (text) {
    var p = document.createElement('p');
    p.className = 'fielderr';
    p.setAttribute('role', 'alert');
    p.textContent = text;
    box.appendChild(p);
  }
  if (shake) {
    void box.offsetWidth;   // 연달아 눌러도 다시 흔들리도록
    box.classList.add('shake');
  }
}

/* ── 숫자 굴리기 ─────────────────────────────── */
function rollNumber(el, from, to) {
  var len = Math.max(String(from).length, String(to).length);
  var a = String(from), b = String(to);
  while (a.length < len) a = '0' + a;
  while (b.length < len) b = '0' + b;
  var strip = '';
  for (var n = 0; n < 10; n++) strip += '<span>' + n + '</span>';
  var html = '';
  for (var i = 0; i < len; i++) {
    var left = len - i;
    if (i && left % 3 === 0) html += '<span class="sep" style="' + (to < Math.pow(10, left) ? 'width:0' : '') + '">,</span>';
    html += '<span data-w="' + (left > 1 && to < Math.pow(10, left - 1) ? 0 : .62) + '" style="width:' + (left > 1 && from < Math.pow(10, left - 1) ? 0 : .62) + 'em">' +
      '<i style="transition-delay:' + (i * 45) + 'ms;transform:translateY(' + (-1.1 * Number(a.charAt(i))).toFixed(1) + 'em)">' + strip + '</i></span>';
  }
  el.classList.add('roll');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', Number(to).toLocaleString('ko-KR'));
  el.innerHTML = html;
  void el.offsetWidth;
  var cols = el.querySelectorAll('[data-w]');
  for (var c = 0; c < cols.length; c++) {
    cols[c].style.width = cols[c].getAttribute('data-w') + 'em';
    cols[c].firstChild.style.transform = 'translateY(' + (-1.1 * Number(b.charAt(c))).toFixed(1) + 'em)';
  }
}

/* ── 명단이 처음 열릴 때 보이는 7명만 차례로 나타남 ── */
function introCards() {
  var cards = elBody.querySelectorAll('.card');
  for (var i = 0; i < cards.length && i < 7; i++) {
    cards[i].style.animationDelay = (i * 80) + 'ms';
    cards[i].classList.add('come');
  }
}

/* ── 당겨서 새로고침 ──────────────────────────── */
var elPtr = document.getElementById('ptr');
var ptrDrag = null;
var PTR_GO = 48;    // 이만큼 내려오면 놓았을 때 새로고침
var PTR_MAX = 84;

function ptrSet(h, text) {
  if (!elPtr) return;
  elPtr.style.height = h + 'px';
  if (text !== undefined) elPtr.querySelector('span').textContent = text;
}
function ptrDone() {
  if (!elPtr) return;
  elPtr.classList.add('end');
  elPtr.classList.remove('busy');
  ptrSet(0);
}
function ptrAllowed() {
  return !!DATA && !refreshing && state.tab !== 'edit' && !statsState.open && !adminState.open &&
    (!elMM || elMM.hidden) && (!elWM || elWM.hidden) && document.activeElement !== elQ;
}

function bindPtr() {
  if (!elPtr || !elMain) return;
  elMain.addEventListener('touchstart', function (e) {
    ptrDrag = (e.touches.length === 1 && window.pageYOffset <= 0 && ptrAllowed())
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, h: 0 } : null;
  }, { passive: true });
  elMain.addEventListener('touchmove', function (e) {
    if (!ptrDrag) return;
    var dx = e.touches[0].clientX - ptrDrag.x, dy = e.touches[0].clientY - ptrDrag.y;
    if (!ptrDrag.on) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { ptrDrag = null; return; }
      if (dy < -4) { ptrDrag = null; return; }
      if (dy < 8) return;
      ptrDrag.on = true;
      elPtr.classList.remove('end');
    }
    if (e.cancelable) e.preventDefault();
    ptrDrag.h = Math.max(0, Math.min(PTR_MAX, dy * 0.5));
    ptrSet(ptrDrag.h, ptrDrag.h >= PTR_GO ? '놓으면 새로고침' : '아래로 당겨 새로고침');
  }, { passive: false });
  function end(e) {
    var d = ptrDrag;
    ptrDrag = null;
    if (!d || !d.on) return;
    elPtr.classList.add('end');
    if (e.type === 'touchend' && d.h >= PTR_GO) {
      elPtr.classList.add('busy');
      ptrSet(56, '새 명단을 받는 중');
      refresh();
    } else ptrSet(0);
  }
  elMain.addEventListener('touchend', end, { passive: true });
  elMain.addEventListener('touchcancel', end, { passive: true });
}

/* ── 큰 글씨로 보기 (이 휴대폰에만 저장, 첫 적용은 index.html 맨 위) ── */
var BIG_KEY = 'nasaret_big_text';
function isBigText() { return document.documentElement.classList.contains('big'); }
function toggleBigText(btn) {
  var on = !isBigText();
  document.documentElement.classList.toggle('big', on);
  btn.setAttribute('aria-checked', on ? 'true' : 'false');
  try { if (on) localStorage.setItem(BIG_KEY, '1'); else localStorage.removeItem(BIG_KEY); } catch (e) { /* 무시 */ }
}

/* ── 다크모드 (이 휴대폰에만 저장, 첫 적용은 index.html 맨 위) ── */
var DARK_KEY = 'nasaret_dark';
var DARK_MS = 480;
var darkMoving = false;
function isDark() { return document.documentElement.classList.contains('dark'); }

function applyDark(on) {
  var root = document.documentElement;
  root.classList.add('theme-swap');          // 색이 바뀌는 순간 다른 움직임이 섞이지 않게
  root.classList.toggle('dark', on);
  var btn = document.querySelector('[data-me="dark"]');
  if (btn) btn.setAttribute('aria-checked', on ? 'true' : 'false');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
  void root.offsetWidth;
  root.classList.remove('theme-swap');
}

// 스위치 가운데에서 화면의 가장 먼 모서리까지 커지는 원
function waveFrames(x, y, w, h) {
  var r = Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  return { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'] };
}

function toggleDark(btn) {
  if (darkMoving) return;
  var on = !isDark();
  try { if (on) localStorage.setItem(DARK_KEY, '1'); else localStorage.removeItem(DARK_KEY); } catch (e) { /* 무시 */ }

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var root = document.documentElement;
  if (still || !root.animate) { applyDark(on); return; }

  var b = (btn.querySelector('.sw') || btn).getBoundingClientRect();
  var x = b.left + b.width / 2, y = b.top + b.height / 2;
  var w = window.innerWidth, h = window.innerHeight;
  var opt = { duration: DARK_MS, easing: 'ease-out', fill: 'both' };
  darkMoving = true;
  function done() { darkMoving = false; }

  if (document.startViewTransition) {
    var vt = document.startViewTransition(function () { applyDark(on); });
    vt.ready.then(function () {
      // 안드로이드는 주소창까지 한 장으로 찍으므로 그 높이만큼 가운데를 내립니다.
      var full = parseFloat(getComputedStyle(root, '::view-transition').height) || h;
      var bar = /Android/i.test(navigator.userAgent) ? Math.max(0, full - h) : 0;
      opt.pseudoElement = '::view-transition-new(root)';
      root.animate(waveFrames(x, y + bar, w, Math.max(full, h)), opt);
    }).catch(function () { /* 전환을 건너뛰어도 색은 이미 바뀜 */ });
    vt.finished.then(done, done);
    return;
  }

  // 지원하지 않는 브라우저: 새 색을 입힌 같은 화면을 위에 겹쳐 놓고 원으로 드러냅니다.
  var wave = document.createElement('div');
  wave.className = 'theme-wave ' + (on ? 'theme-dark' : 'theme-light');
  wave.setAttribute('aria-hidden', 'true');
  wave.inert = true;
  for (var i = 0; i < document.body.children.length; i++) {
    var el = document.body.children[i];
    if (el.hidden || /^(SCRIPT|STYLE|NOSCRIPT|IFRAME)$/.test(el.tagName)) continue;
    wave.appendChild(el.cloneNode(true));
  }
  var sw = wave.querySelector('[data-me="dark"]');
  if (sw) sw.setAttribute('aria-checked', on ? 'true' : 'false');
  document.body.appendChild(wave);
  wave.scrollTop = window.pageYOffset;
  var move = wave.animate(waveFrames(x, y, w, h), opt);
  move.onfinish = move.oncancel = function () { applyDark(on); wave.remove(); done(); };
}

/* ── 이벤트 ─────────────────────────────────── */
// 본문 클릭 중 이 파일이 맡는 것이면 처리하고 true 를 돌려줍니다. (main.js 의 본문 클릭 처리에서 먼저 부름)
function onUiBodyClick(e) {
  var t = e.target.closest ? e.target.closest('[data-bdw], [data-bd-mid], [data-seg], [data-me], [data-qclear]') : null;
  if (!t) return false;
  if (t.hasAttribute('data-bdw')) toggleBdayWeek();
  else if (t.hasAttribute('data-bd-mid')) openMemberModal(t.getAttribute('data-bd-mid'));
  else if (t.hasAttribute('data-seg')) { if (t.getAttribute('data-seg') !== state.tab) switchTab(t.getAttribute('data-seg')); }
  else if (t.hasAttribute('data-qclear')) clearSearch();
  else {
    var act = t.getAttribute('data-me');
    if (act === 'edit') openEditView();
    else if (act === 'admin') openAdminPassModal();
    else if (act === 'big') toggleBigText(t);
    else if (act === 'dark') toggleDark(t);
    else if (act === 'logout') logout();
  }
  return true;
}

function bindUiEvents() {
  if (elRefresh) elRefresh.addEventListener('click', refresh);
  if (elNav) elNav.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-nav]') : null;
    if (b) goNav(b.getAttribute('data-nav'));
  });
  if (elQ) {
    elQ.addEventListener('focus', syncRecent);
    elQ.addEventListener('blur', closeRecent);
    elQ.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      addRecent(elQ.value);
      elQ.blur();   // 키보드를 내려 결과가 보이게 합니다
    });
  }
  if (elRecent) {
    // 누르는 순간 검색창 포커스가 빠지면 목록이 먼저 닫히므로 막습니다.
    elRecent.addEventListener('mousedown', function (e) { e.preventDefault(); });
    elRecent.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-recent]') : null;
      if (!b) return;
      elQ.value = b.getAttribute('data-recent');
      elQC.hidden = false;
      state.q = elQ.value;
      addRecent(state.q);
      closeRecent();
      elQ.blur();
      if (DATA) render();
      window.scrollTo(0, 0);
    });
  }
  [[elLgName, 1], [elLgLast4, 4], [elLgBirth, 6], [elLgCode, 1]].forEach(function (x) {
    if (x[0]) x[0].addEventListener('input', function () {
      var box = fieldBox(x[0]);
      if (!box || !box.classList.contains('bad')) return;
      if (String(x[0].value).trim().length >= x[1]) markField(x[0], false, '');
    });
  });
  bindPtr();
}
