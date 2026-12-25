/* 관리자 화면 (단원·찬양 관리) */
'use strict';

/* ── 관리자 히스토리(뒤로가기) ───────────────────
   비밀번호 모달·관리자 화면은 { nasaretAdmin: true } 한 칸,
   관리자 편집 폼은 { nasaretAdminForm: true } 한 칸을 차지합니다.
   뒤로가기 1번 → 폼만 닫힘(목록 유지), 다시 1번 → 관리자 닫힘(일반 앱 유지). */
var admSkipPop = 0;   // 화면 버튼·저장 등으로 직접 닫으며 부른 history.back()/go()의 popstate 무시

function admStateIsAdmin() {
  try { return !!(window.history && history.state && history.state.nasaretAdmin); } catch (e) { return false; }
}
function admStateIsForm() {
  try { return !!(window.history && history.state && history.state.nasaretAdminForm); } catch (e) { return false; }
}
function admPushAdminState() {
  if (admStateIsAdmin() || admStateIsForm()) return;
  try { history.pushState({ nasaretAdmin: true }, ''); } catch (e) { /* 무시 */ }
}
function admPushFormState() {
  if (admStateIsForm()) return;
  try { history.pushState({ nasaretAdminForm: true }, ''); } catch (e) { /* 무시 */ }
}
// history.state 를 보고 관리자 관련 히스토리 칸을 되돌립니다. (폼이면 기본 2칸, 목록·비번이면 1칸)
function admPopHistory(depth) {
  var d = depth || (admStateIsForm() ? 2 : (admStateIsAdmin() ? 1 : 0));
  if (!d) return;
  admSkipPop++;
  try { history.go(-d); } catch (e) { admSkipPop = Math.max(0, admSkipPop - 1); }
}
// 편집 폼 → 목록으로 돌아갈 때 폼 히스토리 한 칸만 정리합니다. (관리자 화면은 유지)
function admLeaveForm() {
  if (admStateIsForm()) admPopHistory(1);
}
// 관리자 화면 전체를 닫고 관리자 관련 히스토리를 모두 정리합니다.
function closeAdminView(doRefresh) {
  var wasOpen = adminState.open;
  hideAdminModal(doRefresh);
  if (wasOpen) admPopHistory();
}

/* ── 관리자 비밀번호 모달 ───────────────────── */
function openAdminPassModal() {
  if (!elAdmPass) return;
  if (!DATA || DATA.isAdmin !== true) return;
  setAdminPassErr('');
  if (elAdmPassInput) elAdmPassInput.value = '';
  if (elAdmPassBtn) { elAdmPassBtn.disabled = false; elAdmPassBtn.textContent = '확인'; }
  elAdmPass.hidden = false;
  elAdmPass.setAttribute('aria-hidden', 'false');
  admPushAdminState();
  setTimeout(function () { try { elAdmPassInput.focus(); } catch (e) { /* 무시 */ } }, 50);
}
// keepHistory=true 이면 히스토리는 그대로 둡니다. (비밀번호 통과 → 관리자 화면으로 이어질 때, 또는 popstate로 이미 뒤로 간 경우)
function closeAdminPassModal(keepHistory) {
  if (!elAdmPass) return;
  var wasOpen = !elAdmPass.hidden;
  elAdmPass.hidden = true;
  elAdmPass.setAttribute('aria-hidden', 'true');
  if (elAdmPassInput) elAdmPassInput.value = '';
  setAdminPassErr('');
  if (wasOpen && !keepHistory && !adminState.open && admStateIsAdmin()) admPopHistory(1);
}
function setAdminPassErr(msg) {
  if (!elAdmPassErr) return;
  if (!msg) { elAdmPassErr.hidden = true; elAdmPassErr.textContent = ''; return; }
  elAdmPassErr.textContent = msg;
  elAdmPassErr.hidden = false;
}
function submitAdminPass(e) {
  if (e && e.preventDefault) e.preventDefault();
  var pw = elAdmPassInput ? String(elAdmPassInput.value || '').replace(/^\s+|\s+$/g, '') : '';
  if (!pw) {
    setAdminPassErr('관리자 비밀번호를 입력해 주세요.');
    try { elAdmPassInput.focus(); } catch (e1) { /* 무시 */ }
    return;
  }
  if (elAdmPassBtn && elAdmPassBtn.disabled) return;
  if (elAdmPassBtn) { elAdmPassBtn.disabled = true; elAdmPassBtn.textContent = '확인 중…'; }
  setAdminPassErr('');
  apiPost({ action: 'adminVerify', token: getSavedToken(), adminPassword: pw }, function (res) {
    gaTrack('admin_open', { result: (res && res.ok) ? 'ok' : gaCode(res) });
    if (elAdmPassBtn) { elAdmPassBtn.disabled = false; elAdmPassBtn.textContent = '확인'; }
    if (res && res.ok) {
      adminState.password = pw;   // 메모리에만 잠시 보관 (localStorage 저장 금지)
      adminState.members = res.members || [];
      adminState.worships = res.worships || [];
      adminState.tab = 'members';
      adminState.q = '';
      adminState.status = 'all';
      adminState.mode = 'list';
      adminState.form = null;
      adminState.photoData = '';
      adminState.saving = false;
      adminState.error = '';
      adminState.note = '';
      adminState.confirmDelete = false;
      adminState.dirty = false;
      adminState.open = true;
      closeAdminPassModal(true);
      openAdminView();
      return;
    }
    var err = (res && res.error) || { code: 'ERROR', detail: '관리자 확인에 실패했어요.' };
    if (err.code === 'AUTH_REQUIRED') {
      closeAdminPassModal();
      saveToken('');
      showLogin(err.detail || '로그인이 필요합니다.');
      return;
    }
    setAdminPassErr(err.code === 'ADMIN_AUTH_FAILED' ? '관리자 비밀번호가 맞지 않아요.' : (err.detail || '관리자 확인에 실패했어요.'));
    try { elAdmPassInput.focus(); if (elAdmPassInput.select) elAdmPassInput.select(); } catch (e2) { /* 무시 */ }
  }, function () {
    if (elAdmPassBtn) { elAdmPassBtn.disabled = false; elAdmPassBtn.textContent = '확인'; }
    setAdminPassErr('서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
  });
}

/* ── 관리자 화면 ─────────────────────────────── */
function openAdminView() {
  if (!elAdm) return;
  document.documentElement.classList.add('adm-lock');
  document.body.classList.add('adm-lock');
  elAdm.hidden = false;
  elAdm.setAttribute('aria-hidden', 'false');
  admPushAdminState();
  renderAdmin();
  try { elAdm.scrollTop = 0; } catch (e) { /* 무시 */ }
}
function showAdminErrorAndMaybeExit(err) {
  var e = err || { code: 'ERROR', detail: '처리하지 못했어요.' };
  if (e.code === 'AUTH_REQUIRED') {
    hideAdminModal(false);
    saveToken('');
    showLogin(e.detail || '로그인이 필요합니다.');
    return true;
  }
  if (e.code === 'ADMIN_FORBIDDEN' || e.code === 'ADMIN_AUTH_FAILED') {
    closeAdminView(true);
    toast(e.detail || '관리자 권한이 없어요.');
    return true;
  }
  return false;
}
function hideAdminModal(doRefresh) {
  var wasOpen = adminState.open;
  var needRefresh = doRefresh !== false && wasOpen && adminState.dirty;
  if (elAdm) { elAdm.hidden = true; elAdm.setAttribute('aria-hidden', 'true'); }
  document.documentElement.classList.remove('adm-lock');
  document.body.classList.remove('adm-lock');
  adminState.open = false;
  adminState.password = '';
  adminState.members = [];
  adminState.worships = [];
  adminState.form = null;
  adminState.photoData = '';
  adminState.q = '';
  adminState.error = '';
  adminState.note = '';
  adminState.confirmDelete = false;
  adminState.dirty = false;
  if (elAdmBody) elAdmBody.innerHTML = '';
  if (needRefresh) refresh();   // 관리자 변경 내용을 일반 목록에 바로 반영
}
function adminEscape() {
  if (adminState.mode !== 'list') {
    if (adminState.confirmDelete) { adminState.confirmDelete = false; renderAdmin(true); return; }
    adminState.mode = 'list'; adminState.form = null; adminState.photoData = ''; adminState.error = ''; adminState.confirmDelete = false;
    renderAdmin();
    admLeaveForm();
    return;
  }
  closeAdminView(true);
}
function adminStatusOf(m) { return (m && m.status) ? m.status : '활동'; }
function adminStatusBadge(st) {
  var cls = st === '제적' ? 'out' : (st === '비활동' ? 'inact' : 'act');
  return '<span class="adm-badge ' + cls + '">' + esc(st) + '</span>';
}
function adminTodayStr() {
  var d = new Date();
  var p = function (n) { return n < 10 ? '0' + n : String(n); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function renderAdmin(keepScroll) {
  if (!elAdm) return;
  // '찬양·공지 관리'는 APP_CONFIG.features.worshipAdmin 이 true일 때만 보입니다. (지금은 꺼 둠)
  var worshipAdminOn = featureOn('worshipAdmin');
  if (!worshipAdminOn && adminState.tab === 'worships') { adminState.tab = 'members'; adminState.mode = 'list'; adminState.form = null; }
  var tabs = elAdm.querySelectorAll('[data-adm-tab]');
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].getAttribute('data-adm-tab') === 'worships') tabs[i].hidden = !worshipAdminOn;
    var on = tabs[i].getAttribute('data-adm-tab') === adminState.tab;
    tabs[i].classList.toggle('on', on);
    tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  if (adminState.tab === 'members') {
    elAdmBody.innerHTML = adminState.mode === 'form' ? renderAdminMemberForm() : renderAdminMembers();
  } else {
    elAdmBody.innerHTML = adminState.mode === 'form' ? renderAdminWorshipForm() : renderAdminWorships();
  }
  if (!keepScroll) { try { elAdm.scrollTop = 0; } catch (e) { /* 무시 */ } }
}

/* 단원 관리 목록 */
function adminMemberHay(m) {
  return [m.name, m.group, adminStatusOf(m), m.part, m.duty, m.pos, m.phone, m.email].join(' ').toLowerCase();
}
function filterAdminMembers() {
  var q = String(adminState.q || '').replace(/^\s+|\s+$/g, '').toLowerCase();
  var st = adminState.status;
  return adminState.members.filter(function (m) {
    if (st && st !== 'all' && adminStatusOf(m) !== st) return false;
    if (q && adminMemberHay(m).indexOf(q) < 0) return false;
    return true;
  });
}
function adminMemberListHTML() {
  var list = filterAdminMembers();
  var html = '<p class="adm-count">' + (list.length ? ('총 ' + list.length + '명') : '') + '</p>';
  if (!list.length) {
    return html + '<div class="adm-empty">' + (adminState.members.length ? '검색 결과가 없어요.' : '단원이 없어요.') + '</div>';
  }
  html += '<div class="adm-list">';
  list.forEach(function (m) {
    var photo = thumbUrl(m.photo);
    var sub = [m.group, m.part, m.phone].filter(Boolean).join(' · ');
    html += '<button class="adm-item" type="button" data-adm-member="' + m.rowIndex + '">' +
      '<span class="adm-item-ava" aria-hidden="true">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy">' : esc(initial(m.name))) + '</span>' +
      '<span class="adm-item-main"><span class="adm-item-nm">' + esc(m.name || '(이름 없음)') + adminStatusBadge(adminStatusOf(m)) + '</span>' +
      '<span class="adm-item-sub">' + esc(sub || '—') + '</span></span>' +
      '<span class="adm-item-no">' + esc(m.no ? ('#' + m.no) : '') + '</span>' +
    '</button>';
  });
  html += '</div>';
  return html;
}
function renderAdminMembers() {
  var chips = [['all', '전체'], ['활동', '활동'], ['비활동', '비활동'], ['제적', '제적']].map(function (c) {
    return '<button class="adm-chip' + (adminState.status === c[0] ? ' on' : '') + '" type="button" data-adm-status="' + c[0] + '" aria-pressed="' + (adminState.status === c[0] ? 'true' : 'false') + '">' + c[1] + '</button>';
  }).join('');
  return '<div class="adm-bar">' +
      '<div class="adm-search"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg>' +
        '<input id="adm-q" type="search" placeholder="이름 · 그룹 · 상태 검색" value="' + esc(adminState.q) + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="단원 검색"></div>' +
      '<button class="adm-add" type="button" data-adm-add="member"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>단원 추가</button>' +
    '</div>' +
    '<div class="adm-chips" role="group" aria-label="상태 필터">' + chips + '</div>' +
    (adminState.note ? '<p class="adm-note" id="adm-note" role="status">' + esc(adminState.note) + '</p>' : '') +
    '<div id="adm-list">' + adminMemberListHTML() + '</div>';
}
function renderAdminMemberForm() {
  var f = adminState.form || {};
  var editing = f.rowIndex !== undefined && f.rowIndex !== null && f.rowIndex !== '';
  var title = editing ? '단원 수정' : '단원 추가';
  var st = f.status || '활동';
  var stList = ['활동', '비활동', '제적'];
  if (st && stList.indexOf(st) < 0) stList.push(st);
  var statusOpts = stList.map(function (s) {
    return '<option value="' + s + '"' + (st === s ? ' selected' : '') + '>' + s + '</option>';
  }).join('');
  var groupOpts = '<option value="">그룹 선택</option>' + ADMIN_GROUPS.map(function (g) {
    return '<option value="' + esc(g) + '"' + (f.group === g ? ' selected' : '') + '>' + esc(g) + '</option>';
  }).join('');
  if (f.group && ADMIN_GROUPS.indexOf(f.group) < 0) groupOpts += '<option value="' + esc(f.group) + '" selected>' + esc(f.group) + '</option>';
  var genderVal = f.gender === '남' || f.gender === '여' ? f.gender : '';
  var genderOpts = [['', '미지정'], ['남', '남'], ['여', '여']].map(function (x) {
    return '<option value="' + x[0] + '"' + (genderVal === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
  }).join('');
  var photoSrc = adminState.photoData || (f.photo ? thumbUrl(f.photo) : '');
  var birthInfo = parseBirthValue(f.birth);
  var photoHtml = '<div class="adm-photo-row">' +
      '<div class="adm-photo" id="adm-photo-box">' +
        (photoSrc ? '<img id="adm-photo-img" src="' + esc(photoSrc) + '" alt="단원 사진">' : esc(initial(f.name || '?'))) +
      '</div>' +
      '<div>' +
        '<input class="edit-file" type="file" id="adm-photo-input" accept="image/*" aria-label="사진 고르기">' +
        '<label class="edit-photo-btn" for="adm-photo-input">사진 바꾸기</label>' +
        '<p class="edit-hint" id="adm-photo-note" style="margin-left:0">' + (adminState.photoData ? '새 사진은 저장을 누르면 반영돼요' : '사진은 최대 480px로 줄여서 저장해요') + '</p>' +
      '</div>' +
    '</div>';
  var html = '<div class="adm-form-head">' +
      '<button class="adm-back" type="button" data-adm-back="members"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg>목록</button>' +
      '<h3>' + esc(title) + '</h3>' +
      (editing ? '<span class="adm-item-no">#' + esc(f.no || '') + ' · ' + f.rowIndex + '행</span>' : '') +
    '</div>' +
    '<div class="edit-card">' + photoHtml +
      '<div class="edit-hint" style="margin-top:8px">' + (editing && f.updatedAt ? ('마지막 수정: ' + esc(f.updatedAt)) : '새 단원은 저장하면 맨 아래 행에 추가돼요.') + '</div>' +
    '</div>' +
    '<div class="edit-card"><div class="edit-form">' +
      '<div class="edit-field"><label for="adm-f-name">이름 *</label><input id="adm-f-name" type="text" autocomplete="off" value="' + esc(f.name || '') + '" placeholder="예: 홍길동"></div>' +
      '<div class="edit-field"><label for="adm-f-group">그룹</label><select id="adm-f-group" class="adm-select">' + groupOpts + '</select></div>' +
      '<div class="edit-field"><label for="adm-f-duty">직분</label><input id="adm-f-duty" type="text" autocomplete="off" value="' + esc(f.duty || '') + '" placeholder="예: 장로 · 권사 · 집사 · 성도"></div>' +
      '<div class="edit-field"><label for="adm-f-part">파트</label><input id="adm-f-part" type="text" autocomplete="off" value="' + esc(f.part || '') + '" placeholder="예: SOP · ALTO · TEN · BASS"></div>' +
      '<div class="edit-field"><label for="adm-f-gender">성별</label><select id="adm-f-gender" class="adm-select">' + genderOpts + '</select></div>' +
      '<div class="edit-field"><label for="adm-f-pos">직책</label><input id="adm-f-pos" type="text" autocomplete="off" value="' + esc(f.pos || '') + '" placeholder="예: 대장 · 총무"></div>' +
      '<div class="edit-field"><label for="adm-f-birth">생년월일</label><div class="birth-row"><input id="adm-f-birth" type="text" autocomplete="off" value="' + esc(birthInfo.date) + '" placeholder="예: 1990-01-01">' + birthSegHTML('adm', birthInfo.lunar) + '</div></div>' +
      '<div class="edit-field"><label for="adm-f-joined">입단일</label><input id="adm-f-joined" type="text" autocomplete="off" value="' + esc(f.joined || '') + '" placeholder="예: 2020-03-01"></div>' +
      '<div class="edit-field"><label for="adm-f-phone">휴대폰</label><input id="adm-f-phone" type="tel" autocomplete="off" value="' + esc(f.phone || '') + '" placeholder="010-1234-5678"></div>' +
      '<div class="edit-field"><label for="adm-f-home">자택전화</label><input id="adm-f-home" type="tel" autocomplete="off" value="' + esc(f.home || '') + '" placeholder="02-000-0000"></div>' +
      '<div class="edit-field"><label for="adm-f-addr">주소</label><textarea id="adm-f-addr" rows="2" placeholder="서울 서초구 ...">' + esc(f.addr || '') + '</textarea></div>' +
      '<div class="edit-field"><label for="adm-f-family">가족</label><textarea id="adm-f-family" rows="2" placeholder="예: 김영희(아내), 홍길동(아들)">' + esc(f.family || '') + '</textarea></div>' +
      '<div class="edit-field"><label for="adm-f-email">이메일</label><input id="adm-f-email" type="email" autocomplete="off" value="' + esc(f.email || '') + '" placeholder="name@example.com"></div>' +
      '<div class="edit-field"><label for="adm-f-status">상태</label><select id="adm-f-status" class="adm-select">' + statusOpts + '</select>' +
        '<p class="edit-hint">제적·비활동으로 바꾸면 웹앱 목록에서 빠져요. (제적은 로그인도 막힘)</p></div>' +
    '</div>' +
    (adminState.error ? '<p class="edit-msg err" id="adm-form-msg" role="alert">' + esc(adminState.error) + '</p>' : '') +
    '<div class="edit-actions">' +
      '<button class="edit-save" type="button" id="adm-save"' + (adminState.saving ? ' disabled' : '') + '>' + (adminState.saving ? '저장 중…' : '저장') + '</button>' +
      (editing ? '<button class="adm-danger" type="button" id="adm-delete"' + (adminState.saving ? ' disabled' : '') + '>완전 삭제</button>' : '') +
    '</div>';
  if (editing && adminState.confirmDelete) {
    html += '<div class="adm-confirm" id="adm-confirm">' +
      '<p>정말 <b>' + esc(f.origName || f.name || '') + '</b> 단원을 시트에서 완전히 삭제할까요?<br>이 행을 지우면 되돌릴 수 없어요.</p>' +
      '<div class="adm-confirm-btns">' +
        '<button class="adm-cancel" type="button" id="adm-del-cancel">취소</button>' +
        '<button class="adm-del-yes" type="button" id="adm-del-yes">정말 삭제</button>' +
      '</div></div>';
  }
  html += '</div>';
  return html;
}

/* 찬양·공지 관리 목록 */
function filterAdminWorships() {
  var q = String(adminState.q || '').replace(/^\s+|\s+$/g, '').toLowerCase();
  return adminState.worships.filter(function (w) {
    if (!q) return true;
    return [w.date, w.kind, w.title, w.song, w.composer, w.source, w.notice, w.url, w.liveUrl].join(' ').toLowerCase().indexOf(q) >= 0;
  });
}
function adminWorshipDateInfo(d) {
  var s = String(d || '');
  var m = s.match(/^(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})/);
  if (!m) return { key: s, label: s || '날짜 없음', wd: '' };
  var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var wd = isNaN(dt.getTime()) ? '' : WEEKDAYS[dt.getDay()];
  return { key: s, label: m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2), wd: wd };
}
function adminWorshipListHTML() {
  var list = filterAdminWorships();
  var html = '<p class="adm-count">' + (list.length ? ('총 ' + list.length + '건') : '') + '</p>';
  if (!list.length) {
    return html + '<div class="adm-empty">' + (adminState.worships.length ? '검색 결과가 없어요.' : '등록된 찬양이 없어요.') + '</div>';
  }
  html += '<div class="adm-list adm-wlist">';
  var lastDate = null;
  list.forEach(function (w) {
    var di = adminWorshipDateInfo(w.date);
    // 날짜가 바뀔 때마다 날짜 구분 헤더를 넣습니다. (첫 그룹은 위 여백 없이)
    if (di.key !== lastDate) {
      html += '<div class="adm-wsep' + (lastDate === null ? ' first' : '') + '" role="separator" data-adm-sep="' + esc(di.key) + '" aria-label="' + esc(di.label + (di.wd ? ' ' + di.wd + '요일' : '')) + '">' +
        '<span class="adm-wsep-d">' + esc(di.label) + '</span>' +
        (di.wd ? '<span class="adm-wsep-w">' + esc(di.wd) + '</span>' : '') +
        '<span class="adm-wsep-line" aria-hidden="true"></span>' +
      '</div>';
      lastDate = di.key;
    }
    var kind = String(w.kind || '');
    var tags = '';
    if (w.url) tags += '<span class="adm-wtag prac">연습</span>';
    if (w.liveUrl) tags += '<span class="adm-wtag live">실황</span>';
    var notice = String(w.notice || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    html += '<button class="adm-item adm-wcard" type="button" data-adm-worship="' + w.rowIndex + '" data-adm-wdate="' + esc(di.key) + '">' +
      '<span class="adm-wcard-row">' +
        '<span class="adm-wkind' + kindClass(kind) + '">' + esc(kind || '구분 없음') + '</span>' +
        '<span class="adm-wdate">' + esc(di.label) + '</span>' +
        (tags ? '<span class="adm-wtags">' + tags + '</span>' : '') +
        '<span class="adm-warrow" aria-hidden="true"><span class="adm-warrow-t">수정</span><span class="adm-warrow-c">›</span></span>' +
      '</span>' +
      '<span class="adm-wtitle">' + esc(w.song || w.title || '(곡명 없음)') + '</span>' +
      (worshipByline(w) ? '<span class="adm-wbyline">' + esc(worshipByline(w)) + '</span>' : '') +
      (notice ? '<span class="adm-wnotice">' + esc(notice) + '</span>' : '') +
    '</button>';
  });
  html += '</div>';
  return html;
}
function renderAdminWorships() {
  return '<div class="adm-bar">' +
      '<div class="adm-search"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg>' +
        '<input id="adm-q" type="search" placeholder="제목 · 날짜 · 공지 검색" value="' + esc(adminState.q) + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="찬양 검색"></div>' +
      '<button class="adm-add" type="button" data-adm-add="worship"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>찬양 추가</button>' +
    '</div>' +
    (adminState.note ? '<p class="adm-note" id="adm-note" role="status">' + esc(adminState.note) + '</p>' : '') +
    '<div id="adm-list">' + adminWorshipListHTML() + '</div>';
}
function renderAdminWorshipForm() {
  var f = adminState.form || {};
  var editing = f.rowIndex !== undefined && f.rowIndex !== null && f.rowIndex !== '';
  var kind = f.kind || '주일오전';
  var kinds = ['주일오전', '주일오후', '특별찬양'];
  var kindOpts = kinds.map(function (x) {
    return '<option value="' + x + '"' + (kind === x ? ' selected' : '') + '>' + x + '</option>';
  }).join('');
  if (kind && kinds.indexOf(kind) < 0) {
    kindOpts = '<option value="' + esc(kind) + '" selected>' + esc(kind) + '</option>' + kindOpts;
  }
  var html = '<div class="adm-form-head">' +
      '<button class="adm-back" type="button" data-adm-back="worships"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg>목록</button>' +
      '<h3>' + (editing ? '찬양 수정' : '찬양 추가') + '</h3>' +
      (editing ? '<span class="adm-item-no">' + f.rowIndex + '행</span>' : '') +
    '</div>' +
    '<div class="edit-card"><div class="edit-form">' +
      '<div class="edit-field"><label for="adm-w-date">날짜 *</label><input id="adm-w-date" type="date" value="' + esc(f.date || '') + '"></div>' +
      '<div class="edit-field"><label for="adm-w-kind">구분</label><select id="adm-w-kind" class="adm-select">' + kindOpts + '</select></div>' +
      '<div class="edit-field"><label for="adm-w-url">연습 링크 (유튜브)</label><input id="adm-w-url" type="url" inputmode="url" autocomplete="off" value="' + esc(f.url || '') + '" placeholder="https://youtu.be/..."></div>' +
      '<div class="edit-field"><label for="adm-w-song">곡명</label><input id="adm-w-song" type="text" autocomplete="off" value="' + esc(f.song || '') + '" placeholder="비우면 원문 제목에서 자동으로 나눠요"></div>' +
      '<div class="edit-field"><label for="adm-w-composer">작곡가</label><input id="adm-w-composer" type="text" autocomplete="off" value="' + esc(f.composer || '') + '" placeholder="예: Adolphe Adam"></div>' +
      '<div class="edit-field"><label for="adm-w-source">출처</label><input id="adm-w-source" type="text" autocomplete="off" value="' + esc(f.source || '') + '" placeholder="예: 나사렛성가대 · 중앙성가 14집 21"></div>' +
      '<div class="edit-field"><label for="adm-w-origindate">원본일자</label><input id="adm-w-origindate" type="text" autocomplete="off" value="' + esc(f.originDate || '') + '" placeholder="예: 2025.12.14"></div>' +
      '<div class="edit-field"><label for="adm-w-title">원문 제목 (참고)</label><input id="adm-w-title" type="text" autocomplete="off" value="' + esc(f.title || '') + '" placeholder="비우면 유튜브에서 자동으로 가져와요"><p class="edit-hint">비워 두고 링크를 넣으면 유튜브 제목을 자동으로 가져와요.</p></div>' +
      '<div class="edit-field"><label for="adm-w-live">실황 링크 (유튜브)</label><input id="adm-w-live" type="url" inputmode="url" autocomplete="off" value="' + esc(f.liveUrl || '') + '" placeholder="https://youtu.be/..."></div>' +
      '<div class="edit-field"><label for="adm-w-notice">공지</label><textarea id="adm-w-notice" rows="3" placeholder="예: 수요예배 후 연습">' + esc(f.notice || '') + '</textarea></div>' +
    '</div>' +
    (adminState.error ? '<p class="edit-msg err" id="adm-form-msg" role="alert">' + esc(adminState.error) + '</p>' : '') +
    '<div class="edit-actions">' +
      '<button class="edit-save" type="button" id="adm-save"' + (adminState.saving ? ' disabled' : '') + '>' + (adminState.saving ? '저장 중…' : '저장') + '</button>' +
      (editing ? '<button class="adm-danger" type="button" id="adm-delete"' + (adminState.saving ? ' disabled' : '') + '>삭제</button>' : '') +
    '</div>';
  if (editing && adminState.confirmDelete) {
    html += '<div class="adm-confirm" id="adm-confirm">' +
      '<p>정말 이 찬양(<b>' + esc(f.song || f.origTitle || f.title || f.date || '') + '</b>)을 시트에서 삭제할까요?<br>이 행을 지우면 되돌릴 수 없어요.</p>' +
      '<div class="adm-confirm-btns">' +
        '<button class="adm-cancel" type="button" id="adm-del-cancel">취소</button>' +
        '<button class="adm-del-yes" type="button" id="adm-del-yes">정말 삭제</button>' +
      '</div></div>';
  }
  html += '</div>';
  return html;
}

/* 관리자 편집 상태・요청 */
function copyAdminMember(m) {
  return { rowIndex: m.rowIndex, origName: m.name, no: m.no, group: m.group, name: m.name, duty: m.duty, part: m.part, pos: m.pos, birth: m.birth, joined: m.joined, phone: m.phone, home: m.home, addr: m.addr, family: m.family, email: m.email, photo: m.photo, status: adminStatusOf(m), gender: m.gender || '', updatedAt: m.updatedAt };
}
function copyAdminWorship(w) {
  return { rowIndex: w.rowIndex, origTitle: w.title || '', origDate: w.date || '', date: w.date, kind: w.kind || '주일오전', title: w.title || '', song: w.song || '', composer: w.composer || '', source: w.source || '', originDate: w.originDate || '', url: w.url || '', liveUrl: w.liveUrl || '', notice: w.notice || '' };
}
function collectAdminMemberForm(base) {
  function v(id) { var n = document.getElementById(id); return n ? String(n.value || '').replace(/^\s+|\s+$/g, '') : ''; }
  var out = base || {};
  out.group = v('adm-f-group'); out.name = v('adm-f-name'); out.duty = v('adm-f-duty'); out.part = v('adm-f-part'); out.pos = v('adm-f-pos');
  out.birth = formatBirthValue(v('adm-f-birth'), birthKindLunar('adm-f-birth')); out.joined = v('adm-f-joined'); out.phone = v('adm-f-phone'); out.home = v('adm-f-home');
  out.addr = v('adm-f-addr'); out.family = v('adm-f-family'); out.email = v('adm-f-email'); out.status = v('adm-f-status'); out.gender = v('adm-f-gender');
  return out;
}
function collectAdminWorshipForm(base) {
  function v(id) { var n = document.getElementById(id); return n ? String(n.value || '').replace(/^\s+|\s+$/g, '') : ''; }
  var out = base || {};
  out.date = v('adm-w-date'); out.kind = v('adm-w-kind'); out.url = v('adm-w-url'); out.title = v('adm-w-title'); out.song = v('adm-w-song'); out.composer = v('adm-w-composer'); out.source = v('adm-w-source'); out.originDate = v('adm-w-origindate'); out.liveUrl = v('adm-w-live'); out.notice = v('adm-w-notice');
  return out;
}
function setAdminSaving(on) {
  adminState.saving = !!on;
  var b = document.getElementById('adm-save');
  if (b) { b.disabled = !!on; b.textContent = on ? '저장 중…' : '저장'; }
  var d = document.getElementById('adm-delete');
  if (d) d.disabled = !!on;
}
function handleAdminPhoto(file) {
  if (!file) return;
  if (!/^image\//.test(String(file.type || ''))) {
    adminState.error = '사진 파일만 고를 수 있어요.';
    renderAdmin(true);
    return;
  }
  var reader = new FileReader();
  reader.onload = function () {
    var img = new Image();
    img.onload = function () {
      try {
        var max = 480;
        var w = img.naturalWidth || img.width || max;
        var h = img.naturalHeight || img.height || max;
        var scale = Math.min(1, max / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(h * scale));
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        adminState.photoData = cv.toDataURL('image/jpeg', 0.82);
        adminState.error = '';
        if (adminState.tab === 'members') adminState.form = collectAdminMemberForm(adminState.form);
        renderAdmin(true);
      } catch (e1) {
        adminState.error = '사진을 처리하지 못했어요. 다른 사진을 골라 주세요.';
        renderAdmin(true);
      }
    };
    img.onerror = function () {
      adminState.error = '사진을 읽지 못했어요. 다른 사진을 골라 주세요.';
      renderAdmin(true);
    };
    img.src = reader.result;
  };
  reader.onerror = function () {
    adminState.error = '사진을 읽지 못했어요. 다른 사진을 골라 주세요.';
    renderAdmin(true);
  };
  reader.readAsDataURL(file);
}
function submitAdminSave() {
  if (adminState.saving) return;
  if (adminState.tab === 'members') saveAdminMemberForm();
  else saveAdminWorshipForm();
}
function saveAdminMemberForm() {
  var f = collectAdminMemberForm(adminState.form);
  adminState.form = f;
  if (!f.name) {
    adminState.error = '이름을 입력해 주세요.';
    renderAdmin(true);
    return;
  }
  if (f.birth && !/^\d{4}-\d{2}-\d{2}\([양음]\)$/.test(f.birth)) {
    adminState.error = '생년월일은 8자리 숫자로 입력해 주세요. (예: 19900101)';
    renderAdmin(true);
    return;
  }
  adminState.error = '';
  setAdminSaving(true);
  var payload = { action: 'adminSaveMember', token: getSavedToken(), adminPassword: adminState.password, rowIndex: f.rowIndex || null, member: f };
  if (adminState.photoData) payload.photoDataUrl = adminState.photoData;
  apiPost(payload, function (res) {
    if (res && res.ok) {
      adminState.saving = false;
      adminState.members = res.members || adminState.members;
      adminState.worships = res.worships || adminState.worships;
      adminState.dirty = true;
      adminState.mode = 'list';
      adminState.form = null;
      adminState.photoData = '';
      adminState.error = '';
      adminState.confirmDelete = false;
      adminState.note = '저장했어요' + (res.photo ? ' (사진 포함)' : '');
      renderAdmin();
      admLeaveForm();
      return;
    }
    adminState.saving = false;
    var err = (res && res.error) || { code: 'ERROR', detail: '저장하지 못했어요.' };
    if (showAdminErrorAndMaybeExit(err)) return;
    adminState.error = err.detail || '저장하지 못했어요.';
    renderAdmin(true);
  }, function () {
    adminState.saving = false;
    adminState.error = '서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    renderAdmin(true);
  });
}
function saveAdminWorshipForm() {
  var f = collectAdminWorshipForm(adminState.form);
  adminState.form = f;
  if (!f.date) {
    adminState.error = '날짜를 입력해 주세요.';
    renderAdmin(true);
    return;
  }
  adminState.error = '';
  setAdminSaving(true);
  var payload = { action: 'adminSaveWorship', token: getSavedToken(), adminPassword: adminState.password, rowIndex: f.rowIndex || null, worship: f };
  apiPost(payload, function (res) {
    if (res && res.ok) {
      adminState.saving = false;
      adminState.members = res.members || adminState.members;
      adminState.worships = res.worships || adminState.worships;
      adminState.dirty = true;
      adminState.mode = 'list';
      adminState.form = null;
      adminState.error = '';
      adminState.confirmDelete = false;
      adminState.note = res.titleFilled
        ? ('저장했어요 · 유튜브에서 곡명을 자동으로 채웠어요: ' + ((res.worship && (res.worship.song || res.worship.title)) || ''))
        : '저장했어요';
      renderAdmin();
      admLeaveForm();
      return;
    }
    adminState.saving = false;
    var err = (res && res.error) || { code: 'ERROR', detail: '저장하지 못했어요.' };
    if (showAdminErrorAndMaybeExit(err)) return;
    adminState.error = err.detail || '저장하지 못했어요.';
    renderAdmin(true);
  }, function () {
    adminState.saving = false;
    adminState.error = '서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    renderAdmin(true);
  });
}
function submitAdminDelete() {
  if (adminState.saving) return;
  var f = adminState.form || {};
  if (!f.rowIndex) return;
  adminState.error = '';
  setAdminSaving(true);
  if (adminState.tab === 'members') {
    var delPayload = { action: 'adminDeleteMember', token: getSavedToken(), adminPassword: adminState.password, rowIndex: f.rowIndex, name: (f.origName !== undefined ? f.origName : f.name) };
    apiPost(delPayload, function (res) {
      if (res && res.ok) {
        adminState.saving = false;
        adminState.members = res.members || adminState.members;
        adminState.worships = res.worships || adminState.worships;
        adminState.dirty = true;
        adminState.mode = 'list';
        adminState.form = null;
        adminState.photoData = '';
        adminState.confirmDelete = false;
        adminState.error = '';
        adminState.note = '완전히 삭제했어요';
        renderAdmin();
        admLeaveForm();
        return;
      }
      adminState.saving = false;
      adminState.confirmDelete = false;
      var err = (res && res.error) || { code: 'ERROR', detail: '삭제하지 못했어요.' };
      if (showAdminErrorAndMaybeExit(err)) return;
      adminState.error = err.detail || '삭제하지 못했어요.';
      renderAdmin(true);
    }, function () {
      adminState.saving = false;
      adminState.confirmDelete = false;
      adminState.error = '서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
      renderAdmin(true);
    });
    return;
  }
  var delWorship = { action: 'adminDeleteWorship', token: getSavedToken(), adminPassword: adminState.password, rowIndex: f.rowIndex, date: (f.origDate !== undefined ? f.origDate : (f.date || '')), title: (f.origTitle !== undefined ? f.origTitle : (f.title || '')) };
  apiPost(delWorship, function (res) {
    if (res && res.ok) {
      adminState.saving = false;
      adminState.members = res.members || adminState.members;
      adminState.worships = res.worships || adminState.worships;
      adminState.dirty = true;
      adminState.mode = 'list';
      adminState.form = null;
      adminState.confirmDelete = false;
      adminState.error = '';
      adminState.note = '삭제했어요';
      renderAdmin();
      admLeaveForm();
      return;
    }
    adminState.saving = false;
    adminState.confirmDelete = false;
    var err = (res && res.error) || { code: 'ERROR', detail: '삭제하지 못했어요.' };
    if (showAdminErrorAndMaybeExit(err)) return;
    adminState.error = err.detail || '삭제하지 못했어요.';
    renderAdmin(true);
  }, function () {
    adminState.saving = false;
    adminState.confirmDelete = false;
    adminState.error = '서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    renderAdmin(true);
  });
}
function onAdminClick(e) {
  var t = e.target;
  if (!t || !t.closest) return;
  var admBirthOpt = t.closest('.birth-opt');
  if (admBirthOpt) { applyBirthKindClick(admBirthOpt); return; }
  if (t.closest('#adm-close')) { closeAdminView(true); return; }
  var tab = t.closest('[data-adm-tab]');
  if (tab) {
    var key = tab.getAttribute('data-adm-tab');
    if (adminState.tab !== key) {
      var wasForm = adminState.mode === 'form';
      adminState.tab = key;
      adminState.mode = 'list';
      adminState.form = null;
      adminState.q = '';
      adminState.error = '';
      adminState.note = '';
      adminState.confirmDelete = false;
      adminState.photoData = '';
      renderAdmin();
      if (wasForm) admLeaveForm();
    }
    return;
  }
  var st = t.closest('[data-adm-status]');
  if (st) {
    adminState.status = st.getAttribute('data-adm-status') || 'all';
    adminState.note = '';
    renderAdmin(true);
    return;
  }
  var add = t.closest('[data-adm-add]');
  if (add) {
    adminState.error = '';
    adminState.note = '';
    adminState.photoData = '';
    adminState.confirmDelete = false;
    adminState.saving = false;
    adminState.tab = add.getAttribute('data-adm-add') === 'worship' ? 'worships' : 'members';
    adminState.mode = 'form';
    adminState.form = adminState.tab === 'worships'
      ? { date: adminTodayStr(), kind: '주일오전', title: '', url: '', liveUrl: '', notice: '' }
      : { no: '', group: '', name: '', duty: '', part: '', pos: '', birth: '', joined: '', phone: '', home: '', addr: '', family: '', email: '', photo: '', status: '활동', gender: '' };
    admPushFormState();
    renderAdmin();
    try {
      var first = document.getElementById(adminState.tab === 'worships' ? 'adm-w-date' : 'adm-f-name');
      if (first) first.focus();
    } catch (e1) { /* 무시 */ }
    return;
  }
  var mem = t.closest('[data-adm-member]');
  if (mem) {
    var ri = Number(mem.getAttribute('data-adm-member'));
    var found = null;
    adminState.members.forEach(function (m) { if (m.rowIndex === ri) found = m; });
    if (!found) { toast('단원 정보를 찾지 못했어요'); return; }
    adminState.error = ''; adminState.note = ''; adminState.photoData = ''; adminState.confirmDelete = false; adminState.saving = false;
    adminState.tab = 'members'; adminState.mode = 'form';
    adminState.form = copyAdminMember(found);
    admPushFormState();
    renderAdmin();
    return;
  }
  var wor = t.closest('[data-adm-worship]');
  if (wor) {
    var wi = Number(wor.getAttribute('data-adm-worship'));
    var wf = null;
    adminState.worships.forEach(function (w) { if (w.rowIndex === wi) wf = w; });
    if (!wf) { toast('찬양 정보를 찾지 못했어요'); return; }
    adminState.error = ''; adminState.note = ''; adminState.saving = false; adminState.confirmDelete = false;
    adminState.tab = 'worships'; adminState.mode = 'form';
    adminState.form = copyAdminWorship(wf);
    admPushFormState();
    renderAdmin();
    return;
  }
  var back = t.closest('[data-adm-back]');
  if (back) {
    adminState.mode = 'list'; adminState.form = null; adminState.photoData = ''; adminState.error = ''; adminState.confirmDelete = false;
    renderAdmin();
    admLeaveForm();
    return;
  }
  if (t.closest('#adm-save')) { submitAdminSave(); return; }
  if (t.closest('#adm-delete')) {
    if (adminState.tab === 'members') adminState.form = collectAdminMemberForm(adminState.form);
    else adminState.form = collectAdminWorshipForm(adminState.form);
    adminState.confirmDelete = true;
    renderAdmin(true);
    return;
  }
  if (t.closest('#adm-del-cancel')) { adminState.confirmDelete = false; renderAdmin(true); return; }
  if (t.closest('#adm-del-yes')) { submitAdminDelete(); return; }
}
function onAdminInput(e) {
  var t = e.target;
  if (t) autoHyphenField(t);
  if (!t || t.id !== 'adm-q') return;
  adminState.q = String(t.value || '');
  var list = document.getElementById('adm-list');
  if (list) list.innerHTML = adminState.tab === 'members' ? adminMemberListHTML() : adminWorshipListHTML();
}
function onAdminChange(e) {
  if (e.target && e.target.id === 'adm-photo-input') {
    var file = e.target.files && e.target.files[0];
    if (file) handleAdminPhoto(file);
    try { e.target.value = ''; } catch (e1) { /* 무시 */ }
  }
}

/* ── 햄버거 메뉴・관리자 이벤트 연결 ─────────── */
function bindAdminEvents() {
  if (elHMenuBtn) elHMenuBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleHMenu();
  });
  if (elHMenu) elHMenu.addEventListener('click', function (e) {
    var it = e.target.closest ? e.target.closest('.hmenu-item') : null;
    if (!it) return;
    if (it.id === 'hmenu-edit') { closeHMenu(); openEditView(); return; }
    if (it.id === 'hmenu-stats') { closeHMenu(); openStatsView(); return; }
    if (it.id === 'hmenu-refresh') { closeHMenu(); refresh(); return; }
    if (it.id === 'hmenu-admin') { closeHMenu(); openAdminPassModal(); return; }
  });
  document.addEventListener('click', function (e) {
    if (!elHMenu || elHMenu.hidden) return;
    if (elHMenuBtn && elHMenuBtn.contains(e.target)) return;
    if (elHMenu.contains(e.target)) return;
    closeHMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (elHMenu && !elHMenu.hidden) { closeHMenu(); return; }
    if (elMM && !elMM.hidden) return;   // 단원 상세 모달이 먼저 닫힘 (main.js 핸들러)
    if (pvOpen()) return;               // 사진 확대가 먼저 닫힘
    if (statsDrillIsOpen()) { closeStatsDrill(); return; }
    if (statsState.open) { closeStatsView(); return; }
    if (elAdmPass && !elAdmPass.hidden) { closeAdminPassModal(); return; }
    if (adminState.open) adminEscape();
  });
  if (elAdmPassForm) elAdmPassForm.addEventListener('submit', submitAdminPass);
  if (elAdmPass) elAdmPass.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-adm-pass-close]')) closeAdminPassModal();
  });
  if (elAdm) {
    elAdm.addEventListener('click', onAdminClick);
    elAdm.addEventListener('input', onAdminInput);
    elAdm.addEventListener('change', onAdminChange);
    elAdm.addEventListener('submit', function (e) { if (e.preventDefault) e.preventDefault(); });
  }
  if (elStats) {
    elStats.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#stats-close')) { closeStatsView(); return; }
      var st = e.target.closest ? e.target.closest('[data-stats-tab]') : null;
      if (st) { switchStatsTab(st.getAttribute('data-stats-tab')); return; }
      var sc = e.target.closest ? e.target.closest('[data-st-scope]') : null;
      if (sc && !sc.disabled) { switchStatsScope(sc.getAttribute('data-st-scope')); return; }
      var pick = e.target.closest ? e.target.closest('[data-st-drill]') : null;
      if (pick && !pick.disabled) {
        openStatsDrill({
          kind: pick.getAttribute('data-st-drill'),
          scope: pick.getAttribute('data-st-dscope') || statsState.scope,
          key: pick.getAttribute('data-st-key'),
          label: pick.getAttribute('data-st-label'),
          count: pick.getAttribute('data-st-count')
        });
        return;
      }
    });
  }
}
