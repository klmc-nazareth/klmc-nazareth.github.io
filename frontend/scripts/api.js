/* Apps Script JSON API 호출·토큰 보관·데이터 불러오기/새로고침 */
'use strict';

function hasRunner() {
  return !(typeof google === 'undefined' || !google.script || !google.script.run);
}

/* ── 자동 재시도 설정 (읽기 요청만) ───────────────────────────────
 *  동시 접속이 몰릴 때 Apps Script 가 HTTP 429/5xx·과부하 응답·네트워크 오류를 돌려주면
 *  잠시 쉬었다가(지수 백오프 + 랜덤 지터) 다시 보내 스파이크를 흩뜨립니다.
 *   · 재시도 대상: action:'data' 같은 읽기 요청만 (callData → apiSharedRead)
 *   · 쓰기(좋아요·댓글·내 정보 수정·관리자 저장/삭제·로그인)는 중복 실행 위험이 있어 재시도하지 않음
 *   · AUTH_REQUIRED·AUTH_FAILED·AUTH_LOCKED·CODE_REQUIRED·SESSION_EXPIRED 등
 *     비즈니스 오류 응답은 절대 재시도하지 않음 */
var API_RETRY_RANGES = [[500, 1200], [1200, 2500]];   // 재시도 전 대기(ms): 최소~최대 랜덤 지터
var API_MAX_RETRIES = 2;                              // 최대 재시도 횟수 (첫 요청 포함 총 3회)
var API_RETRYABLE_HTTP = { 429: true, 500: true, 502: true, 503: true, 504: true };
var API_RETRYABLE_BODY = /too many scripts|too many simultaneous|simultaneous execution|script[s]? invoked too many times|service invoked too many times|exception:|busy|timed?\s?out|timeout|exceeded maximum execution time|try again|internal error|backend error|overload/i;

function apiJitterDelay(retryIndex) {
  var r = API_RETRY_RANGES[Math.min(retryIndex, API_RETRY_RANGES.length - 1)];
  return Math.round(r[0] + Math.random() * (r[1] - r[0]));
}

function apiSleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/** 응답 본문(텍스트)이 Apps Script 과부하·일시 장애 문구인지 */
function apiRetryableText(text) {
  if (!text) return false;
  var s = String(text);
  if (/for one day|per day|daily limit|daily quota/i.test(s)) return false;   // 하루 한도 초과는 재시도해도 소용없음
  return API_RETRYABLE_BODY.test(s);
}

/** JSON 응답이 재시도할 만한 일시 오류인지 (비즈니스 오류는 false) */
function apiShouldRetryData(data) {
  if (!data || data.ok !== false) return false;
  var err = data.error || {};
  var code = String(err.code || '');
  if (code && code !== 'ERROR') return false;   // AUTH_* · INVALID_INPUT · NOT_FOUND · FORBIDDEN 등은 재시도 금지
  return apiRetryableText(err.detail || '');
}

function apiFetchJson(payload) {
  return fetch(APP_CONFIG.apiExecUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow'
  }).then(function (resp) {
    if (!resp.ok) {
      var httpErr = new Error('HTTP ' + resp.status);
      httpErr.retryable = !!API_RETRYABLE_HTTP[resp.status];
      throw httpErr;
    }
    return resp.text();
  }).then(function (text) {
    var data;
    try { data = JSON.parse(text); }
    catch (e) {
      var parseErr = new Error('서버 응답을 읽지 못했습니다.');
      parseErr.retryable = apiRetryableText(text);
      throw parseErr;
    }
    return data;
  });
}

/**
 * API 호출. retryable=true 인 읽기 요청만 일시 오류에 지수 백오프+지터로 재시도합니다.
 */
function apiRequest(payload, retryable, onSuccess, onFailure) {
  var attempt = 0;

  function handleFailure(err) {
    var flag = (err && typeof err.retryable === 'boolean') ? err.retryable : true;   // 표시가 없는 오류는 네트워크 오류
    if (retryable && flag && attempt < API_MAX_RETRIES) {
      var delay = apiJitterDelay(attempt);
      attempt++;
      return apiSleep(delay).then(attemptCall);
    }
    throw (err || new Error('network error'));
  }

  function attemptCall() {
    return apiFetchJson(payload).then(function (data) {
      if (retryable && attempt < API_MAX_RETRIES && apiShouldRetryData(data)) {
        var busyErr = new Error((data.error && data.error.detail) || '서버가 바쁩니다.');
        busyErr.retryable = true;
        return handleFailure(busyErr);
      }
      return data;
    }, function (err) {
      return handleFailure(err);
    });
  }

  return attemptCall().then(function (data) {
    try { onSuccess(data); } catch (e) { onFailure(e); }
  }, function (err) {
    onFailure(err || new Error('network error'));
  });
}

// Apps Script JSON API 호출 (쓰기·로그인 등 재시도하지 않는 요청).
// Content-Type 을 text/plain 으로 보내면 CORS preflight(OPTIONS) 없이 전달됩니다.
function apiPost(payload, onSuccess, onFailure) {
  return apiRequest(payload, false, onSuccess, onFailure);
}

/* ── 읽기 요청 진행 중 중복 합치기 ────────────────────────────────
 *  같은 읽기 요청(같은 token)이 아직 진행 중이면 새 HTTP 요청을 보내지 않고
 *  같은 결과를 기다리게 합니다. 응답이 오면 즉시 지워서 다음 새로고침은 새로 요청합니다. */
var apiInflightReads = {};

function apiSharedRead(key, payload, onSuccess, onFailure) {
  var slot = apiInflightReads[key];
  if (slot) {
    slot.waiters.push({ ok: onSuccess, fail: onFailure });
    return;
  }
  slot = apiInflightReads[key] = { waiters: [{ ok: onSuccess, fail: onFailure }] };
  function finish(isOk, value) {
    if (apiInflightReads[key] === slot) delete apiInflightReads[key];
    slot.waiters.forEach(function (w) {
      try {
        if (isOk) w.ok(value);
        else w.fail(value);
      } catch (e) {
        setTimeout(function () { throw e; }, 0);
      }
    });
  }
  apiRequest(payload, true, function (data) { finish(true, data); }, function (err) { finish(false, err); });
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
  apiSharedRead('data|' + (token || ''), { action: 'data', token: token }, onSuccess, onFailure);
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
  ptrDone();
}

/* ── 새로고침 (현재 탭·검색어 유지) ─────────────── */
function refresh() {
  if (refreshing) return;
  resetEditState();
  refreshing = true;
  elRefresh.classList.add('on');
  elRefresh.disabled = true;
  var gaT0 = gaNow();
  callData(getSavedToken(), function (res) {
      gaTrack('refresh', { tab_key: state.tab, result: (res && res.ok) ? 'ok' : gaCode(res), ms: gaNow() - gaT0 });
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
      if (keep === 'edit' || keep === 'me') {
        // 내 정보·내 정보 수정 화면에서 새로고침하면 보던 화면을 유지합니다.
        state.tab = keep;
      } else {
        state.tab = found ? keep : (tabs.length ? tabs[0].key : '');
      }
      hideLoading();
      render();
      if (statsState.open) renderStats();
      showHdr();
      toast('새로 불러왔어요');
    }, function (err) {
      gaTrack('refresh', { tab_key: state.tab, result: 'network', ms: gaNow() - gaT0 });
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
  var saved = getSavedToken();
  // 저장된 로그인이 있으면 곧 명단이 나오므로 명단 모양의 뼈대를, 아니면 작은 동그라미만 보여 줍니다.
  if (elLoad) elLoad.classList.toggle('sk', !!saved);
  setView('boot');

  var gaT0 = gaNow();
  callData(saved, function (res) {
      gaTrack('data_load', { source: 'boot', result: (res && res.ok) ? 'ok' : gaCode(res), ms: gaNow() - gaT0 });
      if (saved) gaTrack('auto_login', { result: (res && res.ok) ? 'ok' : gaCode(res) });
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
      gaTrack('data_load', { source: 'boot', result: 'network', ms: gaNow() - gaT0 });
      showError({ code: 'NETWORK', detail: (err && err.message) || '' });
    });
}
