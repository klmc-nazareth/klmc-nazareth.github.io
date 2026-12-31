/* 내 정보·내 정보 수정 화면 */
'use strict';

/* ── 내 정보 수정 화면 (하단 메뉴 '내 정보'에서 엶) ──
   열 때 history 한 칸을 쌓아
   폰 뒤로가기·화면의 돌아가기 버튼 모두 원래 보던 탭으로 돌아옵니다. */
var editPrev = null;            // 열기 전에 보던 탭·검색어·소그룹 필터·스크롤 위치
var editHistoryPushed = false;  // 내 정보 수정 화면이 history 엔트리 한 칸을 차지하고 있는지
var editSkipPop = 0;            // 돌아가기 버튼 등으로 직접 닫으며 부른 history.back()의 popstate 무시

function editStateIsEdit() {
  try { return !!(window.history && history.state && history.state.nasaretEdit); } catch (e) { return false; }
}

function openEditView() {
  if (!DATA) return;
  if (state.tab === 'edit') return;
  editPrev = { tab: state.tab, q: state.q, secFilter: state.secFilter, secExpanded: state.secExpanded, scrollY: curY() };
  resetEditState();
  state.tab = 'edit';
  state.q = '';
  state.secFilter = '';
  state.secExpanded = false;
  if (elQ) elQ.value = '';
  if (elQC) elQC.hidden = true;
  render();
  trackTabView('edit', '내 정보 수정');
  showHdr();
  window.scrollTo(0, 0);
  if (editStateIsEdit()) {
    editHistoryPushed = true;
  } else {
    try { history.pushState({ nasaretEdit: true }, ''); editHistoryPushed = true; }
    catch (e) { editHistoryPushed = false; }
  }
}

// 내 정보 수정 화면을 닫고 원래 보던 탭으로 돌아갑니다.
// keepHistory=true: popstate로 이미 뒤로 간 상태(또는 히스토리를 따로 정리하는 경우)
function closeEditView(keepHistory) {
  if (state.tab !== 'edit') { editPrev = null; return; }
  resetEditState();
  var prev = editPrev || {};
  var key = prev.tab || '';
  var found = key === 'me';
  tabs.forEach(function (t) { if (t.key === key) found = true; });
  state.tab = found ? key : (tabs.length ? tabs[0].key : '');
  state.q = prev.q || '';
  state.secFilter = prev.secFilter || '';
  state.secExpanded = !!prev.secExpanded;
  state.wLimit = WORSHIP_PAGE;
  if (elQ) elQ.value = state.q;
  if (elQC) elQC.hidden = !state.q;
  editPrev = null;
  render();
  showHdr();
  var y = prev.scrollY || 0;
  try { window.scrollTo(0, y); } catch (e) { /* 무시 */ }
  if (keepHistory) {
    editHistoryPushed = false;
  } else if (editHistoryPushed || editStateIsEdit()) {
    editHistoryPushed = false;
    editSkipPop++;
    try { history.back(); } catch (e) { editSkipPop = Math.max(0, editSkipPop - 1); }
  }
}

/* ── 내 정보 화면 (하단 메뉴) ── */
function renderMe() {
  var me = (DATA && DATA.me) || null;
  var head = '<div class="phead"><h2>내 정보</h2></div>';
  if (me) {
    var ph = me.photo ? thumbUrl(me.photo) : '';
    var line = [(me.groups || []).join(' · '), me.duty, me.part, me.pos].filter(Boolean).join(' · ');
    head = '<div class="me-head"><div class="edit-photo"><span class="ini" aria-hidden="true">' + esc(initial(me.name)) + '</span>' +
        (ph ? '<img src="' + esc(ph) + '" alt="' + esc(me.name) + ' 사진">' : '') + '</div>' +
      '<div><h2>' + esc(me.name) + '</h2>' + (line ? '<p>' + esc(line) + '</p>' : '') + (me.phone ? '<p>' + esc(me.phone) + '</p>' : '') + '</div></div>';
  }
  function row(act, icon, title, sub) {
    return '<li><button type="button" data-me="' + act + '"><svg class="ic" aria-hidden="true"><use href="#' + icon + '"/></svg>' +
      '<span>' + title + '<small>' + sub + '</small></span></button></li>';
  }
  return head + '<button class="edit-save" type="button" data-me="edit" style="width:100%">내 정보 수정</button>' +
    '<ul class="me-list">' +
      '<li><button type="button" role="switch" data-me="big" aria-checked="' + (isBigText() ? 'true' : 'false') + '"><svg class="ic" aria-hidden="true"><use href="#i-text"/></svg>' +
        '<span>큰 글씨로 보기<small>글자와 버튼을 크게 봅니다</small></span><i class="sw" aria-hidden="true"></i></button></li>' +
      '<li><button type="button" role="switch" data-me="dark" aria-checked="' + (isDark() ? 'true' : 'false') + '"><svg class="ic" aria-hidden="true"><use href="#i-moon"/></svg>' +
        '<span>다크모드<small>어두운 화면으로 봅니다</small></span><i class="sw" aria-hidden="true"></i></button></li>' +
      (DATA && DATA.isAdmin === true ? row('admin', 'i-lock', '관리자 페이지', '관리자에게만 보입니다') : '') +
      row('logout', 'i-out', '로그아웃', '다시 들어오려면 본인 확인이 필요합니다') +
    '</ul>';
}

function resetEditState() {
  editState.saving = false;
  editState.photoData = '';
  editState.error = '';
  editState.ok = '';
  editState.note = '';
}

function editFieldHTML(id, label, kind, value, placeholder, inputType, hint) {
  var attrs = 'id="' + id + '" name="' + id + '" autocomplete="off"';
  if (inputType) attrs += ' type="' + inputType + '"';
  else if (kind !== 'textarea') attrs += ' type="text"';
  attrs += ' placeholder="' + esc(placeholder || '') + '"';
  var control = kind === 'textarea'
    ? '<textarea ' + attrs + ' rows="2">' + esc(value || '') + '</textarea>'
    : '<input ' + attrs + ' value="' + esc(value || '') + '">';
  return '<div class="edit-field"><label for="' + id + '">' + esc(label) + '</label>' + control +
    (hint ? '<p class="edit-hint">' + esc(hint) + '</p>' : '') + '</div>';
}

function renderEdit() {
  var head = '<div class="edit-bar"><button class="edit-back" type="button" data-edit-back><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg>돌아가기</button></div>' +
    '<div class="phead"><h2>내 정보 수정</h2><p>로그인한 본인 기록만 고칠 수 있어요</p></div>';
  var me = (DATA && DATA.me) || null;

  if (!me) {
    var why = editState.error || '이 기기에 남아 있는 예전 로그인 정보로는 본인 정보를 불러오지 못했어요. 다시 로그인하면 내 정보를 고칠 수 있어요.';
    return head +
      '<div class="edit-card">' +
        '<div class="edit-relogin">' +
          '<p><b>다시 로그인해 주세요.</b><br>' + esc(why) + '</p>' +
          '<div class="edit-actions"><button class="edit-save" type="button" data-edit-relogin id="edit-relogin-btn">다시 로그인</button></div>' +
        '</div>' +
      '</div>';
  }

  var updated = me.updatedAt
    ? '<div class="edit-updated" id="edit-updated"><span class="dot" aria-hidden="true"></span><span>마지막 수정: ' + esc(me.updatedAt) + '</span></div>'
    : '<div class="edit-updated" id="edit-updated"><span class="dot" aria-hidden="true"></span><span>아직 수정 기록이 없어요</span></div>';

  var photoSrc = editState.photoData || (me.photo ? thumbUrl(me.photo) : '');
  var photoHtml = '<div class="edit-photo" id="edit-photo-box">' +
      '<span class="ini" aria-hidden="true"' + (photoSrc ? ' style="display:none"' : '') + '>' + esc(initial(me.name)) + '</span>' +
      (photoSrc ? '<img id="edit-photo-img" src="' + esc(photoSrc) + '" alt="' + esc(me.name) + ' 사진">' : '') +
    '</div>';

  var tags = '';
  (me.groups || []).forEach(function (g) { tags += '<span class="mm-tag">' + esc(g) + '</span>'; });
  if (me.duty) tags += '<span class="mm-tag t-teal">' + esc(me.duty) + '</span>';
  if (me.part) tags += '<span class="mm-tag">' + esc(me.part) + '</span>';
  if (me.pos) tags += '<span class="mm-tag">' + esc(me.pos) + '</span>';
  var ji = joinedInfo(me.joined);

  var summary = '<div class="edit-card">' +
      '<div class="edit-head">' + photoHtml +
        '<div class="edit-id">' +
          '<div class="nm">' + esc(me.name) + '</div>' +
          (tags ? '<div class="edit-tags">' + tags + '</div>' : '') +
          (ji ? '<div class="edit-hint" style="margin:7px 0 0">입단일 ' + esc(ji.label) + (ji.tenure ? ' · ' + esc(ji.tenure) : '') + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="edit-ro">그룹 · 직분 · 파트 · 직책 · 입단일은 관리자가 시트에서 수정해요.</div>' +
      '<input class="edit-file" type="file" id="edit-photo-input" accept="image/*" aria-label="사진 고르기">' +
      '<label class="edit-photo-btn" for="edit-photo-input">사진 바꾸기</label>' +
      '<span class="edit-hint" id="edit-photo-note" style="display:inline-block;margin-left:8px">' + (editState.photoData ? '새 사진은 저장을 누르면 반영돼요' : '사진은 최대 480px로 줄여서 저장해요') + '</span>' +
    '</div>';

  var birthInfo = parseBirthValue(me.birth);
  var birthField = '<div class="edit-field">' +
      '<label for="edit-birth">생년월일</label>' +
      '<div class="birth-row">' +
        '<input id="edit-birth" name="edit-birth" autocomplete="off" type="text" placeholder="예: 1990-01-01" value="' + esc(birthInfo.date) + '">' +
        birthSegHTML('edit', birthInfo.lunar) +
      '</div>' +
    '</div>';
  var form = '<div class="edit-card">' +
      '<div class="edit-form">' +
        birthField +
        editFieldHTML('edit-phone', '휴대폰', 'input', me.phone, '010-1234-5678', 'tel', '휴대폰을 바꾸면 다음 로그인부터 새 번호 뒤 4자리로 로그인해요.') +
        editFieldHTML('edit-home', '자택전화', 'input', me.home, '02-000-0000', 'tel') +
        editFieldHTML('edit-addr', '주소', 'textarea', me.addr, '서울 서초구 ...') +
        editFieldHTML('edit-email', '이메일', 'input', me.email, 'name@example.com', 'email') +
        editFieldHTML('edit-family', '가족', 'textarea', me.family, '예: 김영희(아내), 홍길동(아들)', null, '관계 단어(남편·언니 등)는 정렬 순서에만 쓰여요. 쉼표로 구분해 주세요.') +
      '</div>' +
      '<p class="edit-msg ' + (editState.error ? 'err' : 'ok') + '" id="edit-msg" role="' + (editState.error ? 'alert' : 'status') + '"' + ((editState.error || editState.ok) ? '' : ' hidden') + '>' + esc(editState.error || editState.ok || '') + '</p>' +
      (editState.note ? '<p class="edit-hint" id="edit-note">' + esc(editState.note) + '</p>' : '') +
      '<div class="edit-actions">' +
        '<button class="edit-save" type="button" id="edit-save"' + (editState.saving ? ' disabled' : '') + '>' + (editState.saving ? EDIT_SAVING_HTML : '저장') + '</button>' +
      '</div>' +
    '</div>';

  return head + '<div class="edit-top">' + updated + '</div>' + summary + form;
}

function rerenderEdit() {
  if (state.tab !== 'edit' || !DATA) return;
  elBody.innerHTML = renderEdit();
}

function setEditMsg(kind, text) {
  var node = document.getElementById('edit-msg');
  if (!node) return;
  if (!text || !kind) { node.hidden = true; node.textContent = ''; return; }
  node.hidden = false;
  node.className = 'edit-msg ' + (kind === 'ok' ? 'ok' : 'err');
  node.setAttribute('role', kind === 'ok' ? 'status' : 'alert');
  node.textContent = text;
}

var EDIT_SAVING_HTML = '<span class="bspin" aria-hidden="true"></span>저장 중…';

// 저장 버튼을 잠깐 '저장 완료' 체크로 바꿨다가 되돌립니다.
function flashEditDone() {
  var btn = document.getElementById('edit-save');
  if (!btn) return;
  btn.classList.add('done');
  btn.innerHTML = '<svg class="ckmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.500 12.500 3 3 6-6.500"/></svg>저장 완료';
  setTimeout(function () {
    if (editState.saving || !btn.isConnected) return;
    btn.classList.remove('done');
    btn.textContent = '저장';
  }, 1800);
}

// 입력칸 검사: 문제가 있으면 안내 문구, 없으면 ''.
// 전화·이메일은 이번에 고친 값만 봅니다. (예전에 저장된 다른 꼴의 값 때문에 저장이 막히지 않게)
function editFieldProblem(id) {
  var node = document.getElementById(id);
  var me = (DATA && DATA.me) || {};
  if (!node) return '';
  var v = String(node.value || '').trim();
  if (!v) return '';
  if (id === 'edit-birth') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? '' : '생년월일은 8자리 숫자로 입력해 주세요. (예: 19900101)';
  if (id === 'edit-email') return (v === String(me.email || '').trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ? '' : '이메일 형식이 맞지 않아요';
  if (id === 'edit-phone') {
    var n = digits(v).length;
    return (digits(v) === digits(me.phone) || (n >= 9 && n <= 11)) ? '' : '휴대폰 번호를 다시 확인해 주세요';
  }
  return '';
}

function setEditSaving(on) {
  editState.saving = !!on;
  var btn = document.getElementById('edit-save');
  if (btn) { btn.disabled = !!on; btn.innerHTML = on ? EDIT_SAVING_HTML : '저장'; }
  var input = document.getElementById('edit-photo-input');
  if (input) input.disabled = !!on;
}

function collectEditFields() {
  function v(id) {
    var node = document.getElementById(id);
    return node ? String(node.value || '').replace(/^\s+|\s+$/g, '') : '';
  }
  return {
    birth: formatBirthValue(v('edit-birth'), birthKindLunar('edit-birth')), phone: v('edit-phone'), home: v('edit-home'),
    addr: v('edit-addr'), email: v('edit-email'), family: v('edit-family')
  };
}

// 저장 성공 후 DATA.me 와 명단(DATA.tabs)을 서버 응답 기준으로 맞춥니다.
function applyMeUpdate(me, oldName, oldPhoneDigits) {
  if (!me) { DATA.me = null; return; }
  var oldKey = digits(oldPhoneDigits);
  var newKey = digits(me.phone);
  DATA.me = me;
  DATA.needRelogin = false;
  DATA.tabs.forEach(function (t) {
    (t.sections || []).forEach(function (s) {
      (s.members || []).forEach(function (m) {
        if (m.name !== oldName) return;
        var mk = digits(m.phone);
        // 같은 이름의 다른 단원(동명이인)은 건드리지 않습니다.
        if (oldKey) { if (mk !== oldKey && mk !== newKey) return; }
        else if (mk !== newKey) return;
        m.phone = me.phone;
        m.home = me.home;
        m.family = me.family;
        m.photo = me.photo;
        if (Object.prototype.hasOwnProperty.call(me, 'addrShort')) m.addr = me.addrShort;
        m.updatedAt = me.updatedAt;
      });
    });
  });
  indexMembers(DATA);
}

function handleEditPhoto(file) {
  if (!file) return;
  if (!/^image\//.test(String(file.type || ''))) {
    editState.error = '사진 파일만 고를 수 있어요.';
    setEditMsg('err', editState.error);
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
        var dataUrl = cv.toDataURL('image/jpeg', 0.82);
        gaTrack('photo_select', { result: 'ok' });
        editState.photoData = dataUrl;
        editState.error = '';
        editState.ok = '';
        setEditMsg('', '');
        var box = document.getElementById('edit-photo-box');
        if (box) {
          var im = document.getElementById('edit-photo-img');
          if (!im) {
            im = document.createElement('img');
            im.id = 'edit-photo-img';
            var ini = box.querySelector('.ini');
            if (ini) ini.style.display = 'none';
            box.appendChild(im);
          }
          im.src = dataUrl;
          im.alt = (DATA && DATA.me ? DATA.me.name : '') + ' 사진';
        }
        var note = document.getElementById('edit-photo-note');
        if (note) note.textContent = '새 사진은 저장을 누르면 반영돼요';
      } catch (e1) {
        editState.error = '사진을 처리하지 못했어요. 다른 사진을 골라 주세요.';
        setEditMsg('err', editState.error);
      }
    };
    img.onerror = function () {
      editState.error = '사진을 읽지 못했어요. 다른 사진을 골라 주세요.';
      setEditMsg('err', editState.error);
    };
    img.src = reader.result;
  };
  reader.onerror = function () {
    editState.error = '사진을 읽지 못했어요. 다른 사진을 골라 주세요.';
    setEditMsg('err', editState.error);
  };
  reader.readAsDataURL(file);
}

function submitEdit() {
  if (editState.saving || !DATA || !DATA.me) return;
  var fields = collectEditFields();
  var bad = ['edit-birth', 'edit-phone', 'edit-email'].filter(function (id) {
    var msg = editFieldProblem(id);
    var node = document.getElementById(id);
    if (msg) markField(node, true, msg);
    else clearFieldMark(node);
    return !!msg;
  });
  if (bad.length) {
    var firstBad = document.getElementById(bad[0]);
    try { firstBad.focus(); } catch (e0) { /* 무시 */ }
    return;
  }
  var payload = { action: 'updateMyProfile', token: getSavedToken(), fields: fields };
  if (editState.photoData) payload.photoDataUrl = editState.photoData;
  editState.error = '';
  editState.ok = '';
  editState.note = '';
  setEditSaving(true);
  setEditMsg('', '');
  var gaWithPhoto = !!editState.photoData;
  apiPost(payload, function (res) {
    gaTrack('profile_save', { result: (res && res.ok) ? 'ok' : gaCode(res), with_photo: gaWithPhoto });
    if (res && res.ok) {
      setEditSaving(false);
      var oldName = DATA.me.name;
      var oldPhoneDigits = digits(DATA.me.phone);
      if (res.token) saveToken(res.token);
      applyMeUpdate(res.me, oldName, oldPhoneDigits);
      editState.photoData = '';
      editState.ok = '저장했어요';
      editState.note = res.phoneChanged ? '다음 로그인부터 새 뒤 4자리로 로그인해요.' : '';
      rerenderEdit();
      flashEditDone();
      return;
    }
    var err = (res && res.error) || { code: 'ERROR', detail: '저장하지 못했습니다.' };
    if (err.code === 'AUTH_REQUIRED') {
      editState.saving = false;
      saveToken('');
      DATA.me = null;
      DATA.needRelogin = true;
      editState.error = err.detail || '다시 로그인해 주세요.';
      rerenderEdit();
      return;
    }
    setEditSaving(false);
    editState.error = err.detail || '저장하지 못했습니다.';
    setEditMsg('err', editState.error);
  }, function () {
    gaTrack('profile_save', { result: 'network', with_photo: gaWithPhoto });
    setEditSaving(false);
    editState.error = '서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    setEditMsg('err', editState.error);
  });
}
