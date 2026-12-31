/* 단원 명단·검색·연혁·규범·단원 상세 모달·사진 확대 */
'use strict';

/* ── 이번 주 생일 배지 ───────────────────────── */
// 이번 주 생일이면 '축하해요! 12/24', 오늘 당일이면 '오늘 축하해요! 12/24'를 돌려줍니다. (날짜는 양력)
function bdayBadgeHTML(bd) {
  if (!bd || !bd.isWeek) return '';
  return '<div class="bday">' + (bd.isToday ? '오늘 축하해요! ' : '축하해요! ') + esc(bd.solarLabel) + '</div>';
}

/* 명단 맨 위의 이번 주 생일 한 줄. 누르면 얼굴이 옆으로 펼쳐지고, 펼친 얼굴을 누르면 상세가 열립니다. */
var bdayWeekCache = { data: null, day: '', list: [] };
function bdayWeekList() {
  var t = bdaySeoulToday_();
  var day = t.y + '-' + t.m + '-' + t.d;
  if (bdayWeekCache.data === DATA && bdayWeekCache.day === day) return bdayWeekCache.list;
  var seen = {}, list = [];
  allMembers().forEach(function (m) {
    var k = memberUniqueKey(m);
    if (seen[k]) return;
    var bd = birthWeekInfo(m.birth);
    if (!bd) return;
    seen[k] = true;
    list.push({ m: m, bd: bd, i: list.length });
  });
  list.sort(function (a, b) { return (b.bd.isToday ? 1 : 0) - (a.bd.isToday ? 1 : 0) || a.i - b.i; });
  bdayWeekCache = { data: DATA, day: day, list: list };
  return list;
}

function bdayWeekHTML() {
  var list = bdayWeekList();
  if (!list.length) return '';
  var open = state.bdOpen;
  var today = list.filter(function (x) { return x.bd.isToday; });
  var shown = Math.min(3, list.length), extra = list.length - shown;
  var title, sub;
  if (today.length) {
    title = today.length > 1 ? '오늘 생일 ' + today.length + '명' : '오늘 ' + today[0].m.name + ' 생일';
    sub = '이번 주 모두 ' + list.length + '명';
  } else {
    title = '이번 주 생일 ' + list.length + '명';
    sub = list.map(function (x) { return x.m.name; }).join(', ');
  }
  var faces = list.map(function (x, i) {
    var m = x.m, ph = m.photo ? thumbUrl(m.photo) : '';
    return '<button type="button" class="bdw-p" data-bd-mid="' + esc(m._id) + '" tabindex="' + (open ? 0 : -1) + '" aria-label="' + esc(m.name) + ' 상세 보기"' +
        ' style="--i:' + i + ';--c:' + Math.min(i, 3) + ';z-index:' + (i < 3 ? i + 1 : 0) + (i > 2 ? ';opacity:0' : '') + '">' +
        '<span class="bdw-a"><span aria-hidden="true">' + esc(initial(m.name)) + '</span>' + (ph ? '<img src="' + esc(ph) + '" alt="" decoding="async">' : '') + '</span>' +
        '<b>' + esc(m.name) + '</b><small>' + (x.bd.isToday ? '오늘' : esc(x.bd.solarLabel)) + '</small>' +
      '</button>';
  }).join('');
  return '<div class="bdw' + (open ? ' open' : '') + '" id="bdw" style="--n:' + (shown + (extra ? 1 : 0)) + '">' +
      '<button type="button" class="bdw-t" data-bdw aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="이번 주 생일 ' + list.length + '명">' +
        '<span class="bdw-txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
        '<svg class="ic bdw-ar" aria-hidden="true"><use href="#i-up"/></svg>' +
      '</button>' +
      '<div class="bdw-l">' + faces + '</div>' +
      (extra ? '<span class="bdw-a bdw-more" aria-hidden="true">+' + extra + '</span>' : '') +
    '</div>';
}

function toggleBdayWeek() {
  var box = document.getElementById('bdw');
  if (!box) return;
  state.bdOpen = !state.bdOpen;
  box.classList.toggle('open', state.bdOpen);
  box.querySelector('.bdw-t').setAttribute('aria-expanded', state.bdOpen ? 'true' : 'false');
  var ps = box.querySelectorAll('.bdw-p');
  for (var i = 0; i < ps.length; i++) ps[i].tabIndex = state.bdOpen ? 0 : -1;
  if (!state.bdOpen) box.querySelector('.bdw-l').scrollLeft = 0;
}

/* ── 카드 ───────────────────────────────────── */
function cardHTML(m, showGroup, groupLabel) {
  var role = [m.duty, m.part, m.pos].filter(Boolean).join(' · ');
  var photo = thumbUrl(m.photo);
  var bd = birthWeekInfo(m.birth);
  var cardCls = 'card' + (bd ? ' is-bday' : '');
  var rows = '';

  if (m.home) rows += '<div class="rw"><span class="k">자택</span><span class="v">' + esc(m.home) + '</span></div>';
  // 서버(Code.gs)의 ADDRESS_MODE 가 'district' 면 시/구까지만 내려오므로 '지역'으로 표시합니다.
  if (m.addr) rows += '<div class="rw"><span class="k">' + ((DATA && DATA.addressMode === 'district') ? '지역' : '주소') + '</span><span class="v">' + esc(m.addr) + '</span></div>';
  if (m.birth) rows += '<div class="rw"><span class="k">생년월일</span><span class="v">' + esc(m.birth) + '</span></div>';

  var tel = m.phone
    ? '<a class="tel" href="tel:' + esc(telHref(m.phone)) + '"><svg class="ic" aria-hidden="true"><use href="#i-phone"/></svg>' + esc(m.phone) + '</a>'
    : '<div class="rw"><span class="k">휴대폰</span><span class="v">번호 없음</span></div>';

  return '<article class="' + cardCls + '" data-mid="' + esc(m._id || '') + '" tabindex="0">' +
      '<div class="ava">' +
        '<span class="ini" aria-hidden="true">' + esc(initial(m.name)) + '</span>' +
        (photo ? '<img src="' + esc(photo) + '" data-full="' + esc(m.photo) + '" alt="' + esc(m.name) + ' 사진" loading="lazy" decoding="async">' : '') +
      '</div>' +
      '<div class="meta">' +
        '<div class="nm">' + (showGroup && (groupLabel || m.group) ? '<span class="gtag">' + esc(groupLabel || m.group) + '</span>' : '') + '<span>' + esc(m.name) + '</span>' + (role ? '<span class="role">' + esc(role) + '</span>' : '') + '</div>' +
        bdayBadgeHTML(bd) +
        tel +
        (rows ? '<div class="rows">' + rows + '</div>' : '') +
      '</div>' +
    '</article>';
}

/* ── 탭 ─────────────────────────────────────── */
function buildTabs(data) {
  var parts = (data.tabs || []).map(function (t) {
    return { key: t.key, label: t.label, count: t.count };
  });
  var list = [];
  // '찬양·공지'는 임원 탭 바로 옆에 두어 눈에 잘 띄게 합니다.
  if (parts.length) list.push(parts[0]);
  // APP_CONFIG.features.worshipTab 이 true일 때만 보입니다. (지금은 꺼 둠)
  if (featureOn('worshipTab')) list.push({ key: 'worship', label: '찬양·공지', count: 0 });
  for (var i = 1; i < parts.length; i++) list.push(parts[i]);
  list.push({ key: 'history', label: '연혁', count: 0 });
  list.push({ key: 'rules', label: '규범', count: 0 });
  // 연혁·규범은 하단 메뉴 '성가대', 내 정보는 하단 메뉴 '내 정보'에서 엽니다. (상단 탭 바에는 안 보임)
  return list;
}

function renderTabs() {
  var html = '';
  tabs.forEach(function (t) {
    if (t.key === 'history' || t.key === 'rules') return;
    var on = (t.key === state.tab && (!state.q || state.tab === 'worship')) ? ' on' : '';
    var hasN = t.key !== 'worship';
    var n = (hasN && t.count) ? '<span class="n">' + t.count + '</span>' : '';
    html += '<button class="tab' + on + '" type="button" data-tab="' + esc(t.key) + '">' + esc(t.label) + n + '</button>';
  });
  elTabs.innerHTML = html;
}

function scrollTabIntoView(key) {
  var node = elTabs.querySelector('[data-tab="' + key + '"]');
  if (!node || !node.scrollIntoView) return;
  try { node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } catch (e) { /* 무시 */ }
}

/* ── 명단 ───────────────────────────────────── */
/* 오케스트라 탭: '오케스트라' 섹션 단원을 악기 파트(m.part)별로 나눕니다.
   '오케스트라 임원' 섹션은 그대로 '임원'으로 두고, 인원이 0명인 섹션은 숨깁니다. */
var ORCH_PART_SECTIONS = [
  { code: 'LEAD', label: '지휘' },
  { code: 'Vn1', label: '제1바이올린' },
  { code: 'Vn2', label: '제2바이올린' },
  { code: 'Va', label: '비올라' },
  { code: 'Vc', label: '첼로' },
  { code: 'Db', label: '더블베이스' },
  { code: 'Fl', label: '플루트' },
  { code: 'Ob', label: '오보에' },
  { code: 'Cl', label: '클라리넷' },
  { code: 'Hn', label: '호른' },
  { code: 'Tp', label: '트럼펫' },
  { code: 'Tb', label: '트롬본' },
  { code: 'Tim', label: '팀파니' }
];
var ORCH_VOCAL_CODES = { SOP: true, ALTO: true, ALT: true, TEN: true, BASS: true };
var ORCH_VOCAL_WORDS = ['소프라노', '엘토', '앨토', '알토', '테너', '베이스'];

function orchPartSectionLabel(m) {
  var raw = String(m && m.part || '').trim();
  var code = raw.toUpperCase();
  for (var i = 0; i < ORCH_PART_SECTIONS.length; i++) {
    if (ORCH_PART_SECTIONS[i].code.toUpperCase() === code) return ORCH_PART_SECTIONS[i].label;
  }
  if (ORCH_VOCAL_CODES[code]) return '단장·임원';
  for (var w = 0; w < ORCH_VOCAL_WORDS.length; w++) {
    if (raw.indexOf(ORCH_VOCAL_WORDS[w]) >= 0) return '단장·임원';
  }
  return '기타';
}

function buildOrchSections(tab) {
  var execMembers = [];
  var orchMembers = [];
  var others = [];
  (tab.sections || []).forEach(function (sec) {
    if (sec.label === '오케스트라 임원') {
      execMembers = execMembers.concat(sec.members || []);
    } else if (sec.label === '오케스트라') {
      orchMembers = orchMembers.concat(sec.members || []);
    } else {
      others.push(sec);
    }
  });

  var out = [];
  if (execMembers.length) out.push({ label: '임원', members: execMembers });

  var buckets = {};
  ORCH_PART_SECTIONS.forEach(function (p) { buckets[p.label] = []; });
  buckets['단장·임원'] = [];
  buckets['기타'] = [];
  orchMembers.forEach(function (m) {
    buckets[orchPartSectionLabel(m)].push(m);
  });
  ORCH_PART_SECTIONS.forEach(function (p) {
    if (buckets[p.label].length) out.push({ label: p.label, members: buckets[p.label] });
  });
  if (buckets['단장·임원'].length) out.push({ label: '단장·임원', members: buckets['단장·임원'] });
  if (buckets['기타'].length) out.push({ label: '기타', members: buckets['기타'] });
  others.forEach(function (sec) { if (sec.members && sec.members.length) out.push(sec); });
  return out;
}

function sectionsForTab(key, tab) {
  if (key === 'orch') return buildOrchSections(tab);
  return tab.sections || [];
}

function renderPart(key) {
  var tab = null;
  for (var i = 0; i < DATA.tabs.length; i++) { if (DATA.tabs[i].key === key) { tab = DATA.tabs[i]; break; } }
  if (!tab) return '<p class="empty">표시할 단원이 없습니다.</p>';

  var sections = sectionsForTab(key, tab);
  var isOrch = (key === 'orch');
  // 소그룹(섹션)이 2개 이상인 탭에만 상단 미니 칩을 표시합니다.
  var multi = sections.length >= 2;
  var active = multi ? String(state.secFilter || '') : '';
  if (active) {
    var validSec = false;
    for (var j = 0; j < sections.length; j++) { if (sections[j].label === active) { validSec = true; break; } }
    if (!validSec) { active = ''; state.secFilter = ''; }
  }

  var total = 0;
  sections.forEach(function (sec) { total += sec.members.length; });

  var html = bdayWeekHTML();
  if (multi) {
    var chipsLabel = isOrch ? '악기 파트 선택' : '소그룹 선택';
    var chipsClass = 'sec-chips' + (isOrch ? (state.secExpanded ? ' expand' : ' scroll') : '');
    var chips = '<div class="' + chipsClass + '" role="group" aria-label="' + chipsLabel + '">';
    chips += '<button type="button" class="sec-chip' + (!active ? ' on' : '') + '" data-secchip="" aria-pressed="' + (!active ? 'true' : 'false') + '">전체<em>' + total + '</em></button>';
    sections.forEach(function (sec) {
      var on = (active === sec.label);
      chips += '<button type="button" class="sec-chip' + (on ? ' on' : '') + '" data-secchip="' + esc(sec.label) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(sec.label) + '<em>' + sec.members.length + '</em></button>';
    });
    chips += '</div>';
    if (isOrch) {
      html += '<div class="sec-chipbar">' + chips +
        '<button type="button" class="sec-chips-more" data-secmore aria-expanded="' + (state.secExpanded ? 'true' : 'false') + '">' + (state.secExpanded ? '접기' : '펼치기') + '</button>' +
        '</div>';
    } else {
      html += chips;
    }
  }

  var first = true;
  sections.forEach(function (sec) {
    if (active && sec.label !== active) return;
    html += '<div class="gsec' + (first ? ' first' : '') + '"><b>' + esc(sec.label) + '</b><span>' + sec.members.length + '명</span></div>';
    first = false;
    sec.members.forEach(function (m) { html += cardHTML(m, false); });
  });
  return html || '<p class="empty">표시할 단원이 없습니다.</p>';
}

// 오케스트라 탭: 펼치기/접기 토글 (state.secExpanded)
function toggleSecExpanded(btn) {
  state.secExpanded = !state.secExpanded;
  var chips = elBody.querySelector('.sec-chips');
  if (chips) {
    chips.classList.toggle('scroll', !state.secExpanded);
    chips.classList.toggle('expand', state.secExpanded);
  }
  if (btn) {
    btn.textContent = state.secExpanded ? '접기' : '펼치기';
    btn.setAttribute('aria-expanded', state.secExpanded ? 'true' : 'false');
  }
  if (!state.secExpanded) scrollActiveSecChip();
}

// 가로 스크롤 칩 바에서 선택된 칩이 영역 안에 보이도록 좌우로 스크롤합니다.
function scrollActiveSecChip() {
  var box = elBody.querySelector('.sec-chips.scroll');
  if (!box) return;
  var chip = box.querySelector('.sec-chip.on');
  if (!chip) return;
  var br = box.getBoundingClientRect();
  var cr = chip.getBoundingClientRect();
  if (!br.width) return;
  if (cr.left >= br.left && cr.right <= br.right) return;
  var target = box.scrollLeft + (cr.left - br.left) - (br.width - cr.width) / 2;
  if (target < 0) target = 0;
  try { box.scrollLeft = target; } catch (e) { /* 무시 */ }
}

function allMembers() {
  var out = [];
  DATA.tabs.forEach(function (t) {
    t.sections.forEach(function (s) {
      s.members.forEach(function (m) { out.push(m); });
    });
  });
  return out;
}

/* 초성 검색: 'ㅎㄱㄷ' · '홍ㄱㄷ' → 홍길동. 초성은 이름에서만 찾습니다.
   (직분까지 찾으면 'ㄱㅅ'에 권사가 모두 나와 원하는 단원을 찾기 어렵습니다) */
var CHO_LIST = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
// 키보드가 이어 친 자음을 겹받침으로 합치는 경우(ㄱㅅ → ㄳ)를 다시 나눕니다.
var CHO_SPLIT = { 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };

// 이름에서 검색어가 시작하는 위치. 초성이 섞이지 않은 검색어이거나 맞지 않으면 -1.
function choIndex(name, q) {
  var s = String(q || '').replace(/\s/g, '').toLowerCase().replace(/[ㄳㄵㄶㄺ-ㅀㅄ]/g, function (c) { return CHO_SPLIT[c]; });
  if (!/[ㄱ-ㅎ]/.test(s)) return -1;
  var n = String(name || '').replace(/\s/g, '').toLowerCase();
  for (var i = 0; i + s.length <= n.length; i++) {
    var j = 0;
    while (j < s.length) {
      var code = n.charCodeAt(i + j) - 0xAC00;
      var cho = (code >= 0 && code < 11172) ? CHO_LIST.charAt(Math.floor(code / 588)) : '';
      if (s.charAt(j) !== n.charAt(i + j) && s.charAt(j) !== cho) break;
      j++;
    }
    if (j === s.length) return i;
  }
  return -1;
}

function matches(m, q) {
  var s = q.toLowerCase();
  var hay = [m.name, m.duty, m.part, m.pos, m.group, m.family].join(' ').toLowerCase();
  if (hay.indexOf(s) >= 0) return true;
  if (choIndex(m.name, q) >= 0) return true;
  var dq = digits(q);
  if (dq.length >= 2 && digits(m.phone + m.home).indexOf(dq) >= 0) return true;
  return false;
}

// 같은 사람의 중복 레코드(임원 탭 + 파트 탭 등)를 표시용으로 하나로 합칩니다.
// 비어 있는 값은 다른 레코드 값으로 채우고, 그룹은 '임원 · 소프라노1'처럼 합쳐서 보여 줍니다.
function mergeDuplicateMember(m) {
  var key = memberUniqueKey(m);
  var all = MEMBERS_BY_KEY[key] || [m];
  if (!all.length) all = [m];
  var out = {};
  Object.keys(m).forEach(function (k) { out[k] = m[k]; });
  all.forEach(function (x) {
    Object.keys(x).forEach(function (k) {
      if (k === 'group') return;
      var v = x[k];
      if ((out[k] === '' || out[k] === null || out[k] === undefined) && v !== '' && v !== null && v !== undefined) out[k] = v;
    });
  });
  var groups = [];
  var seenG = {};
  all.forEach(function (x) {
    var g = String(x.group || '').trim();
    if (g && !seenG[g]) { seenG[g] = true; groups.push(g); }
  });
  out.group = groups.length ? groups.join(' · ') : String(m.group || '');
  return out;
}

function renderSearch() {
  var q = state.q;
  var ql = q.toLowerCase();
  var found = allMembers().filter(function (m) { return matches(m, q); });
  if (!found.length) {
    return '<div class="none"><div class="em-ic"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg></div>' +
      '<h3>‘' + esc(q) + '’ 검색 결과가 없어요</h3><p>이름(초성), 직분, 파트, 전화번호로<br>다시 찾아보세요.</p>' +
      '<button class="btn" type="button" data-qclear>검색어 지우기</button></div>';
  }
  // 이름이 바로 맞는 단원을 먼저 보여 줍니다. 초성 검색은 성부터 맞는 단원이 먼저입니다.
  function rank(m) {
    if (String(m.name).toLowerCase().indexOf(ql) >= 0) return 0;
    var c = choIndex(m.name, q);
    return c === 0 ? 0 : (c > 0 ? 1 : 2);
  }
  found.sort(function (a, b) { return rank(a) - rank(b); });
  // 같은 사람이 임원 탭·파트 탭에 중복 등록되어 있어도 검색 결과 카드에는 한 번만 보여 줍니다.
  var seen = {};
  var hits = [];
  found.forEach(function (m) {
    var k = memberUniqueKey(m);
    if (seen[k]) return;
    seen[k] = true;
    hits.push(mergeDuplicateMember(m));
  });
  var html = '<div class="gsec first"><b>검색 결과</b><span>' + hits.length + '명</span></div>';
  hits.forEach(function (m) { html += cardHTML(m, true, m.group); });
  return html;
}

// 연혁 | 규범 고르기
function choirSegHTML(on) {
  return '<div class="seg" role="group" aria-label="연혁과 규범 선택">' + [['history', '연혁'], ['rules', '규범']].map(function (x) {
    return '<button type="button" data-seg="' + x[0] + '"' + (x[0] === on ? ' class="on"' : '') + ' aria-pressed="' + (x[0] === on ? 'true' : 'false') + '">' + x[1] + '</button>';
  }).join('') + '</div>';
}

/* ── 연혁 ───────────────────────────────────── */
function renderHistory() {
  var h = DATA.history || { intro: '', items: [] };
  var html = choirSegHTML('history') + '<div class="phead"><h2>' + esc(APP_CONFIG.historyTitle) + '</h2><p>' + esc(APP_CONFIG.historySub) + '</p></div>';
  if (h.intro) html += '<div class="intro">' + esc(h.intro) + '</div>';
  if (!h.items || !h.items.length) return html + '<p class="empty">연혁 자료가 없습니다.</p>';
  html += '<ol class="tl">';
  h.items.forEach(function (it) {
    html += '<li><div class="d">' + esc(it.date) + '</div>' + (it.text ? '<div class="t">' + esc(it.text) + '</div>' : '') + '</li>';
  });
  return html + '</ol>';
}

/* ── 규범 ───────────────────────────────────── */
function renderRules() {
  var r = DATA.rules || { meta: '', blocks: [] };
  var html = choirSegHTML('rules') + '<div class="phead"><h2>' + esc(APP_CONFIG.rulesTitle) + '</h2><p>' + esc(r.meta || APP_CONFIG.rulesSubDefault) + '</p></div>';
  if (!r.blocks || !r.blocks.length) return html + '<p class="empty">규범 자료가 없습니다.</p>';

  var chapters = [];
  r.blocks.forEach(function (b) { if (b.k === 'chapter') chapters.push(b.t); });
  if (chapters.length) {
    html += '<div class="chips">';
    chapters.forEach(function (t, i) { html += '<button class="chip" type="button" data-jump="ch' + i + '">' + esc(t) + '</button>'; });
    html += '</div>';
  }

  html += '<div class="paper">';
  var ci = 0;
  r.blocks.forEach(function (b) {
    var text = (b.k === 'bullet') ? String(b.t).replace(/^([·▪•∙‧])\s*/, '$1 ') : b.t;
    var t = esc(text);
    if (b.k === 'chapter') { html += '<h3 class="ch" id="ch' + (ci++) + '">' + t + '</h3>'; }
    else if (b.k === 'article') { html += '<h4 class="art">' + t + '</h4>'; }
    else { html += '<p class="bk ' + esc(b.k) + '">' + t + '</p>'; }
  });
  html += '</div>';
  return html;
}

/* ── 단원 상세 모달 ─────────────────────────── */
var MEMBERS_BY_ID = {};
var MEMBERS_BY_NAME = {};
var MEMBERS_BY_KEY = {};
var mmOpenId = '';
var mmLastFocus = null;

function indexMembers(data) {
  MEMBERS_BY_ID = {};
  MEMBERS_BY_NAME = {};
  MEMBERS_BY_KEY = {};
  if (!data || !data.tabs) return;
  var n = 0;
  data.tabs.forEach(function (t) {
    (t.sections || []).forEach(function (s) {
      (s.members || []).forEach(function (m) {
        m._id = 'm' + (n++);
        MEMBERS_BY_ID[m._id] = m;
        var uk = memberUniqueKey(m);
        if (!MEMBERS_BY_KEY[uk]) MEMBERS_BY_KEY[uk] = [];
        MEMBERS_BY_KEY[uk].push(m);
        var nm = String(m.name || '');
        if (!nm) return;
        if (!MEMBERS_BY_NAME[nm]) MEMBERS_BY_NAME[nm] = [];
        MEMBERS_BY_NAME[nm].push(m);
      });
    });
  });
  buildFamilyGraph();
}

function memberRoleLine(m) {
  return [m.duty, m.part, m.pos].filter(Boolean).join(' · ');
}

// 같은 사람의 중복 레코드(임원 탭 + 파트 탭 등)에서 그룹 이름을 모아 '임원 · 소프라노1'처럼 돌려줍니다.
function memberGroupsLabel(m) {
  var key = memberUniqueKey(m);
  var seen = {};
  var list = [];
  function add(g) {
    g = String(g || '').trim();
    if (g && !seen[g]) { seen[g] = true; list.push(g); }
  }
  add(m.group);
  (MEMBERS_BY_KEY[key] || []).forEach(function (x) { add(x.group); });
  return list.join(' · ');
}

// 입단일: 'YYYY-MM-DD' 또는 'YYYY-MM' → 표시 문구 + 근속 연수
function joinedInfo(j) {
  var s = String(j || '').trim();
  if (!s) return null;
  var m = s.match(/^(\d{4})[-.\/](\d{1,2})(?:[-.\/](\d{1,2}))?/);
  if (!m) return { label: s, tenure: '' };
  var y = Number(m[1]), mo = Number(m[2]), d = m[3] ? Number(m[3]) : 1;
  var now = new Date();
  var years = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) years--;
  if (years < 0) years = 0;
  var label = m[3]
    ? (m[1] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2))
    : (m[1] + '년 ' + ('0' + mo).slice(-2) + '월 입단');
  return { label: label, tenure: years > 0 ? ('근속 ' + years + '년') : '근속 1년 미만' };
}

function memberModalHTML(m) {
  var photo = m.photo ? String(m.photo).replace(/=(w|s|h)\d+(-[a-z0-9]+)?$/i, '=w480') : '';
  var bd = birthWeekInfo(m.birth);
  var tags = esc([memberGroupsLabel(m), memberRoleLine(m)].filter(Boolean).join(' · '));

  var tel = m.phone ? telHref(m.phone) : '';
  var quick = '<div class="mm-quick">' +
    (tel ? '<a class="mm-q primary" href="tel:' + esc(tel) + '"><svg class="ic" aria-hidden="true"><use href="#i-phone"/></svg>전화 걸기</a>' : '<button class="mm-q primary" type="button" disabled><svg class="ic" aria-hidden="true"><use href="#i-phone"/></svg>전화 걸기</button>') +
    (tel ? '<a class="mm-q" href="sms:' + esc(tel) + '"><svg class="ic" aria-hidden="true"><use href="#i-sms"/></svg>문자 보내기</a>' : '<button class="mm-q" type="button" disabled><svg class="ic" aria-hidden="true"><use href="#i-sms"/></svg>문자 보내기</button>') +
    (m.phone ? '<button class="mm-q" type="button" data-mm-copy="' + esc(m.phone) + '"><svg class="ic" aria-hidden="true"><use href="#i-copy"/></svg>번호 복사</button>' : '<button class="mm-q" type="button" disabled><svg class="ic" aria-hidden="true"><use href="#i-copy"/></svg>번호 복사</button>') +
  '</div>';

  var rows = '';
  rows += '<div class="mm-row"><span class="k">휴대폰</span><span class="v">' + (m.phone ? esc(m.phone) : '없음') + '</span></div>';
  if (m.home) rows += '<div class="mm-row"><span class="k">자택전화</span><span class="v">' + esc(m.home) + '</span></div>';
  if (m.addr) rows += '<div class="mm-row"><span class="k">' + ((DATA && DATA.addressMode === 'district') ? '지역' : '주소') + '</span><span class="v">' + esc(m.addr) + '</span></div>';
  var ji = joinedInfo(m.joined);
  if (ji) rows += '<div class="mm-row"><span class="k">입단일</span><span class="v">' + esc(ji.label) + (ji.tenure ? ' <small>· ' + esc(ji.tenure) + '</small>' : '') + '</span></div>';
  if (m.birth) rows += '<div class="mm-row"><span class="k">생년월일</span><span class="v">' + esc(m.birth) + '</span></div>';

  var photoAttr = photo ? ' data-mm-photo role="button" tabindex="0" aria-label="' + esc(m.name) + ' 사진 크게 보기"' : '';
  return '<div class="mm-head">' +
      '<div class="mm-photo"' + photoAttr + '><span class="ini" aria-hidden="true">' + esc(initial(m.name)) + '</span>' +
        (photo ? '<img src="' + esc(photo) + '" alt="' + esc(m.name) + ' 사진" decoding="async">' : '') +
      '</div>' +
      '<div class="mm-id"><div class="mm-name" id="mm-name">' + esc(m.name) + '</div>' +
        (tags ? '<div class="mm-tags">' + tags + '</div>' : '') +
        bdayBadgeHTML(bd) +
      '</div>' +
    '</div>' +
    quick +
    '<div class="mm-sec"><div class="mm-info">' + rows + '</div></div>' +
    modalFamilyHTML(m);
}

// 스마트폰 뒤로가기(백버튼)로 앱이 꺼지지 않고 모달만 닫히도록 히스토리 한 칸을 씁니다.
var mmHistoryPushed = false;   // 지금 열린 모달이 history 엔트리 하나를 차지하고 있는지
var mmSkipPop = 0;             // 닫기 버튼 등으로 직접 닫으며 부른 history.back()의 popstate를 무시

function mmStateIsModal() {
  try { return !!(window.history && history.state && history.state.nasaretModal); } catch (e) { return false; }
}
function mmStateIsPhoto() {
  try { return !!(window.history && history.state && history.state.nasaretPhoto); } catch (e) { return false; }
}

/* ── 인물 사진 확대 라이트박스 ─────────────────── */
var pvHideTimer = null;

function pvOpen() { return !!(elPV && !elPV.hidden); }

// 목록·모달용 썸네일(=w480)을 확대용 큰 이미지(=w1200)로 바꿉니다.
function pvPhotoSrc(u) {
  if (!u) return '';
  return String(u).replace(/=(w|s|h)\d+(-[a-z0-9]+)?$/i, '=w1200');
}

function openPhotoView() {
  var m = MEMBERS_BY_ID[mmOpenId];
  if (!m || !elPV || !elPVImg) return;
  // 사진이 실제로 로드된 헤더 사진(이니셜 아바타가 아닌 경우)에서만 엽니다.
  var wrap = elMM ? elMM.querySelector('.mm-photo.zoomable') : null;
  if (!wrap) return;
  var src = pvPhotoSrc(m.photo);
  gaTrack('photo_view', {});
  if (!src) return;
  if (pvHideTimer) { clearTimeout(pvHideTimer); pvHideTimer = null; }
  elPVImg.setAttribute('src', src);
  elPVImg.setAttribute('alt', m.name + ' 사진');
  if (elPVName) elPVName.textContent = m.name;
  if (elPVSub) elPVSub.textContent = [memberGroupsLabel(m), memberRoleLine(m)].filter(Boolean).join(' · ');
  elPV.hidden = false;
  elPV.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(function () {
    if (elPV) elPV.classList.add('open');
    var x = elPV.querySelector('.pv-x');
    if (x && x.focus) { try { x.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ } }
  });
  // 뒤로가기 1번에 라이트박스만 닫히도록 히스토리 한 칸을 쌓습니다.
  if (!mmStateIsPhoto()) {
    try { history.pushState({ nasaretPhoto: true }, ''); } catch (e2) { /* 무시 */ }
  }
}

// 라이트박스 UI만 닫습니다. (히스토리는 건드리지 않음)
function hidePhotoView() {
  if (!elPV || elPV.hidden) return;
  elPV.classList.remove('open');
  elPV.setAttribute('aria-hidden', 'true');
  if (pvHideTimer) clearTimeout(pvHideTimer);
  pvHideTimer = setTimeout(function () {
    if (elPV && !elPV.classList.contains('open')) {
      elPV.hidden = true;
      if (elPVImg) elPVImg.removeAttribute('src');
    }
    if (elMM && elMM.classList.contains('open') && !pvOpen()) {
      var pw = elMM.querySelector('.mm-photo.zoomable');
      if (pw && pw.focus) { try { pw.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ } }
    }
  }, 230);
}

function closePhotoView() {
  if (!pvOpen()) return;
  hidePhotoView();
  if (mmStateIsPhoto()) {
    mmSkipPop++;
    try { history.back(); } catch (e) { mmSkipPop = Math.max(0, mmSkipPop - 1); }
  }
}

// 모달 UI만 닫습니다. (히스토리는 건드리지 않음)
function hideMemberModal() {
  if (!elMM || elMM.hidden) return;
  if (pvOpen()) hidePhotoView();
  if (mmDragResetTimer) { clearTimeout(mmDragResetTimer); mmDragResetTimer = null; }
  mmDrag = null;
  if (mmSheet) { mmSheet.style.transition = ''; mmSheet.style.transform = ''; }
  if (mmBackEl) mmBackEl.style.opacity = '';
  elMM.classList.remove('open');
  elMM.setAttribute('aria-hidden', 'true');
  document.documentElement.classList.remove('mm-lock');
  document.body.classList.remove('mm-lock');
  mmOpenId = '';
  setTimeout(function () {
    if (elMM && !elMM.classList.contains('open')) {
      elMM.hidden = true;
      if (elMMBody) elMMBody.innerHTML = '';
    }
  }, 280);
  if (mmLastFocus && mmLastFocus.focus) {
    try { mmLastFocus.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ }
  }
  mmLastFocus = null;
}

// 사진을 이미 받아 둔 경우(캐시)와 실패한 경우의 클릭 가능 상태를 맞춥니다.
function syncModalPhotoState() {
  if (!elMMBody) return;
  var img = elMMBody.querySelector('.mm-photo img');
  if (!img) return;
  var pw = img.parentNode;
  if (!pw || !pw.classList || !pw.classList.contains('mm-photo')) return;
  if (img.complete && img.naturalWidth > 0) {
    pw.classList.add('zoomable');
  } else if (img.complete && img.naturalWidth === 0) {
    img.style.display = 'none';
    pw.classList.remove('zoomable');
    pw.removeAttribute('data-mm-photo'); pw.removeAttribute('role'); pw.removeAttribute('tabindex'); pw.removeAttribute('aria-label');
  }
}

function openMemberModal(id, keepFocus) {
  var m = MEMBERS_BY_ID[id];
  if (!m || !elMM || !elMMBody) return;
  var wasClosed = elMM.hidden;
  gaTrack('member_open', {
    source: keepFocus ? 'family' : ((typeof statsState !== 'undefined' && statsState.open) ? 'stats' : (state.q ? 'search' : 'list')),
    tab_key: state.tab
  });
  if (!keepFocus && wasClosed) mmLastFocus = document.activeElement;
  if (!keepFocus && state.q) addRecent(state.q);
  if (pvOpen()) hidePhotoView();
  mmOpenId = id;
  elMMBody.innerHTML = memberModalHTML(m);
  syncModalPhotoState();
  if (!keepFocus) {
    elMM.hidden = false;
    elMM.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('mm-lock');
    document.body.classList.add('mm-lock');
    requestAnimationFrame(function () {
      elMM.classList.add('open');
      if (elMMScroll) elMMScroll.scrollTop = 0;
      var x = elMM.querySelector('.mm-x');
      if (x && x.focus) { try { x.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ } }
    });
    // 닫혀 있던 상태에서 처음 열 때만 히스토리 한 칸을 쌓습니다.
    // (가족 카드로 다른 단원을 보는 것은 같은 모달 안의 이동이라 쌓지 않습니다.)
    if (wasClosed && !mmStateIsModal()) {
      try {
        history.pushState({ nasaretModal: true }, '');
        mmHistoryPushed = true;
      } catch (e2) { mmHistoryPushed = false; }
    }
  } else if (elMMScroll) {
    elMMScroll.scrollTop = 0;
  }
}

function closeMemberModal() {
  if (!elMM || elMM.hidden) return;
  if (pvOpen()) hidePhotoView();
  // 히스토리에 남긴 모달 칸(또는 사진 라이트박스 칸)이 있으면 함께 정리합니다.
  if (mmStateIsModal() || mmStateIsPhoto()) {
    mmSkipPop++;
    hideMemberModal();
    try { history.back(); } catch (e) { mmSkipPop = Math.max(0, mmSkipPop - 1); }
  } else {
    hideMemberModal();
  }
}

/* ── 단원 상세 모달 아래로 끌어 내리기 (pull-to-dismiss) ── */
var mmSheet = elMM ? elMM.querySelector('.mm-sheet') : null;
var mmBackEl = elMM ? elMM.querySelector('.mm-back') : null;
var mmDrag = null;
var mmDragResetTimer = null;
var mmDragIgnoreClick = 0;
var MM_DRAG_START = 6;      // 이만큼 움직여야 드래그로 인정 (px)
var MM_DISMISS_PX = 80;     // 이 이상 내리면 닫기
var MM_FLICK_PX = 45;       // 짧은 시간에 이 이상 내리면 빠른 플릭으로 닫기
var MM_FLICK_MS = 260;      // 플릭으로 보는 최대 시간 (ms)
var MM_FLICK_V = 0.55;      // 플릭 속도 기준 (px/ms)

function mmDragStart(e) {
  if (!mmSheet || !elMM || elMM.hidden || !elMM.classList.contains('open') || pvOpen()) return;
  if (!e.touches || e.touches.length !== 1) { mmDrag = null; return; }
  var t = e.touches[0];
  var scrollTop = elMMScroll ? elMMScroll.scrollTop : 0;
  var target = e.target;
  // 상단 핸들·프로필 헤더에서 시작한 터치는 스크롤 위치와 상관없이 끌어 내리기 허용
  var fromHeader = !!(target && target.closest && target.closest('.mm-grab, .mm-head'));
  if (scrollTop > 0 && !fromHeader) return;
  mmDrag = {
    id: t.identifier === undefined ? null : t.identifier,
    startX: t.clientX, startY: t.clientY,
    lastY: t.clientY, startT: Date.now(),
    fromHeader: fromHeader,
    active: false
  };
}

function mmDragMove(e) {
  if (!mmDrag) return;
  var t = e.touches && e.touches[0];
  if (!t) return;
  if (mmDrag.id !== null && t.identifier !== undefined && t.identifier !== mmDrag.id) return;
  var dx = t.clientX - mmDrag.startX;
  var dy = t.clientY - mmDrag.startY;
  if (!mmDrag.active) {
    // 가로 제스처는 무시 (안쪽 가로 스크롤·스와이프에 맡김)
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > MM_DRAG_START) { mmDrag = null; return; }
    // 위로 미는 동작은 일반 내부 스크롤에 맡김
    if (dy < -MM_DRAG_START) { mmDrag = null; return; }
    if (dy < MM_DRAG_START) return;
    if (!mmDrag.fromHeader && elMMScroll && elMMScroll.scrollTop > 0) { mmDrag = null; return; }
    mmDrag.active = true;
    mmDragIgnoreClick = Date.now() + 500;
    if (mmSheet) mmSheet.style.transition = 'none';
  }
  if (e.cancelable) e.preventDefault();
  var d = Math.max(0, dy);
  mmDrag.lastY = t.clientY;
  if (mmSheet) mmSheet.style.transform = 'translateY(' + d + 'px)';
  if (mmBackEl) mmBackEl.style.opacity = String(Math.max(0, 1 - d / 480));
}

function mmDragFinish(e, cancelled) {
  if (!mmDrag) return;
  var d = mmDrag;
  mmDrag = null;
  if (!d.active) return;
  var t = (e && e.changedTouches && e.changedTouches[0]) || null;
  var endY = t ? t.clientY : d.lastY;
  var dy = Math.max(0, endY - d.startY);
  var dt = Math.max(1, Date.now() - d.startT);
  var v = dy / dt;
  var shouldClose = !cancelled && (
    dy >= MM_DISMISS_PX ||
    (dy >= MM_FLICK_PX && (dt <= MM_FLICK_MS || v >= MM_FLICK_V))
  );
  if (mmSheet) {
    mmSheet.style.transition = '';
    if (shouldClose) {
      mmSheet.style.transform = '';
      if (mmBackEl) mmBackEl.style.opacity = '';
    } else {
      mmSheet.style.transform = 'translateY(0)';
      if (mmBackEl) mmBackEl.style.opacity = '1';
    }
  }
  if (shouldClose) {
    closeMemberModal();
    return;
  }
  if (mmDragResetTimer) clearTimeout(mmDragResetTimer);
  mmDragResetTimer = setTimeout(function () {
    mmDragResetTimer = null;
    if (!mmDrag && mmSheet && elMM && elMM.classList.contains('open')) {
      mmSheet.style.transition = '';
      mmSheet.style.transform = '';
      if (mmBackEl) mmBackEl.style.opacity = '';
    }
  }, 320);
}

if (mmSheet) {
  mmSheet.addEventListener('touchstart', mmDragStart, { passive: true });
  mmSheet.addEventListener('touchmove', mmDragMove, { passive: false });
  mmSheet.addEventListener('touchend', function (e) { mmDragFinish(e, false); }, { passive: true });
  mmSheet.addEventListener('touchcancel', function (e) { mmDragFinish(e, true); }, { passive: true });
}
