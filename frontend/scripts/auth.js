/* 로그인 2단계·로그아웃·화면 전환 */
'use strict';

/* ── 화면 전환 / 토큰 보관 ──────────────────── */

// view: 'boot' | 'login' | 'app' | 'error'
function setView(view) {
  var app = view === 'app';
  if (elHdr) elHdr.hidden = !app;
  if (elMain) elMain.hidden = !app;
  if (elLogin) elLogin.hidden = view !== 'login';
  if (elLoad) elLoad.hidden = view !== 'boot';
  if (elState) elState.hidden = view !== 'error';
  if (!app) {
    if (elTop) elTop.classList.remove('on');
    if (elToast) elToast.classList.remove('on');
  }
}

function setLoginError(msg) {
  if (!elLgErr) return;
  if (msg) {
    elLgErr.textContent = msg;
    elLgErr.hidden = false;
  } else {
    elLgErr.textContent = '';
    elLgErr.hidden = true;
  }
}

function setLoggingIn(on) {
  loggingIn = !!on;
  var step2 = loginStep === 2;
  if (elLgBtn) elLgBtn.disabled = !!on;
  if (elLgSpin) elLgSpin.hidden = !(on && !step2);
  if (elLgBtnTxt) elLgBtnTxt.textContent = (on && !step2) ? '확인 중…' : '다음';
  if (elLgLoginBtn) elLgLoginBtn.disabled = !!on;
  if (elLgSpin2) elLgSpin2.hidden = !(on && step2);
  if (elLgLoginTxt) elLgLoginTxt.textContent = (on && step2) ? '확인 중…' : '로그인';
  if (elLgBack) elLgBack.disabled = !!on;
}

// 로그인 화면의 1단계/2단계 전환
function setLoginStep(step, focus) {
  loginStep = step === 2 ? 2 : 1;
  var two = loginStep === 2;
  if (elLgStep1) elLgStep1.hidden = two;
  if (elLgStep2) elLgStep2.hidden = !two;
  if (elLgActs1) elLgActs1.hidden = two;
  if (elLgActs2) elLgActs2.hidden = !two;
  setLoginError('');
  setLoggingIn(false);
  if (focus) {
    setTimeout(function () {
      try {
        if (two) { if (elLgCode) elLgCode.focus(); }
        else if (elLgBirth) elLgBirth.focus();
      } catch (e) { /* 무시 */ }
    }, 60);
  }
}

// 로그인 화면으로 돌아갑니다. (토큰 삭제는 호출하는 쪽에서 먼저 처리)
function showLogin(msg) {
  editPrev = null;
  if (editHistoryPushed || editStateIsEdit()) {
    editHistoryPushed = false;
    editSkipPop++;
    try { history.back(); } catch (e) { editSkipPop = Math.max(0, editSkipPop - 1); }
  }
  resetEditState();
  closeHMenu();
  if (elAdmPass && !elAdmPass.hidden) closeAdminPassModal(true);
  hideAdminModal(false);
  if (admStateIsForm() || admStateIsAdmin()) admPopHistory();
  if (statsState.open) hideStatsModal();
  if (statsStateIsStats()) { statsSkipPop++; try { history.back(); } catch (e) { statsSkipPop = Math.max(0, statsSkipPop - 1); } }
  DATA = null;
  tabs = [];
  state.tab = '';
  state.q = '';
  state.secFilter = '';
  state.secExpanded = false;
  elBody.innerHTML = '';
  elFoot.innerHTML = '';
  elFoot.hidden = true;
  elTabs.innerHTML = '';
  elState.innerHTML = '';
  elCount.textContent = '—';
  elTabLabel.textContent = '2026 대원·단원 수첩';
  elHdr.classList.remove('searching');
  elHdr.classList.remove('scrolled');
  elHdr.classList.remove('hdr-hidden');
  if (elLgName) elLgName.value = '';
  if (elLgLast4) elLgLast4.value = '';
  if (elLgBirth) elLgBirth.value = '';
  if (elLgCode) elLgCode.value = '';
  step1Auth = { token: '', name: '', last4: '', birth: '' };
  setLoginStep(1, false);
  setLoginError(msg || '');
  setView('login');
  window.scrollTo(0, 0);
}

function enterApp(res) {
  DATA = res;
  gaSetUser(DATA);
  resetEditState();
  if (!DATA.worshipReactions) DATA.worshipReactions = {};
  indexMembers(DATA);
  indexWorships(DATA);
  tabs = buildTabs(DATA);
  state.tab = tabs.length ? tabs[0].key : '';
  state.q = '';
  state.secFilter = '';
  state.secExpanded = false;
  state.wFilter = 'all';
  state.wLimit = WORSHIP_PAGE;
  elQ.value = '';
  elQC.hidden = true;
  elState.innerHTML = '';
  elHdr.classList.remove('searching');
  elHdr.classList.remove('scrolled');
  elHdr.classList.remove('hdr-hidden');
  setLoginError('');
  setView('app');
  render();
  if (state.tab) trackTabView(state.tab, currentTabLabel());
  showHdr();
  window.scrollTo(0, 0);
}

function logout() {
  gaTrack('logout', {});
  saveToken('');
  showLogin('');
  setTimeout(function () { try { elLgName.focus(); } catch (e) { /* 무시 */ } }, 60);
}

// 로그인 1·2단계 공통 오류 문구 (AUTH_* 만 안내 문구로 돌려줍니다)
function loginErrorMessage(res) {
  var err = (res && res.error) || { code: 'ERROR' };
  if (err.code !== 'AUTH_LOCKED' && err.code !== 'AUTH_FAILED' && err.code !== 'AUTH_INVALID_INPUT') return '';
  var msg = err.detail || '입력한 정보가 일치하지 않습니다.';
  if (err.code === 'AUTH_FAILED' && res && typeof res.attemptsLeft === 'number' && res.attemptsLeft > 0) {
    msg += ' (남은 시도 ' + res.attemptsLeft + '회)';
  }
  return msg;
}

function submitLogin(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (loggingIn) return;
  if (loginStep === 2) { submitLoginStep2(); return; }

  var name = String(elLgName.value || '').replace(/^\s+|\s+$/g, '');
  var last4 = digits(elLgLast4.value);
  var birth = digits(elLgBirth.value);

  if (!name) {
    setLoginError('이름을 입력해 주세요.');
    try { elLgName.focus(); } catch (e1) { /* 무시 */ }
    return;
  }
  if (last4.length !== 4) {
    setLoginError('휴대폰 뒤 4자리 숫자를 입력해 주세요.');
    try { elLgLast4.focus(); } catch (e1) { /* 무시 */ }
    return;
  }
  if (birth.length !== 6) {
    setLoginError('생년월일 6자리 숫자를 입력해 주세요.');
    try { elLgBirth.focus(); } catch (e1) { /* 무시 */ }
    return;
  }

  setLoginError('');
  setLoggingIn(true);

  callVerifyStep1(name, last4, birth, function (res) {
    setLoggingIn(false);
    gaTrack('login_step1', {
      result: (res && res.ok && res.step1Token) ? 'ok' : gaCode(res),
      attempts_left: (res && typeof res.attemptsLeft === 'number') ? res.attemptsLeft : null
    });
    if (res && res.ok && res.step1Token) {
      step1Auth = { token: res.step1Token, name: name, last4: last4, birth: birth };
      if (elLgCode) elLgCode.value = '';
      setLoginStep(2, true);
      return;
    }
    var msg = loginErrorMessage(res);
    if (msg) {
      setLoginError(msg);
      try {
        elLgBirth.focus();
        if (elLgBirth.select) elLgBirth.select();
      } catch (e1) { /* 무시 */ }
      return;
    }
    showError((res && res.error) || { code: 'ERROR' });
  }, function (err) {
    setLoggingIn(false);
    gaTrack('login_step1', { result: 'network' });
    setLoginError('서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
  });
}

// 2단계: 성가대 코드 확인 → loginChoir
function submitLoginStep2() {
  var code = String(elLgCode.value || '').replace(/^\s+|\s+$/g, '');
  if (!code) {
    setLoginError('성가대 코드를 입력해 주세요.');
    try { elLgCode.focus(); } catch (e1) { /* 무시 */ }
    return;
  }

  setLoginError('');
  setLoggingIn(true);

  callLogin(step1Auth.name, step1Auth.last4, step1Auth.birth, code, step1Auth.token, function (res) {
    setLoggingIn(false);
    gaTrack('login', {
      method: 'choir_code',
      result: (res && res.ok) ? 'ok' : gaCode(res),
      attempts_left: (res && typeof res.attemptsLeft === 'number') ? res.attemptsLeft : null
    });
    if (res && res.ok) {
      if (res.token) saveToken(res.token);
      step1Auth = { token: '', name: '', last4: '', birth: '' };
      if (elLgCode) elLgCode.value = '';
      enterApp(res);
      return;
    }
    var msg = loginErrorMessage(res);
    if (msg) {
      setLoginError(msg);
      try {
        elLgCode.focus();
        if (elLgCode.select) elLgCode.select();
      } catch (e1) { /* 무시 */ }
      return;
    }
    showError((res && res.error) || { code: 'ERROR' });
  }, function (err) {
    setLoggingIn(false);
    gaTrack('login', { method: 'choir_code', result: 'network' });
    setLoginError('서버와 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
  });
}
