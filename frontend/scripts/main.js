/* 화면 그리기·이벤트 연결·앱 시작·PWA 안내 (반드시 마지막에 로드) */
'use strict';

window.addEventListener('popstate', function () {
  // 닫기 버튼이 부른 history.back()은 이미 UI를 닫았으므로 그냥 넘깁니다.
  if (mmSkipPop > 0) { mmSkipPop--; return; }
  if (wmSkipPop > 0) { wmSkipPop--; return; }
  if (admSkipPop > 0) { admSkipPop--; return; }
  if (editSkipPop > 0) { editSkipPop--; return; }
  if (statsSkipPop > 0) { statsSkipPop--; return; }
  if (statsDrillSkipPop > 0) { statsDrillSkipPop--; return; }
  // 관리자: 편집 폼이 열려 있으면 폼만 닫고 관리자 목록은 그대로 둡니다. (삭제 확인창이면 확인창만 닫기)
  if (adminState.open && adminState.mode === 'form') {
    if (adminState.confirmDelete) {
      adminState.confirmDelete = false; renderAdmin(true);
      // 확인창만 닫았으니 폼 히스토리 칸을 다시 채워 둡니다. (다음 뒤로가기에서 폼이 닫히도록)
      try { history.pushState({ nasaretAdminForm: true }, ''); } catch (e3) { /* 무시 */ }
      return;
    }
    adminState.mode = 'list'; adminState.form = null; adminState.photoData = ''; adminState.error = ''; adminState.confirmDelete = false;
    renderAdmin();
    return;
  }
  // 관리자 비밀번호 모달이 열려 있으면 모달만 닫습니다.
  if (elAdmPass && !elAdmPass.hidden) { closeAdminPassModal(true); return; }
  // 관리자 화면(목록)이 열려 있으면 관리자 화면만 닫고 일반 앱은 그대로 둡니다.
  if (adminState.open) { hideAdminModal(true); return; }
  // 뒤로가기 1번: 사진 라이트박스가 열려 있으면 라이트박스만 닫고 단원 상세 모달은 그대로 둡니다.
  if (pvOpen()) { hidePhotoView(); return; }
  // 찬양 상세 모달이 열려 있으면 모달만 닫습니다.
  if (wmOpen()) { wmHistoryPushed = false; hideWorshipModal(); return; }
  // 통계 명단 위에 단원 상세 모달이 열려 있으면 상세 모달만 닫고 명단은 그대로 둡니다.
  if (elMM && !elMM.hidden) { mmHistoryPushed = false; hideMemberModal(); return; }
  // 통계 화면 위에 명단 드릴다운이 열려 있으면 드릴다운만 닫습니다.
  if (statsDrillIsOpen()) { hideStatsDrill(); return; }
  // 성가대 통계 화면이 열려 있으면 통계 화면만 닫고 원래 보던 탭은 그대로 둡니다.
  if (statsState.open) { hideStatsModal(); return; }
  // 내 정보 수정 화면이 열려 있으면 닫고 원래 보던 탭으로 돌아갑니다.
  if (state.tab === 'edit') { closeEditView(true); return; }
});

/* ── 화면 그리기 ─────────────────────────────── */
function bodyHTML() {
  var key = state.tab;
  // 찬양·공지 탭에서는 검색어가 찬양 제목·날짜·구분·공지 내용을 거릅니다.
  if (key === 'worship') return renderWorship();
  if (state.q) return renderSearch();
  if (key === 'history') return renderHistory();
  if (key === 'rules') return renderRules();
  if (key === 'edit') return renderEdit();
  return renderPart(key);
}

function currentTabLabel() {
  if (state.tab === 'edit') return '내 정보 수정';
  var label = '2026 대원·단원 수첩';
  tabs.forEach(function (t) { if (t.key === state.tab) label = t.label; });
  return label;
}

/* ── 방문 통계 (GA4) ─────────────────────────
   탭 이름만 보냅니다. 단원 이름·전화번호·검색어·주소·수정 입력값 등
   개인정보는 절대 이벤트로 보내지 않습니다. */
function trackTabView(tabKey, tabLabel) {
  var k = String(tabKey || ''), l = String(tabLabel || '');
  gaTrack('tab_view', { tab_key: k, tab_label: l });
  // GA4 「페이지 및 화면」 보고서에서 탭별로 보이도록 가상 페이지뷰도 보냅니다. (주소창은 바뀌지 않음)
  gaTrack('page_view', { page_title: l, page_location: APP_CONFIG.siteUrl + '?tab=' + encodeURIComponent(k) });
}

function syncSearchInput() {
  if (!elQ) return;
  var w = state.tab === 'worship';
  elQ.placeholder = w ? '찬양 제목 · 날짜 · 공지 검색' : '이름 · 직분 · 전화번호 검색';
  elQ.setAttribute('aria-label', w ? '찬양·공지 검색' : '단원 검색');
}

function render() {
  renderTabs();
  elCount.textContent = '총 ' + DATA.total + '명';
  if (elHMenuAdmin) elHMenuAdmin.hidden = !(DATA && DATA.isAdmin === true);

  var key = state.tab;
  elTabLabel.textContent = state.q ? (key === 'worship' ? '찬양 검색 중' : '검색 중') : currentTabLabel();

  elHdr.classList.toggle('searching', !!state.q);
  syncSearchInput();

  elBody.innerHTML = bodyHTML();
  scrollActiveSecChip();

  var warn = (DATA.warnings && DATA.warnings.length)
    ? '<div class="warn">일부 자료를 불러오지 못했습니다: ' + esc(DATA.warnings.join(' / ')) + '</div>'
    : '';
  elFoot.hidden = false;
  var info = DATA.generatedAt ? '시트에서 불러온 시각 ' + esc(DATA.generatedAt) : '';
  elFoot.innerHTML = warn + '구글 스프레드시트와 연결되어 있습니다. 시트를 수정하면 새로고침할 때 반영됩니다.<br>' + info;
}

function switchTab(key) {
  // 내 정보 수정 화면에서 다른 탭을 누르면 수정 화면의 히스토리 칸을 정리합니다.
  if (state.tab === 'edit' && key !== 'edit') {
    editPrev = null;
    if (editHistoryPushed || editStateIsEdit()) {
      editHistoryPushed = false;
      editSkipPop++;
      try { history.back(); } catch (e) { editSkipPop = Math.max(0, editSkipPop - 1); }
    }
  }
  state.tab = key;
  state.q = '';
  state.secFilter = '';
  state.secExpanded = false;
  resetEditState();
  state.wLimit = WORSHIP_PAGE;
  if (key === 'worship') state.wFilter = 'all';
  elQ.value = '';
  elQC.hidden = true;
  render();
  trackTabView(key, currentTabLabel());
  showHdr();
  scrollTabIntoView(key);
  window.scrollTo(0, 0);
}

/* ── 오류/로딩 ───────────────────────────────── */
var ERRORS = {
  NO_PERMISSION: {
    em: '🔒', title: '이 명단을 볼 권한이 없습니다',
    msg: '성가대 주소록 시트에 열람 권한이 있는 구글 계정으로 로그인해 주세요. 권한이 없는 계정으로는 개인정보 보호를 위해 명단이 열리지 않습니다.',
    retry: '다시 시도'
  },
  NO_SHEET: {
    em: '🗂', title: '시트를 찾을 수 없습니다',
    msg: '전체_주소록·나사렛_연혁·나사렛_규범 탭 이름이 바뀌지 않았는지 확인해 주세요.', retry: '다시 시도'
  },
  NETWORK: {
    em: '📡', title: '서버와 연결하지 못했습니다',
    msg: '인터넷 연결을 확인한 뒤 다시 시도해 주세요.', retry: '다시 시도'
  },
  ENV: {
    em: '⚙️', title: '웹앱 주소로 열어 주세요',
    msg: '이 화면은 구글 앱스 스크립트 웹앱으로 배포했을 때 동작합니다.', retry: ''
  },
  ERROR: {
    em: '⚠️', title: '수첩을 불러오지 못했습니다',
    msg: '잠시 후 다시 시도해 주세요. 계속되면 스크립트 배포 상태를 확인해 주세요.', retry: '다시 시도'
  }
};

function showError(info) {
  var key = (info && info.code) || 'ERROR';
  gaTrack('app_error', { error_code: String(key).toLowerCase() });
  var cfg = ERRORS[key] || ERRORS.ERROR;
  setView('error');
  elCount.textContent = '—';
  elBody.innerHTML = '';
  elFoot.innerHTML = '';
  elFoot.hidden = true;
  elState.innerHTML =
    '<div class="err">' +
      '<div class="em">' + cfg.em + '</div>' +
      '<h3>' + esc(cfg.title) + '</h3>' +
      '<p>' + esc(cfg.msg) + '</p>' +
      (info && info.detail ? '<small>상세: ' + esc(info.detail) + '</small>' : '') +
      (cfg.retry ? '<button class="btn" type="button" id="retry">' + esc(cfg.retry) + '</button>' : '') +
    '</div>';
}

function hideLoading() {
  elState.innerHTML = '';
}

/* ── 이벤트 ─────────────────────────────────── */
elTabs.addEventListener('click', function (e) {
  var t = e.target.closest ? e.target.closest('[data-tab]') : null;
  if (!t) return;
  switchTab(t.getAttribute('data-tab'));
});

elBody.addEventListener('click', function (e) {
  var editBack = e.target.closest ? e.target.closest('[data-edit-back]') : null;
  if (editBack) { closeEditView(); return; }
  var birthOpt = e.target.closest ? e.target.closest('.birth-opt') : null;
  if (birthOpt) { applyBirthKindClick(birthOpt); return; }
  var editRelogin = e.target.closest ? e.target.closest('[data-edit-relogin]') : null;
  if (editRelogin) { logout(); return; }
  var editSave = e.target.closest ? e.target.closest('#edit-save') : null;
  if (editSave) { submitEdit(); return; }
  var secMore = e.target.closest ? e.target.closest('[data-secmore]') : null;
  if (secMore) { toggleSecExpanded(secMore); return; }
  var secChip = e.target.closest ? e.target.closest('[data-secchip]') : null;
  if (secChip) {
    var pick = secChip.getAttribute('data-secchip') || '';
    if (pick && pick === state.secFilter) pick = '';   // 이미 선택된 칩을 다시 누르면 해제 → 전체 보기
    state.secFilter = pick;
    elBody.innerHTML = bodyHTML();
    var secBtns = elBody.querySelectorAll('[data-secchip]');
    for (var sb = 0; sb < secBtns.length; sb++) {
      if (secBtns[sb].getAttribute('data-secchip') === state.secFilter) {
        try { secBtns[sb].focus({ preventScroll: true }); } catch (e0) { /* 무시 */ }
        break;
      }
    }
    scrollActiveSecChip();
    showHdr();
    window.scrollTo(0, 0);
    return;
  }
  var vtab = e.target.closest ? e.target.closest('[data-vsrc]') : null;
  if (vtab) {
    setWorshipSource(vtab.closest ? vtab.closest('.wcard') : null, vtab.getAttribute('data-vsrc'));
    return;
  }
  var emb = e.target.closest ? e.target.closest('[data-embed]') : null;
  if (emb) {
    toggleWorshipEmbed(emb);
    return;
  }
  var sh = e.target.closest ? e.target.closest('[data-share]') : null;
  if (sh) {
    shareWorship(sh.getAttribute('data-share'), sh.getAttribute('data-share-title'), sh.getAttribute('data-share-date'));
    return;
  }
  var fav = e.target.closest ? e.target.closest('[data-fav]') : null;
  if (fav) {
    toggleWorshipFav(fav);
    return;
  }
  var wc = e.target.closest ? e.target.closest('.wcard[data-wkey]') : null;
  if (wc) {
    var hit = e.target.closest ? e.target.closest('a, button, input, textarea, select, label') : null;
    if (hit) {
      // 썸네일은 유튜브로 나가지 않고 찬양 상세 모달을 엽니다. (모달 안에 유튜브 링크가 있음)
      if (hit.classList && hit.classList.contains('wthumb')) {
        e.preventDefault();
        openWorshipModal(wc.getAttribute('data-wkey'), wc.getAttribute('data-src'));
      }
      return;   // 다른 버튼·링크는 기존 동작 그대로
    }
    openWorshipModal(wc.getAttribute('data-wkey'), wc.getAttribute('data-src'));
    return;
  }
  var more = e.target.closest ? e.target.closest('[data-more]') : null;
  if (more) {
    state.wLimit += WORSHIP_PAGE;
    elBody.innerHTML = renderWorship();
    return;
  }
  var chip = e.target.closest ? e.target.closest('[data-wchip]') : null;
  if (chip) {
    state.wFilter = chip.getAttribute('data-wchip');
    state.wLimit = WORSHIP_PAGE;
    elBody.innerHTML = renderWorship();
    var nb = elBody.querySelector('[data-wchip="' + state.wFilter + '"]');
    if (nb && nb.focus) { try { nb.focus({ preventScroll: true }); } catch (e0) { /* 무시 */ } }
    showHdr();
    window.scrollTo(0, 0);
    return;
  }
  var card = e.target.closest ? e.target.closest('.card[data-mid]') : null;
  if (card && !(e.target.closest && e.target.closest('a'))) {
    openMemberModal(card.getAttribute('data-mid'));
    return;
  }
  var b = e.target.closest ? e.target.closest('[data-jump]') : null;
  if (!b) return;
  var node = document.getElementById(b.getAttribute('data-jump'));
  if (!node) return;
  var hh = elHdr ? elHdr.offsetHeight : 150;
  var cur = curY();
  var top = node.getBoundingClientRect().top + cur;
  // 아래로 내려가는 점프: 스크롤과 함께 헤더가 위로 사라지므로 헤더 높이를 비워 두지 않고
  // 장 제목이 화면 맨 위에 오도록 붙입니다. 위로 올라가는 점프: 헤더가 다시 내려오므로
  // 헤더에 가리지 않게 그 높이만큼 띄웁니다.
  var hideAfter = (top - 12) > (cur + 8) && (top - 12) > HDR_HIDE_ZONE;
  var y = hideAfter ? (top - 12) : (top - hh - 10);
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
});

elBody.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'edit-photo-input') {
    var file = e.target.files && e.target.files[0];
    if (file) handleEditPhoto(file);
    try { e.target.value = ''; } catch (e1) { /* 무시 */ }
  }
});

// 생년월일·전화번호 입력칸: 숫자만 쳐도 하이픈이 저절로 붙게 합니다.
elBody.addEventListener('input', function (e) {
  if (e.target) autoHyphenField(e.target);
});

elBody.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  var card = e.target.closest ? e.target.closest('.card[data-mid]') : null;
  if (!card || e.target !== card) return;   // 안쪽 링크·버튼은 기본 동작 유지
  e.preventDefault();
  openMemberModal(card.getAttribute('data-mid'));
});

if (elMM) {
  elMM.addEventListener('click', function (e) {
    var ph = e.target.closest ? e.target.closest('[data-mm-photo]') : null;
    if (ph) {
      // 끌어 내리기 제스처 끝에 생긴 클릭은 무시
      if (Date.now() >= mmDragIgnoreClick) openPhotoView();
      return;
    }
    if (e.target.closest('[data-mm-close]')) { closeMemberModal(); return; }
    var go = e.target.closest ? e.target.closest('[data-mm-go]') : null;
    if (go) { openMemberModal(go.getAttribute('data-mm-go'), true); return; }
    var cpm = e.target.closest ? e.target.closest('[data-mm-copy]') : null;
    if (cpm) {
      var mm = MEMBERS_BY_ID[mmOpenId];
      var num = mm ? mm.phone : cpm.getAttribute('data-mm-copy');
      if (num) copyToClipboard(num, '전화번호를 복사했어요', '복사하지 못했어요. 번호를 길게 눌러 복사해 주세요.');
      return;
    }
  });
  elMM.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var ph = e.target.closest ? e.target.closest('[data-mm-photo]') : null;
    if (ph) { e.preventDefault(); openPhotoView(); }
  });
  elMM.addEventListener('error', function (e) {
    var img = e.target;
    if (img && img.tagName === 'IMG') {
      img.style.display = 'none';
      var pw = img.parentNode;
      if (pw && pw.classList && pw.classList.contains('mm-photo')) {
        pw.classList.remove('zoomable');
        pw.removeAttribute('data-mm-photo');
        pw.removeAttribute('role');
        pw.removeAttribute('tabindex');
        pw.removeAttribute('aria-label');
      }
    }
  }, true);
  elMM.addEventListener('load', function (e) {
    var img = e.target;
    if (img && img.tagName === 'IMG') {
      var pw = img.parentNode;
      if (pw && pw.classList && pw.classList.contains('mm-photo') && pw.hasAttribute('data-mm-photo') && img.naturalWidth > 0) {
        pw.classList.add('zoomable');
      }
    }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (pvOpen()) { e.stopImmediatePropagation(); closePhotoView(); return; }
    if (elMM && !elMM.hidden) { e.stopImmediatePropagation(); closeMemberModal(); return; }
    if (statsDrillIsOpen()) { e.stopImmediatePropagation(); closeStatsDrill(); }
  });
}
if (elPV) {
  elPV.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-pv-close]')) closePhotoView();
  });
}
if (elWM) {
  elWM.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-wm-close]')) { closeWorshipModal(); return; }
    var srcBtn = e.target.closest ? e.target.closest('[data-wmsrc]') : null;
    if (srcBtn) { setWmSource(srcBtn.getAttribute('data-wmsrc')); return; }
    var play = e.target.closest ? e.target.closest('[data-wmplay]') : null;
    if (play) { if (Date.now() >= wmDragIgnoreClick) playWmVideo(play); return; }
    var sh = e.target.closest ? e.target.closest('[data-share]') : null;
    if (sh) { shareWorship(sh.getAttribute('data-share'), sh.getAttribute('data-share-title'), sh.getAttribute('data-share-date')); return; }
    var fav = e.target.closest ? e.target.closest('[data-fav]') : null;
    if (fav) { toggleWorshipFav(fav); return; }
    var like = e.target.closest ? e.target.closest('[data-wmlike]') : null;
    if (like) { toggleWmLike(); return; }
    var del = e.target.closest ? e.target.closest('[data-wmdel]') : null;
    if (del) { deleteWmComment(del.getAttribute('data-wmdel')); return; }
    var send = e.target.closest ? e.target.closest('#wm-send') : null;
    if (send) { submitWmComment(); return; }
  });
  elWM.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'wm-input') {
      if (e.target.value.length > 500) e.target.value = e.target.value.slice(0, 500);
      wmUpdateCount();
    }
  });
  elWM.addEventListener('error', function (e) {
    var img = e.target;
    if (img && img.tagName === 'IMG' && img.getAttribute('data-yt')) {
      var tried = img.getAttribute('data-yt-try') || '';
      if (!tried) { img.setAttribute('data-yt-try', '1'); img.setAttribute('src', 'https://img.youtube.com/vi/' + img.getAttribute('data-yt') + '/hqdefault.jpg'); return; }
      if (tried === '1') { img.setAttribute('data-yt-try', '2'); img.setAttribute('src', 'https://i.ytimg.com/vi/' + img.getAttribute('data-yt') + '/mqdefault.jpg'); return; }
      img.style.display = 'none';
    }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && wmOpen()) closeWorshipModal();
  });
}

elQ.addEventListener('input', function () {
  lastTypingAt = Date.now();
  var v = elQ.value.trim();
  elQC.hidden = !elQ.value;
  if (qTimer) clearTimeout(qTimer);
  qTimer = setTimeout(function () {
    state.q = v;
    if (DATA) {
      state.wLimit = WORSHIP_PAGE;
      renderTabs();
      elTabLabel.textContent = v ? (state.tab === 'worship' ? '찬양 검색 중' : '검색 중') : currentTabLabel();
      elHdr.classList.toggle('searching', !!v);
      elBody.innerHTML = bodyHTML();
    }
  }, 130);
  // 검색 통계: 입력이 1.2초 멈추면 한 번만 보냅니다. 검색어는 보내지 않고 길이·결과 수만 보냅니다.
  if (gaSearchTimer) clearTimeout(gaSearchTimer);
  gaSearchTimer = setTimeout(function () {
    if (!DATA || !v) return;
    gaTrack('search', { tab_key: state.tab, query_len: v.length, result_count: elBody.querySelectorAll('.card[data-mid]').length });
  }, 1200);
});
var gaSearchTimer = null;

elQ.addEventListener('search', function () {
  if (!elQ.value) { state.q = ''; elQC.hidden = true; if (DATA) render(); }
});

elQC.addEventListener('click', function () {
  elQ.value = '';
  elQC.hidden = true;
  state.q = '';
  if (DATA) render();
  elQ.focus();
});

elState.addEventListener('click', function (e) {
  if (e.target && e.target.id === 'retry') load();
});


if (elLogout) elLogout.addEventListener('click', logout);

if (elLgForm) {
  elLgForm.addEventListener('submit', submitLogin);
}
if (elLgLast4) {
  elLgLast4.addEventListener('input', function () {
    var v = digits(elLgLast4.value).slice(0, 4);
    if (v !== elLgLast4.value) elLgLast4.value = v;
  });
}
if (elLgBirth) {
  elLgBirth.addEventListener('input', function () {
    var v = digits(elLgBirth.value).slice(0, 6);
    if (v !== elLgBirth.value) elLgBirth.value = v;
  });
}
if (elLgBack) {
  elLgBack.addEventListener('click', function () {
    if (loggingIn) return;
    if (elLgCode) elLgCode.value = '';
    step1Auth.token = '';
    setLoginStep(1, false);
    try { elLgBirth.focus(); } catch (e) { /* 무시 */ }
  });
}

/* ── 상단 바: 스크롤 방향에 따른 자동 숨김 (headroom) ── */
var HDR_HIDE_ZONE = 60;  // 이 위치 위에서는 항상 헤더를 보여 줍니다
var HDR_TICK = 10;       // 방향 전환을 반영하기 전 최소 이동량(px)
var hdrAnchorY = 0;      // 마지막으로 방향을 판단한 스크롤 위치
var lastTypingAt = 0;    // 마지막으로 검색어를 입력한 시각

function curY() {
  var v = window.pageYOffset || 0;
  return v < 0 ? 0 : v;
}

function showHdr() {
  if (elHdr) elHdr.classList.remove('hdr-hidden');
  hdrAnchorY = curY();
}

function isTyping() {
  if (!elQ) return false;
  if (document.activeElement === elQ) return true;
  return (Date.now() - lastTypingAt) < 1200;
}

// 스크롤 상태에 따라 상단 바 그림자·배경 조정 + 아래로 스크롤 시 숨김
function onScroll() {
  if (elHdr && elHdr.hidden) { elTop.classList.remove('on'); return; }
  var raw = window.pageYOffset || 0;
  if (elHdr) elHdr.classList.toggle('scrolled', raw > 6);
  if (raw > 620) elTop.classList.add('on');
  else elTop.classList.remove('on');

  // iOS/Android 오버스크롤 바운스(음수)는 무시합니다.
  if (raw < 0) return;

  // 아래쪽 오버스크롤도 실제 스크롤 범위 안으로 맞춰 계산합니다.
  var doc = document.documentElement;
  var maxY = Math.max(0, (doc.scrollHeight || document.body.scrollHeight) - window.innerHeight);
  var y = Math.min(raw, maxY);

  // 최상단 근처에서는 항상 헤더를 보여 줍니다.
  if (y <= HDR_HIDE_ZONE) {
    if (elHdr) elHdr.classList.remove('hdr-hidden');
    hdrAnchorY = y;
    return;
  }

  // 검색창에 포커스가 잡혀 있거나 방금 입력 중이면 헤더를 숨기지 않습니다.
  if (isTyping()) {
    if (elHdr) elHdr.classList.remove('hdr-hidden');
    hdrAnchorY = y;
    return;
  }

  var d = y - hdrAnchorY;
  if (Math.abs(d) < HDR_TICK) return;  // 작은 흔들림은 무시합니다.
  hdrAnchorY = y;
  if (!elHdr) return;
  if (d > 0) elHdr.classList.add('hdr-hidden');
  else elHdr.classList.remove('hdr-hidden');
}

if (elQ) {
  elQ.addEventListener('focus', showHdr);
  elQ.addEventListener('blur', function () { hdrAnchorY = curY(); });
}

// 사진 로드 실패 → 원본 주소로 한 번 더 → 그래도 실패하면 이름 첫 글자 아바타
elBody.addEventListener('error', function (e) {
  var img = e.target;
  if (!img || img.tagName !== 'IMG') return;
  // 유튜브 썸네일은 다른 주소로 한 번씩 더 시도하고, 그래도 실패하면 밑의 기본 아이콘을 보여 줍니다.
  var yt = img.getAttribute('data-yt');
  if (yt) {
    var tried = img.getAttribute('data-yt-try') || '';
    if (!tried) {
      img.setAttribute('data-yt-try', '1');
      img.setAttribute('src', 'https://img.youtube.com/vi/' + yt + '/hqdefault.jpg');
      return;
    }
    if (tried === '1') {
      img.setAttribute('data-yt-try', '2');
      img.setAttribute('src', 'https://i.ytimg.com/vi/' + yt + '/mqdefault.jpg');
      return;
    }
    img.style.display = 'none';
    return;
  }
  var full = img.getAttribute('data-full');
  if (full && img.getAttribute('src') !== full) { img.setAttribute('src', full); return; }
  if (img.parentNode) img.parentNode.removeChild(img);
}, true);

window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

elTop.addEventListener('click', function () {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ── 햄버거(≡) 메뉴 ─────────────────────────── */
function toggleHMenu() {
  if (!elHMenu) return;
  var open = elHMenu.hidden;
  elHMenu.hidden = !open;
  if (open) gaTrack('menu_open', { tab_key: state.tab });
  if (elHMenuBtn) elHMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function closeHMenu() {
  if (!elHMenu) return;
  elHMenu.hidden = true;
  if (elHMenuBtn) elHMenuBtn.setAttribute('aria-expanded', 'false');
}

bindAdminEvents();

// 새로고침으로 히스토리에 남은 관리자·내 정보 수정 상태는 화면을 다시 열지 않으므로 지웁니다.
if (admStateIsAdmin() || admStateIsForm() || editStateIsEdit() || statsStateIsStats()) { try { history.replaceState(null, ''); } catch (e) { /* 무시 */ } }

applyBrandConfig();
load();

(function () {
'use strict';

// 서비스워커 등록 (정적 셸만 캐시, API 응답은 캐시하지 않음)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    try { navigator.serviceWorker.register('./sw.js').catch(function () { /* 무시 */ }); } catch (e) { /* 무시 */ }
  });
}

var DISMISS_KEY = 'nasaret_install_dismiss';
var deferredPrompt = null;
var elPwa = document.getElementById('pwa');
var elPwaBody = document.getElementById('pwa-body');
var elLater = document.getElementById('pwa-later');
var elNever = document.getElementById('pwa-never');
if (!elPwa || !elPwaBody) return;

function isStandalone() {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (window.navigator.standalone === true) return true;
    if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
  } catch (e) { /* 무시 */ }
  return false;
}

function isDismissed() {
  try {
    var raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    var until = Number(raw);
    if (!isFinite(until)) { localStorage.removeItem(DISMISS_KEY); return false; }
    if (until > Date.now()) return true;
    localStorage.removeItem(DISMISS_KEY);
  } catch (e) { /* 무시 */ }
  return false;
}

function setDismiss(ms) {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now() + ms)); } catch (e) { /* 무시 */ }
}

function msUntilTomorrow() {
  var now = new Date();
  var end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(3600 * 1000, end.getTime() - now.getTime());
}

function uaInfo() {
  var ua = navigator.userAgent || '';
  if (/KAKAOTALK/i.test(ua)) return { kind: 'inapp', name: '카카오톡' };
  if (/Instagram/i.test(ua)) return { kind: 'inapp', name: '인스타그램' };
  if (/Line\//i.test(ua)) return { kind: 'inapp', name: '라인' };
  if (/FBAN|FBAV/i.test(ua)) return { kind: 'inapp', name: '페이스북' };
  if (/NAVER/i.test(ua)) return { kind: 'inapp', name: '네이버 앱' };
  var iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1);
  if (iOS) return { kind: 'ios', name: 'iOS' };
  if (/Android/i.test(ua)) return { kind: 'android', name: 'Android' };
  return { kind: 'desktop', name: 'PC' };
}

function renderBody(info) {
  if (info.kind === 'inapp') {
    elPwaBody.innerHTML = '<div class="pwa-msg"><b>' + info.name + '(인앱)에서는 앱 설치가 안 돼요.</b><br>오른쪽 메뉴(<span class="pwa-k">⋮</span>) → <b>다른 브라우저(크롬/사파리)로 열기</b>를 눌러 주세요!</div>';
    return;
  }
  if (info.kind === 'ios') {
    // iPhone/iPad Safari 는 자동 설치 버튼이 없어 공유 → 홈 화면에 추가 2단계로 안내합니다.
    elPwaBody.innerHTML = '<ol class="pwa-steps">' +
        '<li><span class="pwa-num">1</span><span>하단 <b>공유</b> <svg class="pwa-ic" aria-hidden="true"><use href="#i-share"/></svg> 버튼을 누르기</span></li>' +
        '<li><span class="pwa-num">2</span><span><b>‘홈 화면에 추가’</b> 선택</span></li>' +
      '</ol>';
    return;
  }
  if (info.kind === 'android' && deferredPrompt) {
    elPwaBody.innerHTML = '<button type="button" class="pwa-install" id="pwa-install"><svg class="ic" aria-hidden="true"><use href="#i-download"/></svg>홈 화면에 앱 설치하기</button>' +
      '<p class="pwa-hint">한 번 설치하면 홈 화면 아이콘으로 앱처럼 열려요.</p>';
    var bi = document.getElementById('pwa-install');
    if (bi) bi.addEventListener('click', function () {
      var p = deferredPrompt;
      if (!p) return;
      deferredPrompt = null;
      gaTrack('install_click', { ua_kind: 'android' });
      try {
        p.prompt();
        if (p.userChoice && p.userChoice.then) p.userChoice.then(function (c) { gaTrack('install_result', { outcome: (c && c.outcome) || 'unknown' }); hide(); }, function () { hide(); });
      } catch (e) { /* 무시 */ }
    });
    return;
  }
  if (info.kind === 'android') {
    elPwaBody.innerHTML = '<ol class="pwa-steps">' +
        '<li><span class="pwa-num">1</span><span>브라우저 오른쪽 위 <b>메뉴(<span class="pwa-k">⋮</span>)</b> 누르기</span></li>' +
        '<li><span class="pwa-num">2</span><span><b>‘홈 화면에 추가’</b> 또는 <b>‘앱 설치’</b> 선택</span></li>' +
      '</ol><p class="pwa-hint">삼성인터넷은 <b>≡ 메뉴 → 페이지 추가 → 홈 화면에</b> 순서예요.</p>';
    return;
  }
  elPwaBody.innerHTML = '<div class="pwa-msg">브라우저 메뉴에서 <b>‘홈 화면에 추가’</b> 또는 <b>‘앱 설치’</b>를 선택하면 앱처럼 열려요.</div>';
}

function show() {
  var gi = uaInfo();
  gaTrack('install_prompt_shown', { ua_kind: gi.kind, method: (gi.kind === 'android' && deferredPrompt) ? 'one_tap' : 'guide' });
  renderBody(gi);
  elPwa.hidden = false;
  elPwa.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(function () { elPwa.classList.add('open'); });
}

function hide() {
  elPwa.classList.remove('open');
  elPwa.setAttribute('aria-hidden', 'true');
  setTimeout(function () {
    if (!elPwa.classList.contains('open')) elPwa.hidden = true;
  }, 300);
}

// 안드로이드 Chrome: 설치 프롬프트가 잡히면 원터치 설치 버튼을 보여 줍니다.
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  if (elPwa && !elPwa.hidden) renderBody(uaInfo());
});

window.addEventListener('appinstalled', function () {
  gaTrack('app_installed', {});
  setDismiss(3650 * 24 * 3600 * 1000);
  hide();
});

if (elLater) elLater.addEventListener('click', function () {
  setDismiss(msUntilTomorrow());   // 오늘 밤까지 다시 보지 않기
  gaTrack('pwa_dismiss', { method: 'today' });
  hide();
});
if (elNever) elNever.addEventListener('click', function () {
  setDismiss(7 * 24 * 3600 * 1000);   // 7일간 보지 않기
  gaTrack('pwa_dismiss', { method: 'week' });
  hide();
});
var back = elPwa.querySelector('[data-pwa-back]');
if (back) back.addEventListener('click', hide);
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && elPwa && !elPwa.hidden) hide();
});

function tryShow(attempt) {
  if (isStandalone() || isDismissed() || !elPwa.hidden) return;
  var loginShown = (function () { var l = document.getElementById('login'); return l && !l.hidden; })();
  var appShown = (function () { var h = document.getElementById('hdr'); return h && !h.hidden; })();
  if (!loginShown && !appShown) {
    // 아직 로딩 중이면 잠시 뒤 다시 시도(최대 ~6초). 오류 화면이면 띄우지 않습니다.
    if (attempt < 6) setTimeout(function () { tryShow(attempt + 1); }, 700);
    return;
  }
  var info = uaInfo();
  if (info.kind === 'desktop' && !deferredPrompt) return;   // PC 브라우저에서는 방해하지 않음
  show();
}

// 초기 진입 후 1.5초 뒤에 자연스럽게 안내합니다.
setTimeout(function () { tryShow(0); }, 1500);
})();
