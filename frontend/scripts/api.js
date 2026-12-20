/* Apps Script JSON API 호출·토큰 보관·데이터 불러오기/새로고침 */
'use strict';

function hasRunner() {
  return !(typeof google === 'undefined' || !google.script || !google.script.run);
}

// Apps Script JSON API 호출.
// Content-Type 을 text/plain 으로 보내면 CORS preflight(OPTIONS) 없이 전달됩니다.
function apiPost(payload, onSuccess, onFailure) {
  fetch(APP_CONFIG.apiExecUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow'
  }).then(function (resp) {
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return resp.text();
  }).then(function (text) {
    var data;
    try { data = JSON.parse(text); }
    catch (e) { throw new Error('서버 응답을 읽지 못했습니다.'); }
    onSuccess(data);
  }).catch(function (err) {
    onFailure(err || new Error('network error'));
  });
}

function callVerifyStep1(name, last4, birth, onSuccess, onFailure) {
  if (hasRunner()) {
    google.script.run
      .withSuccessHandler(onSuccess)
      .withFailureHandler(onFailure)
      .verifyChoirStep1(name, last4, birth);
    return;
  }
  apiPost({ action: 'verifyChoirStep1', name: name, last4: last4, birth: birth }, onSuccess, onFailure);
}

function callLogin(name, last4, birth, choirCode, step1Token, onSuccess, onFailure) {
  if (hasRunner()) {
    google.script.run
      .withSuccessHandler(onSuccess)
      .withFailureHandler(onFailure)
      .loginChoir(name, last4, birth, choirCode, step1Token);
    return;
  }
  apiPost({ action: 'login', name: name, last4: last4, birth: birth, choirCode: choirCode, step1Token: step1Token }, onSuccess, onFailure);
}

function callData(token, onSuccess, onFailure) {
  if (hasRunner()) {
    google.script.run
      .withSuccessHandler(onSuccess)
      .withFailureHandler(onFailure)
      .getChoirData(token);
    return;
  }
  apiPost({ action: 'data', token: token }, onSuccess, onFailure);
}

function readSavedToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}

function saveToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (e) { /* 저장소를 쓸 수 없으면 이번 방문 동안만 유지 */ }
}

function getSavedToken() {
  return readSavedToken();
}

function stopRefreshSpin() {
  refreshing = false;
  elRefresh.classList.remove('on');
  elRefresh.disabled = false;
}

/* ── 새로고침 (현재 탭·검색어 유지) ─────────────── */
function refresh() {
  if (refreshing) return;
  resetEditState();
  refreshing = true;
  elRefresh.classList.add('on');
  elRefresh.disabled = true;
  callData(getSavedToken(), function (res) {
      stopRefreshSpin();
      if (!res || !res.ok) {
        var err = (res && res.error) || { code: 'ERROR' };
        if (err.code === 'AUTH_REQUIRED') {
          saveToken('');
          showLogin(err.detail || '');
          return;
        }
        showError(err);
        return;
      }
      if (res.token) saveToken(res.token);
      DATA = res;
      if (!DATA.worshipReactions) DATA.worshipReactions = {};
      indexMembers(DATA);
      indexWorships(DATA);
      tabs = buildTabs(DATA);
      var keep = state.tab, found = false;
      tabs.forEach(function (t) { if (t.key === keep) found = true; });
      if (keep === 'edit') {
        // 내 정보 수정 화면에서 새로고침하면 수정 화면을 유지합니다.
        state.tab = 'edit';
      } else {
        state.tab = found ? keep : (tabs.length ? tabs[0].key : '');
      }
      hideLoading();
      render();
      if (statsState.open) renderStats();
      showHdr();
      toast('새로 불러왔어요');
    }, function (err) {
      stopRefreshSpin();
      showError({ code: 'NETWORK', detail: (err && err.message) || '' });
    });
}

/* ── 데이터 불러오기 ─────────────────────────── */
function load() {
  elState.innerHTML = '';
  elBody.innerHTML = '';
  elFoot.innerHTML = '';
  elFoot.hidden = true;
  elCount.textContent = '불러오는 중';
  setView('boot');

  var saved = getSavedToken();
  callData(saved, function (res) {
      if (res && res.ok) {
        if (res.token) saveToken(res.token);
        enterApp(res);
        return;
      }
      var err = (res && res.error) || { code: 'ERROR' };
      if (err.code === 'AUTH_REQUIRED') {
        saveToken('');
        showLogin(saved ? (err.detail || '다시 로그인해 주세요.') : '');
        return;
      }
      showError(err);
    }, function (err) {
      showError({ code: 'NETWORK', detail: (err && err.message) || '' });
    });
}
