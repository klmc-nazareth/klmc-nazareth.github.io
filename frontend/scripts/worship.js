/* 찬양·공지 목록·상세 모달·좋아요/댓글 */
'use strict';

/* ── 찬양·공지 ───────────────────────────────── */
var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
var WORSHIP_PAGE = 12;
var WORSHIP_FAV_KEY = 'nasaret_worship_favs';
var W_FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'am', label: '주일오전' },
  { key: 'pm', label: '주일오후' },
  { key: 'special', label: '특별찬양' },
  { key: 'fav', label: '★ 즐겨찾기' }
];

function worshipDateLabel(d) {
  var m = String(d || '').match(/^(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})/);
  if (!m) return String(d || '');
  var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var wd = isNaN(dt.getTime()) ? '' : ' (' + WEEKDAYS[dt.getDay()] + ')';
  return m[1] + '.' + ('0' + m[2]).slice(-2) + '.' + ('0' + m[3]).slice(-2) + wd;
}

function kindClass(kind) {
  var k = String(kind || '');
  if (k.indexOf('특별') >= 0 || k.indexOf('특송') >= 0) return ' k-indigo';
  if (k.indexOf('오전') >= 0 || k.indexOf('주일찬양') >= 0) return ' k-teal';
  if (k.indexOf('저녁') >= 0 || k.indexOf('오후') >= 0) return ' k-indigo';
  if (k.indexOf('연습') >= 0) return ' k-gray';
  return '';
}

// 공지내용은 ' / ' (양쪽에 띄어쓰기) 또는 줄바꿈으로 나눠 여러 줄로 보여 줍니다.
// '12/2(수)' 같은 날짜 표기를 자르지 않도록 띄어쓰기 있는 슬래시만 구분자로 봅니다.
function noticeLines(notice) {
  return String(notice || '').split(/\s+\/\s+|\r?\n+/).map(function (s) {
    return s.replace(/^\s+|\s+$/g, '');
  }).filter(function (s) { return !!s; });
}

// 즐겨찾기: 연습 영상 → 실황 순으로 videoId 가 있으면 videoId, 없으면 날짜+제목 기준으로 저장합니다.
// (기존 v:연습videoId 즐겨찾기는 그대로 호환됩니다)
function worshipKey(w) {
  var vid = w.videoId || w.liveVideoId || '';
  return vid ? ('v:' + vid) : ('t:' + (w.date || '') + '|' + (w.title || ''));
}

// 화면에 보여 줄 곡명: G열 곡명(song) 우선, 없으면 C열 원문 제목(title), 둘 다 없으면 '찬양 영상'.
function worshipDisplayTitle(w) {
  if (!w) return '찬양 영상';
  return w.song || w.title || '찬양 영상';
}

// 곡명 아래 보조 줄: 작곡가 · 출처 (있는 것만)
function worshipByline(w) {
  if (!w) return '';
  return [w.composer, w.source].filter(function (x) { return !!x; }).join(' · ');
}

// 상세 모달 보조 줄: 작곡가 · 출처 · 원본일자
function worshipModalByline(w) {
  var parts = [worshipByline(w)];
  if (w && w.originDate) parts.push('원본 ' + w.originDate);
  return parts.filter(function (x) { return !!x; }).join(' · ');
}

// 좋아요·댓글 반응: 서버 응답 DATA.worshipReactions 를 키(worshipKey)별로 읽고 씁니다.
function reactionOf(key) {
  if (!DATA) return { likeCount: 0, likedByMe: false, comments: [] };
  if (!DATA.worshipReactions) DATA.worshipReactions = {};
  var map = DATA.worshipReactions;
  var r = map[key];
  if (!r) { r = map[key] = { likeCount: 0, likedByMe: false, comments: [] }; }
  if (!r.comments) r.comments = [];
  r.likeCount = Number(r.likeCount) || 0;
  r.likedByMe = !!r.likedByMe;
  return r;
}

function reactionText(r) {
  if (!r) return '';
  var parts = [];
  if (r.likeCount > 0) parts.push('♥ ' + r.likeCount);
  if (r.comments && r.comments.length > 0) parts.push('💬 ' + r.comments.length);
  return parts.join(' · ');
}

function readFavs() {
  try {
    var a = JSON.parse(localStorage.getItem(WORSHIP_FAV_KEY) || '[]');
    return Object.prototype.toString.call(a) === '[object Array]' ? a : [];
  } catch (e) { return []; }
}

function saveFavs(list) {
  try { localStorage.setItem(WORSHIP_FAV_KEY, JSON.stringify(list)); } catch (e) { /* 저장소를 쓸 수 없으면 이번 방문 동안만 유지 */ }
}

// 구분 필터: 새 구분(주일오전·주일오후·특별찬양)과 기존 시트 구분(오전예배·저녁예배·주일찬양·연습)을 유연하게 맞춥니다.
function matchWorshipFilter(w, filter, favs) {
  var k = String(w.kind || '');
  if (filter === 'fav') return (favs || readFavs()).indexOf(worshipKey(w)) >= 0;
  if (filter === 'am') return /주일오전|오전|주일찬양/.test(k);
  if (filter === 'pm') return /주일오후|오후|저녁/.test(k);
  if (filter === 'special') return /특별|특송/.test(k);
  return true;
}

function matchWorshipQuery(w, q) {
  var tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  var hay = [w.title, w.song, w.composer, w.source, w.date, worshipDateLabel(w.date), w.kind, w.notice, w.url, w.videoId, w.liveUrl, w.liveVideoId]
    .join(' ').toLowerCase();
  for (var i = 0; i < tokens.length; i++) { if (hay.indexOf(tokens[i]) < 0) return false; }
  return true;
}

// 연습 영상(D열)과 예배 실황(F열) 중 있는 영상을 골라 줍니다.
function worshipSources(w) {
  var p = w.videoId || '';
  var l = w.liveVideoId || '';
  return {
    practice: p ? { id: p, url: w.url || ('https://youtu.be/' + p) } : null,
    live: l ? { id: l, url: w.liveUrl || ('https://youtu.be/' + l) } : null
  };
}

// 기본 선택: 둘 다 있으면 맨 위 카드(이번 주, idx === 0)는 연습 영상, 그 밖에는 예배 실황.
function worshipDefaultSrc(src, idx) {
  if (src.practice && src.live) return idx === 0 ? 'practice' : 'live';
  return src.live ? 'live' : 'practice';
}

function worshipCardHTML(w, newest, favs, idx) {
  var src = worshipSources(w);
  var pHas = !!src.practice, lHas = !!src.live;
  var both = pHas && lHas;
  var hasVideo = pHas || lHas;
  var active = hasVideo ? worshipDefaultSrc(src, idx) : '';
  var cur = hasVideo ? src[active] : null;
  var isNow = !!newest && w.date === newest;
  var wkey = worshipKey(w);
  var favOn = (favs || []).indexOf(wkey) >= 0;
  var reactTxt = reactionText(reactionOf(wkey));
  var dispTitle = worshipDisplayTitle(w);
  var byline = worshipByline(w);

  // 한 가지 영상만 있으면 뱃지, 둘 다 있으면 [🎧 연습 영상] / [🎥 예배 실황] 전환 버튼
  var vbadge = '';
  var vtabs = '';
  if (both) {
    vtabs = '<div class="wvtabs" role="group" aria-label="영상 종류 선택">' +
        '<button type="button" class="wvtab' + (active === 'practice' ? ' on' : '') + '" data-vsrc="practice" aria-pressed="' + (active === 'practice' ? 'true' : 'false') + '"><span class="wv-emoji" aria-hidden="true">🎧</span>연습 영상</button>' +
        '<button type="button" class="wvtab' + (active === 'live' ? ' on' : '') + '" data-vsrc="live" aria-pressed="' + (active === 'live' ? 'true' : 'false') + '"><span class="wv-emoji" aria-hidden="true">🎥</span>예배 실황</button>' +
      '</div>';
  } else if (pHas) {
    vbadge = '<span class="wvbadge prac"><span class="wv-emoji" aria-hidden="true">🎧</span>연습 영상</span>';
  } else if (lHas) {
    vbadge = '<span class="wvbadge live"><span class="wv-emoji" aria-hidden="true">🎥</span>예배 실황</span>';
  }

  var thumb = '';
  if (hasVideo) {
    thumb = '<a class="wthumb" href="' + esc(cur.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(dispTitle) + ' 상세 보기">' +
        '<span class="wph" aria-hidden="true"><svg class="ic"><use href="#i-yt"/></svg></span>' +
        '<img src="https://i.ytimg.com/vi/' + esc(cur.id) + '/hqdefault.jpg" data-yt="' + esc(cur.id) + '" alt="" loading="lazy" decoding="async">' +
        '<span class="wplay" aria-hidden="true"><svg class="ic"><use href="#i-play"/></svg></span>' +
      '</a>';
  } else {
    thumb = '<div class="wnovid"><svg class="ic" aria-hidden="true"><use href="#i-note"/></svg><span>등록된 영상 링크가 없습니다</span></div>';
  }

  var favBtn = '<button class="wact' + (favOn ? ' fav-on' : '') + '" type="button" data-fav="' + esc(worshipKey(w)) + '" aria-pressed="' + (favOn ? 'true' : 'false') + '" aria-label="' + (favOn ? '즐겨찾기 해제' : '즐겨찾기 추가') + '"><svg class="ic" aria-hidden="true"><use href="#' + (favOn ? 'i-star' : 'i-staro') + '"/></svg><span>' + (favOn ? '즐겨찾기됨' : '즐겨찾기') + '</span></button>';

  var acts = '';
  if (hasVideo) {
    acts = '<div class="wacts">' +
      '<button class="wact" type="button" data-embed="' + esc(cur.id) + '" aria-expanded="false"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>이 화면에서 보기</button>' +
      '<a class="wact" data-watch href="' + esc(cur.url) + '" target="_blank" rel="noopener noreferrer"><svg class="ic" aria-hidden="true"><use href="#i-yt"/></svg>유튜브에서 보기</a>' +
      '<button class="wact" type="button" data-share="' + esc(cur.url) + '" data-share-title="' + esc(dispTitle) + '" data-share-date="' + esc(worshipDateLabel(w.date)) + '" aria-label="' + esc(dispTitle + ' 공유') + '"><svg class="ic" aria-hidden="true"><use href="#i-share"/></svg>공유</button>' +
      favBtn +
    '</div>';
  } else {
    acts = '<div class="wacts">' + favBtn + '</div>';
  }

  var notice = noticeLines(w.notice);
  var noticeHTML = notice.length
    ? '<div class="wnotice"><div class="wnotice-h"><svg class="ic" aria-hidden="true"><use href="#i-bell"/></svg>공지</div><ul>' +
        notice.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') +
      '</ul></div>'
    : '';

  return '<article class="wcard' + (isNow ? ' now' : '') + '" data-wcard data-wkey="' + esc(wkey) + '" data-src="' + esc(active) + '"' +
      ' data-pvid="' + esc(pHas ? src.practice.id : '') + '" data-purl="' + esc(pHas ? src.practice.url : '') + '"' +
      ' data-lvid="' + esc(lHas ? src.live.id : '') + '" data-lurl="' + esc(lHas ? src.live.url : '') + '">' +
      '<div class="wtop">' +
        '<div class="wdate">' + esc(worshipDateLabel(w.date)) + '</div>' +
        '<div class="wbadges">' +
          (w.kind ? '<span class="wkind' + kindClass(w.kind) + '">' + esc(w.kind) + '</span>' : '') +
          vbadge +
          (isNow ? '<span class="wnow">이번 주</span>' : '') +
        '</div>' +
      '</div>' +
      vtabs +
      thumb +
      '<div class="wtitle">' + esc(dispTitle) + '</div>' +
      (byline ? '<div class="wbyline">' + esc(byline) + '</div>' : '') +
      '<div class="wreact" data-wreact' + (reactTxt ? '' : ' hidden') + '>' + esc(reactTxt) + '</div>' +
      acts +
      '<div class="wframe" hidden></div>' +
      noticeHTML +
    '</article>';
}

// 카드 안에서 연습 영상 ↔ 예배 실황 전환: 썸네일·재생·유튜브 링크·공유를 한 번에 바꿉니다.
function setWorshipSource(card, srcKey) {
  if (!card) return;
  var vid = card.getAttribute(srcKey === 'live' ? 'data-lvid' : 'data-pvid') || '';
  if (!vid) return;
  var url = card.getAttribute(srcKey === 'live' ? 'data-lurl' : 'data-purl') || ('https://youtu.be/' + vid);
  card.setAttribute('data-src', srcKey);

  var tabs = card.querySelectorAll('[data-vsrc]');
  Array.prototype.forEach.call(tabs, function (t) {
    var on = t.getAttribute('data-vsrc') === srcKey;
    t.classList.toggle('on', on);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  var thumb = card.querySelector('.wthumb');
  if (thumb) thumb.setAttribute('href', url);
  var img = card.querySelector('.wthumb img');
  if (img) {
    img.setAttribute('src', 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg');
    img.setAttribute('data-yt', vid);
  }

  // 보고 있던 영상이 재생 중이면 닫고 버튼을 되돌립니다.
  var frame = card.querySelector('.wframe');
  var emb = card.querySelector('[data-embed]');
  if (frame && !frame.hidden) {
    frame.hidden = true;
    frame.innerHTML = '';
    if (thumb) thumb.style.display = '';
  }
  if (emb) {
    emb.setAttribute('data-embed', vid);
    emb.setAttribute('aria-expanded', 'false');
    emb.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>이 화면에서 보기';
  }
  var watch = card.querySelector('[data-watch]');
  if (watch) watch.setAttribute('href', url);
  var sh = card.querySelector('[data-share]');
  if (sh) sh.setAttribute('data-share', url);
}

function renderWorship() {
  var all = (DATA && DATA.worships) || [];
  var html = '<div class="phead"><h2>찬양·공지</h2><p>주일 찬양곡과 성가대 공지를 모아 두었습니다</p></div>';
  if (!all.length) {
    return html + '<p class="empty">찬양·공지 자료가 없습니다.<br>구글 시트 ‘찬양_공지’ 탭에 내용을 넣으면 여기에 표시됩니다.</p>';
  }
  html += '<p class="whint">카드를 누르면 영상을 크게 보고 좋아요·댓글을 남길 수 있어요.</p>';

  var favs = readFavs();

  // 구분 필터 칩 (가로 스크롤)
  html += '<div class="wchips" role="group" aria-label="찬양 구분 필터">';
  W_FILTERS.forEach(function (f) {
    var on = state.wFilter === f.key;
    html += '<button type="button" class="wchip' + (on ? ' on' : '') + (f.key === 'fav' ? ' fav' : '') + '" data-wchip="' + f.key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(f.label) + '</button>';
  });
  html += '</div>';

  var q = state.q;
  var list = all.filter(function (w) {
    return matchWorshipFilter(w, state.wFilter, favs) && matchWorshipQuery(w, q);
  });

  if (!list.length) {
    var msg;
    if (q) msg = '‘' + esc(q) + '’ 검색 결과가 없습니다.<br>곡명 · 작곡가 · 날짜 · 구분 · 공지 내용으로 다시 찾아보세요.';
    else if (state.wFilter === 'fav') msg = '즐겨찾기한 찬양이 없습니다.<br>카드의 <b>즐겨찾기</b> 버튼을 누르면 여기에 모입니다.';
    else msg = '이 구분의 찬양·공지가 없습니다.';
    return html + '<p class="empty">' + msg + '</p>';
  }

  // 가장 최신 날짜의 카드에 '이번 주' 뱃지를 답니다.
  var newest = '';
  all.forEach(function (w) { if ((w.date || '') > newest) newest = w.date || ''; });

  // 50곡 이상 대비: 한 번에 12개씩만 그리고, 하단 버튼으로 더 불러옵니다.
  var limit = state.wLimit > 0 ? state.wLimit : WORSHIP_PAGE;
  var shown = list.slice(0, limit);
  shown.forEach(function (w, idx) { html += worshipCardHTML(w, newest, favs, idx); });

  var remain = list.length - shown.length;
  if (remain > 0) {
    html += '<button type="button" class="wmore" data-more="1">이전 찬양 더 보기 (남은 ' + remain + '곡)</button>';
  } else {
    html += '<div class="wmore-end">찬양·공지 ' + list.length + '곡을 모두 보았습니다</div>';
  }
  return html;
}

// 카드 안에서 바로 유튜브 보기 ↔ 썸네일로 되돌리기
function toggleWorshipEmbed(btn) {
  var card = btn.closest ? btn.closest('.wcard') : null;
  if (!card) return;
  var frame = card.querySelector('.wframe');
  var thumb = card.querySelector('.wthumb');
  var vid = btn.getAttribute('data-embed');
  if (!frame || !vid) return;

  if (!frame.hidden) {
    frame.hidden = true;
    frame.innerHTML = '';
    if (thumb) thumb.style.display = '';
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>이 화면에서 보기';
    return;
  }
  frame.innerHTML = '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?autoplay=1&playsinline=1&rel=0" title="찬양 영상 재생" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
  frame.hidden = false;
  if (thumb) thumb.style.display = 'none';
  btn.setAttribute('aria-expanded', 'true');
  btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-x"/></svg>재생 닫기';
}

function copyToClipboard(text, okMsg, failMsg) {
  function fallback() {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e1) { ok = false; }
      document.body.removeChild(ta);
      if (ok) { toast(okMsg); return; }
    } catch (e2) { /* 무시 */ }
    toast(failMsg || '복사하지 못했어요.', true);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } catch (e3) { fallback(); }
    return;
  }
  fallback();
}

// 공유: Web Share API를 지원하면 네이티브 공유 창을 열고,
// 미지원 환경(PC 브라우저·일부 인앱 브라우저)이나 공유 오류 시에는 클립보드 복사로 폴백합니다.
function shareWorship(url, title, dateLabel) {
  if (!url) return;
  var t = title || '찬양 영상';
  var d = dateLabel || '';
  var shareText = APP_CONFIG.sharePrefix + ' ' + (d ? d + ' · ' : '') + t;
  function copyFallback() {
    copyToClipboard(url, '링크를 복사했어요', '복사하지 못했어요. 길게 눌러 복사해 주세요.');
  }
  if (typeof navigator.share !== 'function') { copyFallback(); return; }
  var p;
  try {
    p = navigator.share({ text: shareText, url: url });
  } catch (e1) {
    copyFallback();
    return;
  }
  if (p && typeof p.then === 'function') {
    p.then(null, function (err) {
      // 사용자가 공유 창을 그냥 닫은 경우(AbortError)는 조용히 무시합니다.
      if (err && err.name === 'AbortError') return;
      copyFallback();
    });
  }
}

function applyFavBtn(btn, on) {
  if (!btn) return;
  btn.classList.toggle('fav-on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', on ? '즐겨찾기 해제' : '즐겨찾기 추가');
  btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#' + (on ? 'i-star' : 'i-staro') + '"/></svg><span>' + (on ? '즐겨찾기됨' : '즐겨찾기') + '</span>';
}

// 같은 키의 즐겨찾기 버튼(카드 + 모달)을 모두 같은 상태로 맞춥니다.
function syncFavButtons(key, on) {
  var nodes = document.querySelectorAll('[data-fav]');
  Array.prototype.forEach.call(nodes, function (b) {
    if (b.getAttribute('data-fav') === key) applyFavBtn(b, on);
  });
}

function toggleWorshipFav(btn) {
  var key = btn.getAttribute('data-fav');
  if (!key) return;
  var favs = readFavs();
  var i = favs.indexOf(key);
  var on;
  if (i >= 0) { favs.splice(i, 1); on = false; }
  else { favs.push(key); on = true; }
  saveFavs(favs);
  toast(on ? '즐겨찾기에 추가했어요' : '즐겨찾기에서 뺐어요');
  if (state.wFilter === 'fav' && !on) {
    elBody.innerHTML = renderWorship();
    syncFavButtons(key, on);
    return;
  }
  syncFavButtons(key, on);
}

/* ── 찬양 상세 모달 ─────────────────────────── */
var WORSHIPS_BY_KEY = {};
var wmKey = '';
var wmLastFocus = null;
var wmHistoryPushed = false;
var wmSkipPop = 0;
var wmLikeBusy = false;
var wmCommentBusy = false;
var wmDelBusy = false;

function indexWorships(data) {
  WORSHIPS_BY_KEY = {};
  if (!data || !data.worships) return;
  data.worships.forEach(function (w, i) {
    var k = worshipKey(w);
    if (!WORSHIPS_BY_KEY[k]) WORSHIPS_BY_KEY[k] = { w: w, idx: i };
  });
}

function wmOpen() { return !!(elWM && !elWM.hidden); }

function wmStateIsWorship() {
  try { return !!(window.history && history.state && history.state.nasaretWorship); } catch (e) { return false; }
}

function wmUpdateCard(key) {
  if (!key) return;
  var txt = reactionText(reactionOf(key));
  var nodes = document.querySelectorAll('#body .wcard[data-wkey]');
  Array.prototype.forEach.call(nodes, function (c) {
    if (c.getAttribute('data-wkey') !== key) return;
    var box = c.querySelector('[data-wreact]');
    if (!box) return;
    box.textContent = txt;
    box.hidden = !txt;
  });
}

function wmNewestDate() {
  var newest = '';
  ((DATA && DATA.worships) || []).forEach(function (w) { if ((w.date || '') > newest) newest = w.date || ''; });
  return newest;
}

function wmDefaultSrc(w, want) {
  var src = worshipSources(w);
  if (want === 'practice' && src.practice) return 'practice';
  if (want === 'live' && src.live) return 'live';
  var entry = WORSHIPS_BY_KEY[worshipKey(w)];
  var d = worshipDefaultSrc(src, entry ? entry.idx : 1);
  return src[d] ? d : '';
}

function commentItemHTML(c) {
  var mine = !!(DATA && c && c.name && c.name === DATA.viewer);
  return '<div class="wm-c" data-cid="' + esc(c.id) + '">' +
      '<div class="wm-c-head">' +
        '<b class="wm-c-name">' + esc(c.name) + '</b>' +
        '<span class="wm-c-at">' + esc(c.at) + '</span>' +
        (mine ? '<button type="button" class="wm-cdel" data-wmdel="' + esc(c.id) + '">삭제</button>' : '') +
      '</div>' +
      '<p class="wm-c-text">' + esc(c.text) + '</p>' +
    '</div>';
}

function commentsHTML(react) {
  var cs = (react && react.comments) || [];
  if (!cs.length) return '<p class="wm-cnone">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>';
  return cs.map(commentItemHTML).join('');
}

function worshipModalHTML(w, key, activeSrc) {
  var src = worshipSources(w);
  var pHas = !!src.practice, lHas = !!src.live;
  var both = pHas && lHas;
  var hasVideo = pHas || lHas;
  var active = hasVideo ? activeSrc : '';
  var cur = hasVideo ? src[active] : null;
  var isNow = !!w.date && w.date === wmNewestDate();
  var react = reactionOf(key);
  var favOn = readFavs().indexOf(key) >= 0;
  var dispTitle = worshipDisplayTitle(w);
  var modalByline = worshipModalByline(w);

  var badges = '';
  if (w.kind) badges += '<span class="wkind' + kindClass(w.kind) + '">' + esc(w.kind) + '</span>';
  if (!both && pHas) badges += '<span class="wvbadge prac"><span class="wv-emoji" aria-hidden="true">🎧</span>연습 영상</span>';
  if (!both && lHas) badges += '<span class="wvbadge live"><span class="wv-emoji" aria-hidden="true">🎥</span>예배 실황</span>';
  if (isNow) badges += '<span class="wnow">이번 주</span>';

  var vtabs = '';
  if (both) {
    vtabs = '<div class="wvtabs wm-srcbar" role="group" aria-label="영상 종류 선택">' +
        '<button type="button" class="wvtab' + (active === 'practice' ? ' on' : '') + '" data-wmsrc="practice" aria-pressed="' + (active === 'practice' ? 'true' : 'false') + '"><span class="wv-emoji" aria-hidden="true">🎧</span>연습 영상</button>' +
        '<button type="button" class="wvtab' + (active === 'live' ? ' on' : '') + '" data-wmsrc="live" aria-pressed="' + (active === 'live' ? 'true' : 'false') + '"><span class="wv-emoji" aria-hidden="true">🎥</span>예배 실황</button>' +
      '</div>';
  }

  var video;
  if (hasVideo) {
    video = '<div class="wm-video">' +
        '<button type="button" class="wm-thumb" data-wmplay="' + esc(cur.id) + '" aria-label="' + esc(dispTitle + ' 재생') + '">' +
          '<img src="https://i.ytimg.com/vi/' + esc(cur.id) + '/hqdefault.jpg" data-yt="' + esc(cur.id) + '" alt="">' +
          '<span class="wm-play" aria-hidden="true"><svg class="ic"><use href="#i-play"/></svg></span>' +
        '</button>' +
        '<div class="wm-frame" hidden></div>' +
      '</div>';
  } else {
    video = '<div class="wnovid wm-novid"><svg class="ic" aria-hidden="true"><use href="#i-note"/></svg><span>등록된 영상 링크가 없습니다</span></div>';
  }

  var acts = '<div class="wacts wm-acts">' +
    (hasVideo
      ? '<a class="wact" data-wmwatch href="' + esc(cur.url) + '" target="_blank" rel="noopener noreferrer"><svg class="ic" aria-hidden="true"><use href="#i-yt"/></svg>유튜브에서 보기</a>' +
        '<button class="wact" type="button" data-share="' + esc(cur.url) + '" data-share-title="' + esc(dispTitle) + '" data-share-date="' + esc(worshipDateLabel(w.date)) + '" aria-label="' + esc(dispTitle + ' 공유') + '"><svg class="ic" aria-hidden="true"><use href="#i-share"/></svg>공유</button>'
      : '') +
    '<button class="wact' + (favOn ? ' fav-on' : '') + '" type="button" data-fav="' + esc(key) + '" aria-pressed="' + (favOn ? 'true' : 'false') + '" aria-label="' + (favOn ? '즐겨찾기 해제' : '즐겨찾기 추가') + '"><svg class="ic" aria-hidden="true"><use href="#' + (favOn ? 'i-star' : 'i-staro') + '"/></svg><span>' + (favOn ? '즐겨찾기됨' : '즐겨찾기') + '</span></button>' +
  '</div>';

  var notice = noticeLines(w.notice);
  var noticeHTML = notice.length
    ? '<div class="wnotice"><div class="wnotice-h"><svg class="ic" aria-hidden="true"><use href="#i-bell"/></svg>공지</div><ul>' +
        notice.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') +
      '</ul></div>'
    : '';

  var likeHTML = '<div class="wm-reaction">' +
      '<button type="button" class="wm-like' + (react.likedByMe ? ' on' : '') + '" data-wmlike aria-pressed="' + (react.likedByMe ? 'true' : 'false') + '">' +
        '<span class="wm-heart" aria-hidden="true">♥</span> 좋아요 <b data-wmlikecount>' + react.likeCount + '</b>' +
      '</button>' +
    '</div>';

  var commentsChunk = commentsHTML(react);

  return '<div class="wm-head">' +
      '<div class="wm-badges">' + badges + '</div>' +
      (w.date ? '<div class="wm-date">' + esc(worshipDateLabel(w.date)) + '</div>' : '') +
      '<h2 class="wm-title" id="wm-title">' + esc(dispTitle) + '</h2>' +
      (modalByline ? '<div class="wm-byline">' + esc(modalByline) + '</div>' : '') +
    '</div>' +
    vtabs +
    video +
    acts +
    noticeHTML +
    likeHTML +
    '<section class="wm-sec" aria-labelledby="wm-comments-h">' +
      '<div class="wm-sec-h" id="wm-comments-h"><svg class="ic" aria-hidden="true"><use href="#i-sms"/></svg>댓글 <b data-wmccount>' + (react.comments ? react.comments.length : 0) + '</b></div>' +
      '<div class="wm-clist" data-wmclist>' + commentsChunk + '</div>' +
      '<div class="wm-form">' +
        '<textarea id="wm-input" class="wm-input" rows="2" maxlength="500" placeholder="댓글을 남겨 보세요 (최대 500자)" aria-label="댓글 입력"></textarea>' +
        '<div class="wm-form-foot">' +
          '<span class="wm-count" id="wm-count">0/500</span>' +
          '<button type="button" class="wm-send" id="wm-send">등록</button>' +
        '</div>' +
      '</div>' +
    '</section>';
}

function wmRenderComments() {
  if (!wmKey || !elWMBody) return;
  var react = reactionOf(wmKey);
  var list = elWMBody.querySelector('[data-wmclist]');
  var cnt = elWMBody.querySelector('[data-wmccount]');
  if (list) list.innerHTML = commentsHTML(react);
  if (cnt) cnt.textContent = String((react.comments || []).length);
}

function wmSyncLike() {
  if (!wmKey || !elWMBody) return;
  var react = reactionOf(wmKey);
  var btn = elWMBody.querySelector('[data-wmlike]');
  if (!btn) return;
  btn.classList.toggle('on', react.likedByMe);
  btn.setAttribute('aria-pressed', react.likedByMe ? 'true' : 'false');
  var b = btn.querySelector('[data-wmlikecount]');
  if (b) b.textContent = String(react.likeCount);
}

function wmUpdateCount() {
  if (!elWMBody) return;
  var ta = elWMBody.querySelector('#wm-input');
  var c = elWMBody.querySelector('#wm-count');
  if (!ta || !c) return;
  var n = ta.value.length;
  c.textContent = n + '/500';
  c.classList.toggle('full', n >= 500);
}

function openWorshipModal(key, wantSrc) {
  var entry = WORSHIPS_BY_KEY[key];
  if (!entry || !elWM || !elWMBody) return;
  var wasClosed = elWM.hidden;
  if (wasClosed) wmLastFocus = document.activeElement;
  wmKey = key;
  wmLikeBusy = false; wmCommentBusy = false; wmDelBusy = false;
  elWMBody.innerHTML = worshipModalHTML(entry.w, key, wmDefaultSrc(entry.w, wantSrc));
  elWM.hidden = false;
  elWM.setAttribute('aria-hidden', 'false');
  document.documentElement.classList.add('wm-lock');
  document.body.classList.add('wm-lock');
  requestAnimationFrame(function () {
    if (!elWM) return;
    elWM.classList.add('open');
    if (elWMScroll) elWMScroll.scrollTop = 0;
    var x = elWM.querySelector('.wm-x');
    if (x && x.focus) { try { x.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ } }
  });
  if (wasClosed && !wmStateIsWorship()) {
    try { history.pushState({ nasaretWorship: true }, ''); wmHistoryPushed = true; }
    catch (e2) { wmHistoryPushed = false; }
  }
}

function hideWorshipModal() {
  if (!elWM || elWM.hidden) return;
  if (wmDragResetTimer) { clearTimeout(wmDragResetTimer); wmDragResetTimer = null; }
  wmDrag = null;
  if (wmSheet) { wmSheet.style.transition = ''; wmSheet.style.transform = ''; }
  if (wmBackEl) wmBackEl.style.opacity = '';
  elWM.classList.remove('open');
  elWM.setAttribute('aria-hidden', 'true');
  document.documentElement.classList.remove('wm-lock');
  document.body.classList.remove('wm-lock');
  wmKey = '';
  setTimeout(function () {
    if (elWM && !elWM.classList.contains('open')) {
      elWM.hidden = true;
      if (elWMBody) elWMBody.innerHTML = '';
    }
  }, 280);
  if (wmLastFocus && wmLastFocus.focus) {
    try { wmLastFocus.focus({ preventScroll: true }); } catch (e1) { /* 무시 */ }
  }
  wmLastFocus = null;
}

function closeWorshipModal() {
  if (!elWM || elWM.hidden) return;
  if (wmStateIsWorship()) {
    wmSkipPop++;
    hideWorshipModal();
    try { history.back(); } catch (e) { wmSkipPop = Math.max(0, wmSkipPop - 1); }
  } else {
    hideWorshipModal();
  }
}

function setWmSource(srcKey) {
  var entry = WORSHIPS_BY_KEY[wmKey];
  if (!entry || !elWMBody) return;
  var src = worshipSources(entry.w);
  var cur = src[srcKey];
  if (!cur) return;
  var tabs = elWMBody.querySelectorAll('[data-wmsrc]');
  Array.prototype.forEach.call(tabs, function (t) {
    var on = t.getAttribute('data-wmsrc') === srcKey;
    t.classList.toggle('on', on);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  var frame = elWMBody.querySelector('.wm-frame');
  if (frame) { frame.hidden = true; frame.innerHTML = ''; }
  var thumb = elWMBody.querySelector('.wm-thumb');
  if (thumb) {
    thumb.hidden = false;
    thumb.setAttribute('data-wmplay', cur.id);
    var img = thumb.querySelector('img');
    if (img) {
      img.setAttribute('src', 'https://i.ytimg.com/vi/' + cur.id + '/hqdefault.jpg');
      img.setAttribute('data-yt', cur.id);
    }
  }
  var watch = elWMBody.querySelector('[data-wmwatch]');
  if (watch) watch.setAttribute('href', cur.url);
  var sh = elWMBody.querySelector('[data-share]');
  if (sh) sh.setAttribute('data-share', cur.url);
}

function playWmVideo(btn) {
  var vid = btn.getAttribute('data-wmplay');
  var frame = elWMBody ? elWMBody.querySelector('.wm-frame') : null;
  if (!vid || !frame) return;
  frame.innerHTML = '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?autoplay=1&playsinline=1&rel=0" title="찬양 영상 재생" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
  frame.hidden = false;
  btn.hidden = true;
}

function wmAuthRequired(err) {
  closeWorshipModal();
  saveToken('');
  showLogin((err && err.detail) || '다시 로그인해 주세요.');
}

function toggleWmLike() {
  if (!wmKey || wmLikeBusy) return;
  var key = wmKey;
  var react = reactionOf(key);
  wmLikeBusy = true;
  var btn = elWMBody ? elWMBody.querySelector('[data-wmlike]') : null;
  if (btn) btn.disabled = true;
  apiPost({ action: 'toggleWorshipLike', token: getSavedToken(), key: key }, function (res) {
    wmLikeBusy = false;
    var cur = elWMBody ? elWMBody.querySelector('[data-wmlike]') : null;
    if (cur) cur.disabled = false;
    if (!res || !res.ok) {
      var err = (res && res.error) || {};
      if (err.code === 'AUTH_REQUIRED') { wmAuthRequired(err); return; }
      toast(err.detail || '좋아요를 반영하지 못했어요', true);
      return;
    }
    react.likedByMe = !!res.liked;
    react.likeCount = Number(res.likeCount) || 0;
    wmUpdateCard(key);
    if (wmKey === key) wmSyncLike();
  }, function () {
    wmLikeBusy = false;
    var cur = elWMBody ? elWMBody.querySelector('[data-wmlike]') : null;
    if (cur) cur.disabled = false;
    toast('좋아요를 반영하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  });
}

function submitWmComment() {
  if (!wmKey || wmCommentBusy || !elWMBody) return;
  var ta = elWMBody.querySelector('#wm-input');
  if (!ta) return;
  var text = String(ta.value || '').replace(/^\s+|\s+$/g, '');
  if (!text) {
    toast('댓글 내용을 입력해 주세요', true);
    try { ta.focus(); } catch (e0) { /* 무시 */ }
    return;
  }
  if (text.length > 500) text = text.slice(0, 500);
  var key = wmKey;
  wmCommentBusy = true;
  var send = elWMBody.querySelector('#wm-send');
  if (send) send.disabled = true;
  apiPost({ action: 'addWorshipComment', token: getSavedToken(), key: key, text: text }, function (res) {
    wmCommentBusy = false;
    var sb = elWMBody ? elWMBody.querySelector('#wm-send') : null;
    if (sb) sb.disabled = false;
    if (!res || !res.ok) {
      var err = (res && res.error) || {};
      if (err.code === 'AUTH_REQUIRED') { wmAuthRequired(err); return; }
      toast(err.detail || '댓글을 등록하지 못했어요', true);
      return;
    }
    var react = reactionOf(key);
    if (res.comment) react.comments.push(res.comment);
    wmUpdateCard(key);
    if (wmKey === key) {
      wmRenderComments();
      var ta2 = elWMBody.querySelector('#wm-input');
      if (ta2) ta2.value = '';
      wmUpdateCount();
      var list = elWMBody.querySelector('[data-wmclist]');
      var last = list && list.lastElementChild;
      if (last && last.scrollIntoView) { try { last.scrollIntoView({ block: 'nearest' }); } catch (e1) { /* 무시 */ } }
    }
    toast('댓글을 등록했어요');
  }, function () {
    wmCommentBusy = false;
    var sb = elWMBody ? elWMBody.querySelector('#wm-send') : null;
    if (sb) sb.disabled = false;
    toast('댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  });
}

function deleteWmComment(id) {
  if (!id || wmDelBusy) return;
  var ok = true;
  try { ok = window.confirm('이 댓글을 삭제할까요?'); } catch (e0) { ok = true; }
  if (!ok) return;
  var key = wmKey;
  wmDelBusy = true;
  apiPost({ action: 'deleteWorshipComment', token: getSavedToken(), id: id }, function (res) {
    wmDelBusy = false;
    if (!res || !res.ok) {
      var err = (res && res.error) || {};
      if (err.code === 'AUTH_REQUIRED') { wmAuthRequired(err); return; }
      toast(err.detail || '댓글을 삭제하지 못했어요', true);
      return;
    }
    var react = reactionOf(key);
    react.comments = (react.comments || []).filter(function (c) { return c.id !== id; });
    wmUpdateCard(key);
    if (wmKey === key) wmRenderComments();
    toast('댓글을 삭제했어요');
  }, function () {
    wmDelBusy = false;
    toast('댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  });
}

/* ── 찬양 상세 모달 아래로 끌어 내리기 (pull-to-dismiss) ── */
var wmSheet = elWM ? elWM.querySelector('.wm-sheet') : null;
var wmBackEl = elWM ? elWM.querySelector('.wm-back') : null;
var wmDrag = null;
var wmDragResetTimer = null;
var wmDragIgnoreClick = 0;
var WM_DRAG_START = 6;      // 이만큼 움직여야 드래그로 인정 (px)
var WM_DISMISS_PX = 80;     // 이 이상 내리면 닫기
var WM_FLICK_PX = 45;       // 짧은 시간에 이 이상 내리면 빠른 플릭으로 닫기
var WM_FLICK_MS = 260;      // 플릭으로 보는 최대 시간 (ms)
var WM_FLICK_V = 0.55;      // 플릭 속도 기준 (px/ms)

// 유튜브 재생 영역(iframe)·댓글 입력칸 위에서 시작한 터치는 스와이프 닫기 대상에서 뺍니다.
function wmDragBlockedTarget(target) {
  if (!target || !target.closest) return false;
  return !!target.closest('.wm-frame, iframe, textarea, input, .wm-c-input');
}

function wmDragStart(e) {
  if (!wmSheet || !elWM || elWM.hidden || !elWM.classList.contains('open')) return;
  if (!e.touches || e.touches.length !== 1) { wmDrag = null; return; }
  var t = e.touches[0];
  var target = e.target;
  if (wmDragBlockedTarget(target)) { wmDrag = null; return; }
  var scrollTop = elWMScroll ? elWMScroll.scrollTop : 0;
  // 상단 핸들·헤더에서 시작한 터치는 스크롤 위치와 상관없이 끌어 내리기 허용
  var fromHeader = !!(target && target.closest && target.closest('.wm-grab, .wm-head'));
  if (scrollTop > 0 && !fromHeader) return;
  wmDrag = {
    id: t.identifier === undefined ? null : t.identifier,
    startX: t.clientX, startY: t.clientY,
    lastY: t.clientY, startT: Date.now(),
    fromHeader: fromHeader,
    active: false
  };
}

function wmDragMove(e) {
  if (!wmDrag) return;
  var t = e.touches && e.touches[0];
  if (!t) return;
  if (wmDrag.id !== null && t.identifier !== undefined && t.identifier !== wmDrag.id) return;
  var dx = t.clientX - wmDrag.startX;
  var dy = t.clientY - wmDrag.startY;
  if (!wmDrag.active) {
    // 가로 제스처는 무시 (안쪽 가로 스크롤·스와이프에 맡김)
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > WM_DRAG_START) { wmDrag = null; return; }
    // 위로 미는 동작은 일반 내부 스크롤에 맡김
    if (dy < -WM_DRAG_START) { wmDrag = null; return; }
    if (dy < WM_DRAG_START) return;
    if (!wmDrag.fromHeader && elWMScroll && elWMScroll.scrollTop > 0) { wmDrag = null; return; }
    wmDrag.active = true;
    wmDragIgnoreClick = Date.now() + 500;
    if (wmSheet) wmSheet.style.transition = 'none';
  }
  if (e.cancelable) e.preventDefault();
  var d = Math.max(0, dy);
  wmDrag.lastY = t.clientY;
  if (wmSheet) wmSheet.style.transform = 'translateY(' + d + 'px)';
  if (wmBackEl) wmBackEl.style.opacity = String(Math.max(0, 1 - d / 480));
}

function wmDragFinish(e, cancelled) {
  if (!wmDrag) return;
  var d = wmDrag;
  wmDrag = null;
  if (!d.active) return;
  var t = (e && e.changedTouches && e.changedTouches[0]) || null;
  var endY = t ? t.clientY : d.lastY;
  var dy = Math.max(0, endY - d.startY);
  var dt = Math.max(1, Date.now() - d.startT);
  var v = dy / dt;
  var shouldClose = !cancelled && (
    dy >= WM_DISMISS_PX ||
    (dy >= WM_FLICK_PX && (dt <= WM_FLICK_MS || v >= WM_FLICK_V))
  );
  if (wmSheet) {
    wmSheet.style.transition = '';
    if (shouldClose) {
      wmSheet.style.transform = '';
      if (wmBackEl) wmBackEl.style.opacity = '';
    } else {
      wmSheet.style.transform = 'translateY(0)';
      if (wmBackEl) wmBackEl.style.opacity = '1';
    }
  }
  if (shouldClose) {
    closeWorshipModal();
    return;
  }
  if (wmDragResetTimer) clearTimeout(wmDragResetTimer);
  wmDragResetTimer = setTimeout(function () {
    wmDragResetTimer = null;
    if (!wmDrag && wmSheet && elWM && elWM.classList.contains('open')) {
      wmSheet.style.transition = '';
      wmSheet.style.transform = '';
      if (wmBackEl) wmBackEl.style.opacity = '';
    }
  }, 320);
}

if (wmSheet) {
  wmSheet.addEventListener('touchstart', wmDragStart, { passive: true });
  wmSheet.addEventListener('touchmove', wmDragMove, { passive: false });
  wmSheet.addEventListener('touchend', function (e) { wmDragFinish(e, false); }, { passive: true });
  wmSheet.addEventListener('touchcancel', function (e) { wmDragFinish(e, true); }, { passive: true });
}
