/* 성가대 통계 화면 */
'use strict';

/* ── 성가대 통계 화면 ────────────────────────
   하단 메뉴 '통계'로 여는 전체 화면 오버레이. DATA.stats.members(서버 집계)와
   DATA.worships(찬양_공지)로 화면에서 바로 계산합니다. 숫자는 하드코딩하지 않습니다. */
var statsSkipPop = 0;   // 나가기 버튼 등으로 직접 닫으며 부른 history.back()의 popstate 무시
var statsDrillSkipPop = 0;   // 드릴다운 닫기 버튼 등으로 직접 닫으며 부른 history.back()의 popstate 무시
var statsDrillHideTimer = null;
var statsDrillState = { open: false, kind: '', scope: 'all', key: '', label: '', count: 0 };
var statsPeopleCache = { data: null, list: null };

/* 통계 항목별 명단 드릴다운용 상수 — backend/00_config.gs 의 STATS_* 와 같은 기준 */
var STATS_DRILL_VOCAL = ['소프라노1', '소프라노2', '엘토1', '엘토2', '테너1', '테너2', '베이스1', '베이스2'];
var STATS_DRILL_ORCH_GROUPS = ['오케스트라', '오케스트라 임원'];
var STATS_DRILL_FEMALE_PARTS = ['SOP', 'ALTO'];
var STATS_DRILL_MALE_PARTS = ['TEN', 'BASS'];
var STATS_DRILL_ORCH_CODES = ['LEAD', 'Vn1', 'Vn2', 'Va', 'Vc', 'Db', 'Fl', 'Ob', 'Cl', 'Hn', 'Tp', 'Tb', 'Tim'];
var STATS_DRILL_ACCOMP_CODES = ['ORGAN', 'PIANO'];

function statsYearValue() {
  var y = DATA && DATA.stats && Number(DATA.stats.year);
  return (y && y > 1900) ? y : bdaySeoulToday_().y;
}

function statsDrillStateIsDrill() {
  try { return !!(window.history && history.state && history.state.nasaretStatsDrill); } catch (e) { return false; }
}

function statsDrillIsOpen() {
  return !!(elStatsDrill && !elStatsDrill.hidden && statsDrillState.open);
}

function statsStateIsStats() {
  try { return !!(window.history && history.state && history.state.nasaretStats); } catch (e) { return false; }
}

function openStatsView() {
  if (!DATA || !elStats) return;
  statsState.open = true;
  statsState.tab = 'members';
  statsState.scope = 'all';
  elStats.hidden = false;
  elStats.setAttribute('aria-hidden', 'false');
  document.documentElement.classList.add('adm-lock');
  document.body.classList.add('adm-lock');
  if (!statsStateIsStats()) {
    try { history.pushState({ nasaretStats: true }, ''); } catch (e) { /* 무시 */ }
  }
  statsRollFrom = 0;
  renderStats();
  syncNav();
  trackTabView('stats', '통계');
  try { elStats.scrollTop = 0; } catch (e) { /* 무시 */ }
}

// 통계 오버레이 UI만 닫습니다. (히스토리는 건드리지 않음)
function hideStatsModal() {
  if (!elStats) return;
  if (statsDrillIsOpen() || statsDrillState.open) hideStatsDrill();
  elStats.hidden = true;
  elStats.setAttribute('aria-hidden', 'true');
  if (!elAdm || elAdm.hidden) {
    document.documentElement.classList.remove('adm-lock');
    document.body.classList.remove('adm-lock');
  }
  statsState.open = false;
  syncNav();
  if (elStatsBody) elStatsBody.innerHTML = '';
}

// keepHistory=true: popstate로 이미 뒤로 간 상태
function closeStatsView(keepHistory) {
  hideStatsModal();
  if (!keepHistory && statsStateIsStats()) {
    statsSkipPop++;
    try { history.back(); } catch (e) { statsSkipPop = Math.max(0, statsSkipPop - 1); }
  }
}

function switchStatsTab(key) {
  statsState.tab = key === 'worship' ? 'worship' : 'members';
  gaTrack('stats_tab', { tab_key: statsState.tab });
  renderStats();
  if (elStats) { try { elStats.scrollTop = 0; } catch (e) { /* 무시 */ } }
}

/* 성가대원 통계 범위 전환: all(전체) | choir(성가대) | orchestra(오케스트라) */
function switchStatsScope(key) {
  statsState.scope = (key === 'choir' || key === 'orchestra') ? key : 'all';
  gaTrack('stats_scope', { scope: statsState.scope });
  if (!elStatsBody) return;
  elStatsBody.innerHTML = renderStatsMembers();
  rollStatsTotal();
}

// 총원 숫자를 직전 값에서 새 값으로 굴립니다.
var statsRollFrom = 0;
function rollStatsTotal() {
  var el = elStatsBody && elStatsBody.querySelector('.st-hero-total');
  if (!el) return;
  var n = Number(el.textContent) || 0;
  rollNumber(el, statsRollFrom, n);
  statsRollFrom = n;
}

/* ── 통계 항목별 단원 명단 드릴다운 ───────────────
   DATA.tabs(제적 제외)에서 고유 인원을 뽑아, backend/02_members.gs 의 buildMemberStats_ 와
   같은 기준(휴대폰 숫자, 없으면 이름+생년월일)으로 묶고 범위·섹션·성별·나이대·입단 연차를 거릅니다. */
function statsScopeMeta(scopeKey) {
  var m = DATA && DATA.stats && DATA.stats.members;
  var scopes = (m && m.scopes) || {};
  var ready = !!(scopes.choir && scopes.orchestra);
  var scope = (scopeKey === 'choir' || scopeKey === 'orchestra') && ready ? scopeKey : 'all';
  var sc = (scope !== 'all' && scopes[scope]) ? scopes[scope] : ((m && scopes.all) || m || {});
  var label = scope === 'orchestra' ? '오케스트라' : (scope === 'choir' ? '성가대' : '전체');
  return { scope: scope, sc: sc, label: label };
}

function statsYearOfText(v) {
  var m = String(v === null || v === undefined ? '' : v).match(/(?:19|20)\d{2}/);
  return m ? Number(m[0]) : 0;
}

function statsPartCodeKey(part) {
  var up = String(part || '').trim().toUpperCase();
  if (!up) return '';
  var all = STATS_DRILL_ORCH_CODES.concat(STATS_DRILL_ACCOMP_CODES);
  for (var i = 0; i < all.length; i++) {
    if (all[i].toUpperCase() === up) return all[i];
  }
  return '';
}

function statsPeopleList() {
  if (statsPeopleCache.data === DATA && statsPeopleCache.list) return statsPeopleCache.list;
  var year = statsYearValue();
  var byKey = {};
  var groups = [];
  var tabs = (DATA && DATA.tabs) || [];
  for (var ti = 0; ti < tabs.length; ti++) {
    var secs = tabs[ti].sections || [];
    for (var si = 0; si < secs.length; si++) {
      var mems = secs[si].members || [];
      for (var mi = 0; mi < mems.length; mi++) {
        var m = mems[mi];
        if (!m) continue;
        var ph = digits(m.phone);
        var key = ph ? ('p:' + ph) : ('n:' + String(m.name || '') + '|' + String(m.birth || ''));
        if (!byKey[key]) {
          byKey[key] = { key: key, rows: [] };
          groups.push(byKey[key]);
        }
        byKey[key].rows.push(m);
      }
    }
  }

  var list = groups.map(function (grp) {
    var rows = grp.rows;
    var first = rows[0];

    // 성별: Q열(gender) 우선 → 비어 있으면 파트로 보완 → 그래도 없으면 unknown
    var gender = '';
    for (var i = 0; i < rows.length; i++) {
      var gv = String(rows[i].gender || '').trim();
      if (gv === '남') { gender = 'male'; break; }
      if (gv === '여') { gender = 'female'; break; }
    }
    if (!gender) {
      for (var i2 = 0; i2 < rows.length; i2++) {
        var pu0 = String(rows[i2].part || '').trim().toUpperCase();
        if (STATS_DRILL_FEMALE_PARTS.indexOf(pu0) >= 0) { gender = 'female'; break; }
        if (STATS_DRILL_MALE_PARTS.indexOf(pu0) >= 0) { gender = 'male'; break; }
      }
    }
    if (!gender) gender = 'unknown';

    // 소속·섹션 판정 (buildMemberStats_ 와 동일)
    var vocalSection = '';
    var hasVocalPart = false;
    var hasOrchGroup = false;
    var orchPartKey = '';
    var accompPartKey = '';
    var allOrch = false;
    for (var i3 = 0; i3 < rows.length; i3++) {
      var g = String(rows[i3].group || '').trim();
      var p = String(rows[i3].part || '').trim();
      var pu = p.toUpperCase();
      if (g && STATS_DRILL_VOCAL.indexOf(g) >= 0 && !vocalSection) vocalSection = g;
      if (STATS_DRILL_FEMALE_PARTS.indexOf(pu) >= 0 || STATS_DRILL_MALE_PARTS.indexOf(pu) >= 0) hasVocalPart = true;
      if (STATS_DRILL_ORCH_GROUPS.indexOf(g) >= 0) { hasOrchGroup = true; allOrch = true; }
      if (p && STATS_DRILL_FEMALE_PARTS.indexOf(pu) < 0 && STATS_DRILL_MALE_PARTS.indexOf(pu) < 0) allOrch = true;
      var pk = statsPartCodeKey(p);
      if (pk) {
        if (STATS_DRILL_ORCH_CODES.indexOf(pk) >= 0) { if (!orchPartKey) orchPartKey = pk; }
        else if (STATS_DRILL_ACCOMP_CODES.indexOf(pk) >= 0) { if (!accompPartKey) accompPartKey = pk; }
      }
    }
    var allSection = vocalSection;
    if (!allSection) allSection = allOrch ? '오케스트라' : '기타';
    var isOrch = !hasVocalPart && (hasOrchGroup || !!orchPartKey);
    var choirSectionKey = '';
    var orchSectionKey = '';
    if (isOrch) orchSectionKey = orchPartKey || '기타';
    else if (vocalSection) choirSectionKey = vocalSection;
    else if (accompPartKey) choirSectionKey = accompPartKey;
    else choirSectionKey = '기타';

    // 나이대: 첫 생년월일(연도) 기준
    var birthYear = 0;
    for (var i4 = 0; i4 < rows.length && !birthYear; i4++) birthYear = statsYearOfText(rows[i4].birth);
    var age = null;
    var ageLabel;
    if (!birthYear) {
      ageLabel = '미상';
    } else {
      age = year - birthYear;
      if (age >= 70) ageLabel = '70대 이상';
      else if (age >= 60) ageLabel = '60대';
      else if (age >= 50) ageLabel = '50대';
      else if (age >= 40) ageLabel = '40대';
      else if (age >= 30) ageLabel = '30대';
      else if (age >= 20) ageLabel = '20대';
      else ageLabel = '20대 미만';
    }

    // 입단 연차: 첫 입단일(연도) 기준
    var joinYear = 0;
    for (var i5 = 0; i5 < rows.length && !joinYear; i5++) joinYear = statsYearOfText(rows[i5].joined);
    var joinLabel;
    if (!joinYear) {
      joinLabel = '미상';
    } else {
      var yrs = year - joinYear;
      if (yrs < 5) joinLabel = '5년 미만';
      else if (yrs < 10) joinLabel = '5~10년';
      else if (yrs < 15) joinLabel = '10~15년';
      else if (yrs < 20) joinLabel = '15~20년';
      else joinLabel = '20년 이상';
    }

    // 표시용 보조 정보: 그룹·파트·직분·직책 (중복 제거)
    var bits = [];
    function addBit(v) {
      v = String(v || '').trim();
      if (v && bits.indexOf(v) < 0) bits.push(v);
    }
    rows.forEach(function (r) { addBit(r.group); });
    rows.forEach(function (r) { addBit(r.part); });
    rows.forEach(function (r) { addBit(r.duty); });
    rows.forEach(function (r) { addBit(r.pos); });

    var photo = '';
    for (var i6 = 0; i6 < rows.length; i6++) {
      if (rows[i6].photo) { photo = rows[i6].photo; break; }
    }

    return {
      key: grp.key,
      id: first._id || '',
      name: String(first.name || '').trim(),
      photo: photo,
      sub: bits.join(' · '),
      gender: gender,
      isOrch: isOrch,
      allSection: allSection,
      choirSectionKey: choirSectionKey,
      orchSectionKey: orchSectionKey,
      age: age,
      ageLabel: ageLabel,
      joinYear: joinYear,
      joinLabel: joinLabel
    };
  });

  statsPeopleCache = { data: DATA, list: list };
  return list;
}

function statsDrillMatch(p, st) {
  if (!p) return false;
  if (st.scope === 'orchestra' && !p.isOrch) return false;
  if (st.scope === 'choir' && p.isOrch) return false;
  if (st.kind === 'section') {
    if (st.scope === 'orchestra') return p.orchSectionKey === st.key;
    if (st.scope === 'choir') return p.choirSectionKey === st.key;
    return p.allSection === st.key;
  }
  if (st.kind === 'gender') return p.gender === st.key;
  if (st.kind === 'age') return p.ageLabel === st.key;
  if (st.kind === 'joined') return p.joinLabel === st.key;
  return false;
}

function statsDrillListHTML() {
  var st = statsDrillState;
  var hits = statsPeopleList().filter(function (p) { return statsDrillMatch(p, st); });
  hits.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });
  if (!hits.length) return '<div class="sd-empty">조건에 맞는 단원이 없어요.</div>';
  return hits.map(function (p) {
    var meta = '';
    if (p.age !== null && p.age >= 0) meta += '<span>' + esc(p.age) + '세</span>';
    if (p.joinYear) meta += '<span>' + esc(p.joinYear) + '년 입단</span>';
    return '<button type="button" class="sd-item" data-sd-mid="' + esc(p.id) + '">' +
        '<span class="sd-ava"><span class="ini" aria-hidden="true">' + esc(initial(p.name)) + '</span>' +
          (p.photo ? '<img src="' + esc(thumbUrl(p.photo)) + '" alt="" loading="lazy" decoding="async">' : '') + '</span>' +
        '<span class="sd-main">' +
          '<span class="sd-nm">' + esc(p.name) + '</span>' +
          (p.sub ? '<span class="sd-sub">' + esc(p.sub) + '</span>' : '') +
        '</span>' +
        (meta ? '<span class="sd-meta">' + meta + '</span>' : '') +
        '<span class="sd-go" aria-hidden="true">›</span>' +
      '</button>';
  }).join('');
}

function openStatsDrill(opt) {
  if (!elStatsDrill || !elStatsDrillList || !DATA) return;
  var kind = (opt && opt.kind) || '';
  if (kind !== 'section' && kind !== 'gender' && kind !== 'age' && kind !== 'joined') return;
  var meta = statsScopeMeta(opt && opt.scope);
  var key = String((opt && opt.key) || '');
  var label = String((opt && opt.label) || key);
  gaTrack('stats_drill', { kind: kind, scope: (opt && opt.scope) || 'all', item: label });
  var count = Number(opt && opt.count) || 0;
  statsDrillState = { open: true, kind: kind, scope: meta.scope, key: key, label: label, count: count };
  if (statsDrillHideTimer) { clearTimeout(statsDrillHideTimer); statsDrillHideTimer = null; }

  var kindLabel = kind === 'section'
    ? (meta.scope === 'orchestra' ? '악기별 인원' : (meta.scope === 'choir' ? '파트별 인원' : '그룹별 인원'))
    : (kind === 'gender' ? '남녀 비율' : (kind === 'age' ? '나이대' : '입단 연차'));
  if (elStatsDrillKind) elStatsDrillKind.textContent = kindLabel;
  if (elStatsDrillTitle) elStatsDrillTitle.textContent = meta.label + ' · ' + label + ' (' + count + '명)';

  if (elStatsDrillNote) {
    var activeInScope = statsPeopleList().filter(function (p) {
      if (meta.scope === 'orchestra') return p.isOrch;
      if (meta.scope === 'choir') return !p.isOrch;
      return true;
    }).length;
    var diff = (Number(meta.sc && meta.sc.total) || 0) - activeInScope;
    var note = diff > 0 ? ('통계에는 제적 단원 ' + diff + '명이 포함되어 있어 명단에는 표시되지 않아요.') : '';
    elStatsDrillNote.textContent = note;
    elStatsDrillNote.hidden = !note;
  }

  if (elStatsDrillList) elStatsDrillList.innerHTML = statsDrillListHTML();
  if (elStatsDrillScroll) elStatsDrillScroll.scrollTop = 0;

  elStatsDrill.hidden = false;
  elStatsDrill.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(function () {
    if (elStatsDrill) elStatsDrill.classList.add('open');
  });
  try {
    var x = elStatsDrill.querySelector('.sd-x');
    if (x && x.focus) x.focus({ preventScroll: true });
  } catch (e0) { /* 무시 */ }

  if (!statsDrillStateIsDrill()) {
    try { history.pushState({ nasaretStatsDrill: true }, ''); } catch (e1) { /* 무시 */ }
  }
}

// 드릴다운 UI만 닫습니다. (히스토리는 건드리지 않음)
function hideStatsDrill() {
  if (!elStatsDrill) return;
  if (statsDrillHideTimer) { clearTimeout(statsDrillHideTimer); statsDrillHideTimer = null; }
  if (sdDragResetTimer) { clearTimeout(sdDragResetTimer); sdDragResetTimer = null; }
  sdDrag = null;
  if (sdSheet) { sdSheet.style.transition = ''; sdSheet.style.transform = ''; }
  if (sdBackEl) sdBackEl.style.opacity = '';
  elStatsDrill.classList.remove('open');
  elStatsDrill.setAttribute('aria-hidden', 'true');
  statsDrillState.open = false;
  statsDrillHideTimer = setTimeout(function () {
    statsDrillHideTimer = null;
    if (elStatsDrill && !elStatsDrill.classList.contains('open')) {
      elStatsDrill.hidden = true;
      if (elStatsDrillList) elStatsDrillList.innerHTML = '';
    }
  }, 260);
}

// keepHistory=true: popstate로 이미 뒤로 간 상태
function closeStatsDrill(keepHistory) {
  if (!statsDrillIsOpen() && !statsDrillState.open) return;
  hideStatsDrill();
  if (!keepHistory && statsDrillStateIsDrill()) {
    statsDrillSkipPop++;
    try { history.back(); } catch (e) { statsDrillSkipPop = Math.max(0, statsDrillSkipPop - 1); }
  }
}


function renderStats() {
  if (!elStats) return;
  var tabBtns = elStats.querySelectorAll('[data-stats-tab]');
  for (var i = 0; i < tabBtns.length; i++) {
    var on = tabBtns[i].getAttribute('data-stats-tab') === statsState.tab;
    tabBtns[i].classList.toggle('on', on);
    tabBtns[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  if (!elStatsBody) return;
  if (statsState.tab === 'worship') elStatsBody.innerHTML = renderStatsWorship();
  else elStatsBody.innerHTML = renderStatsMembers();
  var yr = document.getElementById('stats-year');
  if (yr) yr.textContent = statsYearValue() + '년 기준';
  rollStatsTotal();
}

function statsPct(count, max) {
  if (!(max > 0) || !(count > 0)) return 0;
  return Math.max(3, Math.round(count / max * 1000) / 10);
}

function renderStatsMembers() {
  var m = DATA && DATA.stats && DATA.stats.members;
  if (!m) return '<div class="st-empty">성가대원 통계를 불러오지 못했어요.<br>잠시 후 새로고침해 주세요.</div>';

  var scopes = m.scopes || {};
  var scopesReady = !!(scopes.choir && scopes.orchestra);
  var scope = (statsState.scope === 'choir' || statsState.scope === 'orchestra') && scopesReady ? statsState.scope : 'all';
  var sc = (scope !== 'all' && scopes[scope]) ? scopes[scope] : (scopes.all || m);
  var total = Number(sc.total) || 0;
  var statsYear = statsYearValue();

  var scopeDefs = [['all', '전체'], ['choir', '성가대'], ['orchestra', '오케스트라']];
  var scopeBar = '<div class="st-scopes" role="tablist" aria-label="통계 범위">' + scopeDefs.map(function (d) {
    var on = d[0] === scope;
    var dis = d[0] !== 'all' && !scopesReady;
    return '<button type="button" role="tab" class="st-scope' + (on ? ' on' : '') + '" data-st-scope="' + d[0] + '"' +
      ' aria-selected="' + (on ? 'true' : 'false') + '"' + (dis ? ' disabled' : '') + '>' + d[1] + '</button>';
  }).join('') + '</div>';

  var heroK = scope === 'orchestra' ? '오케스트라' : (scope === 'choir' ? '성가대' : '전체 단원');
  var heroNote = scope === 'orchestra'
    ? '악기 파트·지휘 기준 고유 인원'
    : (scope === 'choir' ? '보컬 8파트와 반주자를 합친 고유 인원' : '명부 ' + esc(sc.rows) + '행에서 겸임 중복을 합친 고유 인원');

  var st = sc.status || {};
  var stOrder = ['활동', '비활동', '제적', '휴직'];
  var stParts = [];
  stOrder.forEach(function (k) { if (st[k]) stParts.push(k + ' ' + st[k]); });
  Object.keys(st).forEach(function (k) {
    if (stOrder.indexOf(k) < 0 && st[k]) stParts.push(k + ' ' + st[k]);
  });

  var hero = '<div class="st-hero" id="st-members-hero" data-st-scope-hero="' + scope + '">' +
      '<div class="st-hero-k">' + heroK + '</div>' +
      '<div class="st-hero-n"><b class="st-hero-total" id="st-members-total">' + total + '</b><span>명</span></div>' +
      (stParts.length ? '<div class="st-hero-sub">' + stParts.map(function (x) {
        return '<span class="st-pill">' + esc(x) + '</span>';
      }).join('') + '</div>' : '') +
      '<p class="st-hero-note">' + heroNote + '</p>' +
    '</div>';

  var secs = (sc.sections || []).filter(function (s) { return s && s.count !== undefined; });
  var secMax = 0;
  secs.forEach(function (s) { if (s.count > secMax) secMax = s.count; });
  var secRows = secs.map(function (s) {
    var zero = !(s.count > 0);
    var cls = 'st-row st-sec-row st-pick' + (s.count === secMax && secMax > 0 ? ' top' : '') + (zero ? ' zero' : '');
    return '<button type="button" class="' + cls + '"' + (zero ? ' disabled' : '') +
        ' data-st-drill="section" data-st-dscope="' + scope + '" data-st-key="' + esc(s.key) + '"' +
        ' data-st-label="' + esc(s.label) + '" data-st-count="' + s.count + '"' +
        ' data-st-section="' + esc(s.key) + '" aria-label="' + esc(s.label + ' ' + s.count + '명 명단 보기') + '">' +
        '<span class="st-l">' + esc(s.label) + '</span>' +
        '<span class="st-b"><i style="width:' + statsPct(s.count, secMax) + '%"></i></span>' +
        '<span class="st-n">' + s.count + '</span>' +
        '<span class="st-chev" aria-hidden="true">›</span>' +
      '</button>';
  }).join('');
  var secTitle = scope === 'orchestra' ? '악기별 인원' : '파트별 인원';
  var secSub = scope === 'orchestra' ? '악기 파트 기준' : (scope === 'choir' ? '보컬 8파트 · 반주' : '그룹 기준');
  var secCard = '<div class="st-card" id="st-sections"><div class="st-card-h"><h3>' + secTitle + '</h3><small>' + secSub + '</small></div>' +
    '<div class="st-rows">' + secRows + '</div></div>';

  var g = sc.gender || {};
  var gf = Number(g.female) || 0, gm = Number(g.male) || 0, gu = Number(g.unknown) || 0;
  var gsum = gf + gm + gu || 1;
  function gp(n) { return Math.round(n / gsum * 1000) / 10; }
  var genderAria = '여성 ' + gf + '명, 남성 ' + gm + '명' + (gu ? ', 미지정 ' + gu + '명' : '');
  var genderCard = '<div class="st-card" id="st-gender"><div class="st-card-h"><h3>남녀 비율</h3><small>성별 기준</small></div>' +
      '<div class="st-split" role="img" aria-label="' + esc(genderAria) + '">' +
        '<i class="gf" style="width:' + gp(gf) + '%"></i>' +
        '<i class="gm" style="width:' + gp(gm) + '%"></i>' +
        (gu ? '<i class="gu" style="width:' + gp(gu) + '%"></i>' : '') +
      '</div>' +
      '<div class="st-legend">' +
        '<button type="button" class="st-leg st-gender-female st-pick-leg"' + (gf > 0 ? '' : ' disabled') +
          ' data-st-drill="gender" data-st-dscope="' + scope + '" data-st-key="female" data-st-label="여성" data-st-count="' + gf + '" data-st-gender="female"' +
          ' aria-label="여성 ' + gf + '명 명단 보기"><span class="dot gf"></span><span>여성</span><b>' + gf + '</b><span class="pct">' + gp(gf) + '%</span><span class="st-chev" aria-hidden="true">›</span></button>' +
        '<button type="button" class="st-leg st-gender-male st-pick-leg"' + (gm > 0 ? '' : ' disabled') +
          ' data-st-drill="gender" data-st-dscope="' + scope + '" data-st-key="male" data-st-label="남성" data-st-count="' + gm + '" data-st-gender="male"' +
          ' aria-label="남성 ' + gm + '명 명단 보기"><span class="dot gm"></span><span>남성</span><b>' + gm + '</b><span class="pct">' + gp(gm) + '%</span><span class="st-chev" aria-hidden="true">›</span></button>' +
        (gu ? '<button type="button" class="st-leg st-gender-unknown st-pick-leg"' + (gu > 0 ? '' : ' disabled') +
          ' data-st-drill="gender" data-st-dscope="' + scope + '" data-st-key="unknown" data-st-label="미지정" data-st-count="' + gu + '" data-st-gender="unknown"' +
          ' aria-label="미지정 ' + gu + '명 명단 보기"><span class="dot gu"></span><span>미지정</span><b>' + gu + '</b><span class="pct">' + gp(gu) + '%</span><span class="st-chev" aria-hidden="true">›</span></button>' : '') +
      '</div>' +
    '</div>';

  function barCard(id, title, sub, items, rowCls, kind, scopeKey) {
    var arr = items || [];
    var max = 0;
    arr.forEach(function (x) { if (x.count > max) max = x.count; });
    var rows = arr.map(function (x) {
      var zero = !(x.count > 0);
      var cls = 'st-row st-pick ' + rowCls + (x.count === max && max > 0 ? ' top' : '') + (zero ? ' zero' : '');
      return '<button type="button" class="' + cls + '"' + (zero ? ' disabled' : '') +
          ' data-st-drill="' + kind + '" data-st-dscope="' + scopeKey + '" data-st-key="' + esc(x.label) + '"' +
          ' data-st-label="' + esc(x.label) + '" data-st-count="' + x.count + '"' +
          ' aria-label="' + esc(x.label + ' ' + x.count + '명 명단 보기') + '">' +
          '<span class="st-l">' + esc(x.label) + '</span>' +
          '<span class="st-b"><i style="width:' + statsPct(x.count, max) + '%"></i></span>' +
          '<span class="st-n">' + x.count + '</span>' +
          '<span class="st-chev" aria-hidden="true">›</span>' +
        '</button>';
    }).join('');
    return '<div class="st-card" id="' + id + '"><div class="st-card-h"><h3>' + esc(title) + '</h3><small>' + esc(sub) + '</small></div>' +
      '<div class="st-rows">' + rows + '</div></div>';
  }

  var ageCard = barCard('st-ages', '나이대', statsYear + '년 기준', sc.ages, 'st-age-row', 'age', scope);
  var joinCard = barCard('st-joined', '입단 연차', statsYear + '년 기준', sc.joined, 'st-join-row', 'joined', scope);

  return scopeBar + hero + secCard + genderCard + ageCard + joinCard;
}

/* 작곡가·곡명 표기 흔들림을 묶는 정규화 키: 소문자 + 글자·숫자만 (한글·영문·숫자 유지, 공백·점·하이픈 제거) */
function statsNameKey(s) {
  return String(s === null || s === undefined ? '' : s).toLowerCase().replace(/[^0-9a-z\u00c0-\uffff]/g, '');
}

function statsTopLabel(labels) {
  var best = '', bestN = -1;
  Object.keys(labels).forEach(function (k) {
    if (labels[k] > bestN) { bestN = labels[k]; best = k; }
  });
  return best;
}

function computeWorshipStats(list) {
  var worships = list || [];
  var total = worships.length;
  var kinds = {};
  var kindOrder = [];
  var uniqueSongs = {};
  var songMap = {};
  var compMap = {};
  var years = {};
  var early = 0;
  var srcMap = {};
  var srcTotal = 0;

  worships.forEach(function (w) {
    if (!w) return;
    var kind = String(w.kind || '').trim() || '기타';
    if (kinds[kind] === undefined) { kinds[kind] = 0; kindOrder.push(kind); }
    kinds[kind]++;

    var song = String(w.song || w.title || '').trim();
    var compRaw = String(w.composer || '').trim();
    var compKey = statsNameKey(compRaw);
    if (song) {
      uniqueSongs[song] = true;
      var skey = song + '\u0001' + compKey;
      if (!songMap[skey]) songMap[skey] = { song: song, composer: compRaw, count: 0, labels: {}, order: 0 };
      var se = songMap[skey];
      se.count++;
      if (!se.order) se.order = Object.keys(songMap).length;
      if (compRaw) se.labels[compRaw] = (se.labels[compRaw] || 0) + 1;
    }
    if (compRaw && compKey) {
      if (!compMap[compKey]) compMap[compKey] = { count: 0, labels: {} };
      compMap[compKey].count++;
      compMap[compKey].labels[compRaw] = (compMap[compKey].labels[compRaw] || 0) + 1;
    }

    var ym = String(w.date || '').match(/^(\d{4})/);
    var yr = ym ? Number(ym[1]) : 0;
    if (yr >= 2019) years[yr] = (years[yr] || 0) + 1;
    else if (yr) early++;

    var src = String(w.source || '').trim();
    if (src) {
      srcTotal++;
      var head = src.split(' · ')[0].trim() || src;
      srcMap[head] = (srcMap[head] || 0) + 1;
    }
  });

  var seq = 0;
  var songsTop = Object.keys(songMap).map(function (k) {
    var e = songMap[k];
    return { song: e.song, composer: statsTopLabel(e.labels) || e.composer || '', count: e.count, i: seq++ };
  }).sort(function (a, b) {
    return b.count - a.count || a.i - b.i;
  }).slice(0, 10);

  seq = 0;
  var composersTop = Object.keys(compMap).map(function (k) {
    return { name: statsTopLabel(compMap[k].labels), count: compMap[k].count, i: seq++ };
  }).sort(function (a, b) {
    return b.count - a.count || a.i - b.i;
  }).slice(0, 10);

  var yearArr = [];
  if (early) yearArr.push({ label: '~2018', count: early });
  for (var yy = 2019, lastYear = statsYearValue(); yy <= lastYear; yy++) yearArr.push({ label: String(yy), count: years[yy] || 0 });

  var kindArr = [];
  ['주일오전', '주일오후', '특별찬양'].forEach(function (k) {
    if (kinds[k] !== undefined) kindArr.push({ label: k, count: kinds[k] });
  });
  kindOrder.forEach(function (k) {
    var has = false;
    for (var i = 0; i < kindArr.length; i++) if (kindArr[i].label === k) has = true;
    if (!has) kindArr.push({ label: k, count: kinds[k] });
  });

  var srcArr = Object.keys(srcMap).map(function (k) {
    return { label: k, count: srcMap[k] };
  }).sort(function (a, b) {
    return b.count - a.count || (a.label < b.label ? -1 : (a.label > b.label ? 1 : 0));
  });
  var srcTop = srcArr.filter(function (x) { return x.count >= 2; }).slice(0, 4);
  var srcRest = srcTotal;
  srcTop.forEach(function (x) { srcRest -= x.count; });

  return {
    total: total,
    uniqueSongs: Object.keys(uniqueSongs).length,
    kinds: kindArr,
    songsTop: songsTop,
    composersTop: composersTop,
    years: yearArr,
    sourcesTop: srcTop,
    sourceRest: srcRest,
    sourceTotal: srcTotal
  };
}

function renderStatsWorship() {
  var worships = (DATA && DATA.worships) || [];
  if (!worships.length) return '<div class="st-empty">찬양 기록이 아직 없어요.</div>';
  var s = computeWorshipStats(worships);

  var hero = '<div class="st-hero" id="st-worship-hero">' +
      '<div class="st-hero-k">찬양 기록</div>' +
      '<div class="st-hero-n"><b class="st-hero-total" id="st-worship-total">' + s.total + '</b><span>곡 기록</span></div>' +
      '<div class="st-hero-sub">' +
        '<span class="st-pill" id="st-unique-songs">고유곡 ' + s.uniqueSongs + '곡</span>' +
        s.kinds.map(function (k) {
          return '<span class="st-pill st-kind-pill" data-st-kind="' + esc(k.label) + '">' + esc(k.label) + ' ' + k.count + '</span>';
        }).join('') +
      '</div>' +
      '<p class="st-hero-note">찬양_공지 기록을 곡명·구분 기준으로 센 값</p>' +
    '</div>';

  function topListHTML(id, title, sub, items, kind) {
    if (!items || !items.length) return '';
    var max = items[0].count || 1;
    var rows = items.map(function (it, i) {
      var nameHtml = kind === 'song'
        ? esc(it.song) + (it.composer ? ' <small>(' + esc(it.composer) + ')</small>' : '')
        : esc(it.name);
      return '<div class="st-top-row ' + kind + '-row" data-rank="' + (i + 1) + '">' +
          '<span class="st-rank">' + (i + 1) + '</span>' +
          '<div class="st-top-main"><div class="st-top-t">' + nameHtml + '</div>' +
            '<div class="st-top-bar"><i style="width:' + statsPct(it.count, max) + '%"></i></div></div>' +
          '<span class="st-top-n">' + it.count + '</span>' +
        '</div>';
    }).join('');
    return '<div class="st-card" id="' + id + '"><div class="st-card-h"><h3>' + esc(title) + '</h3><small>' + esc(sub) + '</small></div>' +
      '<div class="st-top">' + rows + '</div></div>';
  }

  var kindCard = '<div class="st-card" id="st-kinds"><div class="st-card-h"><h3>구분별 기록</h3><small>총 ' + s.total + '곡</small></div>' +
    '<div class="st-break">' + s.kinds.map(function (k) {
      return '<span class="st-bpill" data-st-kind="' + esc(k.label) + '">' + esc(k.label) + ' <b>' + k.count + '</b></span>';
    }).join('') + '</div></div>';

  var songCard = topListHTML('st-top-songs', '가장 많이 부른 곡 TOP 10', '곡명 + 작곡가 기준', s.songsTop, 'song');
  var compCard = topListHTML('st-top-composers', '작곡가 TOP 10', '표기 흔들림 합산', s.composersTop, 'composer');

  var ymax = 0;
  s.years.forEach(function (y) { if (y.count > ymax) ymax = y.count; });
  var yearRows = s.years.map(function (y) {
    var cls = 'st-row st-year-row' + (y.count === ymax && ymax > 0 ? ' top' : '') + (y.count === 0 ? ' zero' : '');
    return '<div class="' + cls + '" data-st-year="' + esc(y.label) + '">' +
        '<span class="st-l">' + esc(y.label) + '</span>' +
        '<span class="st-b"><i style="width:' + statsPct(y.count, ymax) + '%"></i></span>' +
        '<span class="st-n">' + y.count + '</span>' +
      '</div>';
  }).join('');
  var yearCard = '<div class="st-card" id="st-years"><div class="st-card-h"><h3>연도별 찬양</h3><small>날짜 기준</small></div>' +
    '<div class="st-rows">' + yearRows + '</div></div>';

  var srcCard = '';
  if (s.sourceTotal > 0) {
    var srcItems = s.sourcesTop.slice();
    if (s.sourceRest > 0) srcItems.push({ label: '그 외', count: s.sourceRest });
    var smax = srcItems.length ? srcItems[0].count : 1;
    var srcRows = srcItems.map(function (x) {
      return '<div class="st-row st-src-row" data-st-src="' + esc(x.label) + '">' +
          '<span class="st-l">' + esc(x.label) + '</span>' +
          '<span class="st-b"><i style="width:' + statsPct(x.count, smax) + '%"></i></span>' +
          '<span class="st-n">' + x.count + '</span>' +
        '</div>';
    }).join('');
    srcCard = '<div class="st-card" id="st-sources"><div class="st-card-h"><h3>출처</h3><small>출처가 적힌 ' + s.sourceTotal + '곡</small></div>' +
      '<div class="st-rows">' + srcRows + '</div></div>';
  }

  return hero + kindCard + songCard + compCard + yearCard + srcCard;
}

/* ── 통계 명단 시트 아래로 끌어 내리기 (pull-to-dismiss) ──
   단원 상세(mmSheet)·찬양 상세(wmSheet)와 같은 방식입니다.
   본문(#sd-scroll)이 최상단(scrollTop <= 0)이거나 핸들·헤더에서 시작할 때만 아래로 당겨 닫습니다. */
var sdSheet = elStatsDrill ? elStatsDrill.querySelector('.sd-sheet') : null;
var sdBackEl = elStatsDrill ? elStatsDrill.querySelector('.sd-back') : null;
var sdDrag = null;
var sdDragResetTimer = null;
var sdDragIgnoreClick = 0;
var SD_DRAG_START = 6;      // 이만큼 움직여야 드래그로 인정 (px)
var SD_DISMISS_PX = 80;     // 이 이상 내리면 닫기
var SD_FLICK_PX = 45;       // 짧은 시간에 이 이상 내리면 빠른 플릭으로 닫기
var SD_FLICK_MS = 260;      // 플릭으로 보는 최대 시간 (ms)
var SD_FLICK_V = 0.55;      // 플릭 속도 기준 (px/ms)

function sdDragStart(e) {
  if (!sdSheet || !elStatsDrill || elStatsDrill.hidden || !elStatsDrill.classList.contains('open')) return;
  if (!e.touches || e.touches.length !== 1) { sdDrag = null; return; }
  var t = e.touches[0];
  var scrollTop = elStatsDrillScroll ? elStatsDrillScroll.scrollTop : 0;
  var target = e.target;
  // 상단 핸들·헤더에서 시작한 터치는 스크롤 위치와 상관없이 끌어 내리기 허용
  var fromHeader = !!(target && target.closest && target.closest('.sd-grab, .sd-head'));
  if (scrollTop > 0 && !fromHeader) return;
  sdDrag = {
    id: t.identifier === undefined ? null : t.identifier,
    startX: t.clientX, startY: t.clientY,
    lastY: t.clientY, startT: Date.now(),
    fromHeader: fromHeader,
    active: false
  };
}

function sdDragMove(e) {
  if (!sdDrag) return;
  var t = e.touches && e.touches[0];
  if (!t) return;
  if (sdDrag.id !== null && t.identifier !== undefined && t.identifier !== sdDrag.id) return;
  var dx = t.clientX - sdDrag.startX;
  var dy = t.clientY - sdDrag.startY;
  if (!sdDrag.active) {
    // 가로 제스처는 무시 (안쪽 가로 스크롤·스와이프에 맡김)
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > SD_DRAG_START) { sdDrag = null; return; }
    // 위로 미는 동작은 일반 내부 스크롤에 맡김
    if (dy < -SD_DRAG_START) { sdDrag = null; return; }
    if (dy < SD_DRAG_START) return;
    if (!sdDrag.fromHeader && elStatsDrillScroll && elStatsDrillScroll.scrollTop > 0) { sdDrag = null; return; }
    sdDrag.active = true;
    sdDragIgnoreClick = Date.now() + 500;
    if (sdSheet) sdSheet.style.transition = 'none';
  }
  if (e.cancelable) e.preventDefault();
  var d = Math.max(0, dy);
  sdDrag.lastY = t.clientY;
  if (sdSheet) sdSheet.style.transform = 'translateY(' + d + 'px)';
  if (sdBackEl) sdBackEl.style.opacity = String(Math.max(0, 1 - d / 480));
}

function sdDragFinish(e, cancelled) {
  if (!sdDrag) return;
  var d = sdDrag;
  sdDrag = null;
  if (!d.active) return;
  var t = (e && e.changedTouches && e.changedTouches[0]) || null;
  var endY = t ? t.clientY : d.lastY;
  var dy = Math.max(0, endY - d.startY);
  var dt = Math.max(1, Date.now() - d.startT);
  var v = dy / dt;
  var shouldClose = !cancelled && (
    dy >= SD_DISMISS_PX ||
    (dy >= SD_FLICK_PX && (dt <= SD_FLICK_MS || v >= SD_FLICK_V))
  );
  if (sdSheet) {
    sdSheet.style.transition = '';
    if (shouldClose) {
      sdSheet.style.transform = '';
      if (sdBackEl) sdBackEl.style.opacity = '';
    } else {
      sdSheet.style.transform = 'translateY(0)';
      if (sdBackEl) sdBackEl.style.opacity = '1';
    }
  }
  if (shouldClose) {
    closeStatsDrill();
    return;
  }
  if (sdDragResetTimer) clearTimeout(sdDragResetTimer);
  sdDragResetTimer = setTimeout(function () {
    sdDragResetTimer = null;
    if (!sdDrag && sdSheet && elStatsDrill && elStatsDrill.classList.contains('open')) {
      sdSheet.style.transition = '';
      sdSheet.style.transform = '';
      if (sdBackEl) sdBackEl.style.opacity = '';
    }
  }, 320);
}

if (sdSheet) {
  sdSheet.addEventListener('touchstart', sdDragStart, { passive: true });
  sdSheet.addEventListener('touchmove', sdDragMove, { passive: false });
  sdSheet.addEventListener('touchend', function (e) { sdDragFinish(e, false); }, { passive: true });
  sdSheet.addEventListener('touchcancel', function (e) { sdDragFinish(e, true); }, { passive: true });
}

/* ── 드릴다운 이벤트 ───────────────────────────── */
(function bindStatsDrillEvents() {
  if (!elStatsDrill) return;
  elStatsDrill.addEventListener('click', function (e) {
    if (Date.now() < sdDragIgnoreClick) return;
    if (e.target.closest && e.target.closest('[data-sd-close]')) { closeStatsDrill(); return; }
    var item = e.target.closest ? e.target.closest('[data-sd-mid]') : null;
    if (item) {
      var mid = item.getAttribute('data-sd-mid');
      if (mid && typeof openMemberModal === 'function') openMemberModal(mid);
    }
  });
  elStatsDrill.addEventListener('error', function (e) {
    var img = e.target;
    if (img && img.tagName === 'IMG' && img.parentNode && img.parentNode.classList && img.parentNode.classList.contains('sd-ava')) {
      img.parentNode.removeChild(img);
    }
  }, true);
})();
