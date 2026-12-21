/* 성가대 통계 화면 */
'use strict';

/* ── 📊 성가대 통계 화면 ────────────────────────
   햄버거 메뉴 '통계'로 여는 전체 화면 오버레이. DATA.stats.members(서버 집계)와
   DATA.worships(찬양_공지)로 화면에서 바로 계산합니다. 숫자는 하드코딩하지 않습니다. */
var statsSkipPop = 0;   // 나가기 버튼 등으로 직접 닫으며 부른 history.back()의 popstate 무시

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
  renderStats();
  trackTabView('stats', '통계');
  try { elStats.scrollTop = 0; } catch (e) { /* 무시 */ }
}

// 통계 오버레이 UI만 닫습니다. (히스토리는 건드리지 않음)
function hideStatsModal() {
  if (!elStats) return;
  elStats.hidden = true;
  elStats.setAttribute('aria-hidden', 'true');
  if (!elAdm || elAdm.hidden) {
    document.documentElement.classList.remove('adm-lock');
    document.body.classList.remove('adm-lock');
  }
  statsState.open = false;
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
  renderStats();
  if (elStats) { try { elStats.scrollTop = 0; } catch (e) { /* 무시 */ } }
}

/* 성가대원 통계 범위 전환: all(전체) | choir(성가대) | orchestra(오케스트라) */
function switchStatsScope(key) {
  statsState.scope = (key === 'choir' || key === 'orchestra') ? key : 'all';
  if (!elStatsBody) return;
  elStatsBody.innerHTML = renderStatsMembers();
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
    var cls = 'st-row st-sec-row' + (s.count === secMax && secMax > 0 ? ' top' : '') + (s.count === 0 ? ' zero' : '');
    return '<div class="' + cls + '" data-st-section="' + esc(s.key) + '">' +
        '<span class="st-l">' + esc(s.label) + '</span>' +
        '<span class="st-b"><i style="width:' + statsPct(s.count, secMax) + '%"></i></span>' +
        '<span class="st-n">' + s.count + '</span>' +
      '</div>';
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
        '<div class="st-leg st-gender-female" data-st-gender="female"><span class="dot gf"></span><span>여성</span><b>' + gf + '</b><span class="pct">' + gp(gf) + '%</span></div>' +
        '<div class="st-leg st-gender-male" data-st-gender="male"><span class="dot gm"></span><span>남성</span><b>' + gm + '</b><span class="pct">' + gp(gm) + '%</span></div>' +
        (gu ? '<div class="st-leg st-gender-unknown" data-st-gender="unknown"><span class="dot gu"></span><span>미지정</span><b>' + gu + '</b><span class="pct">' + gp(gu) + '%</span></div>' : '') +
      '</div>' +
    '</div>';

  function barCard(id, title, sub, items, rowCls, attr) {
    var arr = items || [];
    var max = 0;
    arr.forEach(function (x) { if (x.count > max) max = x.count; });
    var rows = arr.map(function (x) {
      var cls = 'st-row ' + rowCls + (x.count === max && max > 0 ? ' top' : '') + (x.count === 0 ? ' zero' : '');
      return '<div class="' + cls + '" ' + attr + '="' + esc(x.label) + '">' +
          '<span class="st-l">' + esc(x.label) + '</span>' +
          '<span class="st-b"><i style="width:' + statsPct(x.count, max) + '%"></i></span>' +
          '<span class="st-n">' + x.count + '</span>' +
        '</div>';
    }).join('');
    return '<div class="st-card" id="' + id + '"><div class="st-card-h"><h3>' + esc(title) + '</h3><small>' + esc(sub) + '</small></div>' +
      '<div class="st-rows">' + rows + '</div></div>';
  }

  var ageCard = barCard('st-ages', '나이대', '2026년 기준', sc.ages, 'st-age-row', 'data-st-label');
  var joinCard = barCard('st-joined', '입단 연차', '2026년 기준', sc.joined, 'st-join-row', 'data-st-label');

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
    if (yr >= 2019 && yr <= 2026) years[yr] = (years[yr] || 0) + 1;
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
  for (var yy = 2019; yy <= 2026; yy++) yearArr.push({ label: String(yy), count: years[yy] || 0 });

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
