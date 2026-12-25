/* GA4 사용자 패턴 이벤트 — 모든 gtag 호출은 이 파일의 gaTrack()/gaSetUser() 를 거칩니다.
 * ----------------------------------------------------------------
 * 개인정보 차단 원칙 (저장소 공개 · 단원 명부):
 *  · 단원 이름·전화번호·생년월일·주소·검색어·입력값·토큰은 절대 보내지 않습니다.
 *  · 허용 목록(GA_EVENTS / GA_PARAMS)에 없는 이벤트·항목은 버립니다.
 *  · 문자열은 40자(page_location 은 100자)로 자르고, 숫자가 7자리 이상 이어지면(전화번호 등) 그 값을 버립니다.
 *  · user_id 는 쓰지 않습니다. 사용자 속성은 파트·관리자 여부·표시 방식·앱 버전뿐입니다.
 *  · gtag.js 가 막혀 있거나 오류가 나도 화면 동작에는 영향이 없습니다.
 *  · 주소에 ?ga_debug=1 을 붙이면 GA4 DebugView 로 보내고 콘솔에도 찍습니다.
 */
'use strict';

var GA_EVENTS = {
  page_view: 1, tab_view: 1,
  login_step1: 1, login: 1, auto_login: 1, logout: 1,
  data_load: 1, refresh: 1, app_error: 1,
  search: 1, member_open: 1, contact_click: 1, photo_view: 1, menu_open: 1,
  stats_tab: 1, stats_scope: 1, stats_drill: 1,
  profile_save: 1, photo_select: 1,
  admin_open: 1,
  install_prompt_shown: 1, install_click: 1, install_result: 1, app_installed: 1, pwa_dismiss: 1
};

var GA_PARAMS = {
  page_title: 1, page_location: 1,
  tab_key: 1, tab_label: 1,
  result: 1, error_code: 1, attempts_left: 1,
  method: 1, source: 1, context: 1,
  query_len: 1, result_count: 1,
  kind: 1, scope: 1, item: 1,
  ms: 1, ua_kind: 1, outcome: 1, with_photo: 1
};

var GA_DEBUG = (function () {
  try { return /[?&]ga_debug=1(&|$)/.test(window.location.search); } catch (e) { return false; }
})();

// 이 스크립트의 ?v= 값 = 배포 버전 (sw.js ASSET_VERSION 과 같음)
var GA_APP_VERSION = (function () {
  try {
    var s = document.currentScript && document.currentScript.src;
    var m = s && s.match(/[?&]v=([^&]+)/);
    return m ? m[1] : '';
  } catch (e) { return ''; }
})();

function gaClean_(v, maxLen) {
  if (typeof v === 'number') return isFinite(v) ? Math.round(v) : null;
  if (typeof v === 'boolean') return v ? 'y' : 'n';
  if (v === null || v === undefined) return null;
  var s = String(v).replace(/\s+/g, ' ').trim();
  if (/\d{7,}/.test(s.replace(/[-.\s]/g, ''))) return null;   // 전화번호·생년월일처럼 보이면 버림
  return s.slice(0, maxLen || 40);
}

function gaReady_() {
  return typeof window.gtag === 'function';
}

/** 허용된 이벤트·항목만 GA4 로 보냅니다. */
function gaTrack(name, params) {
  try {
    if (!GA_EVENTS[name]) return;
    var out = {};
    var p = params || {};
    for (var k in p) {
      if (!Object.prototype.hasOwnProperty.call(p, k) || !GA_PARAMS[k]) continue;
      var c = gaClean_(p[k], k === 'page_location' ? 100 : 40);
      if (c !== null && c !== '') out[k] = c;
    }
    if (GA_DEBUG) {
      out.debug_mode = true;
      try { console.debug('[GA]', name, out); } catch (e0) { /* 무시 */ }
    }
    if (gaReady_()) window.gtag('event', name, out);
  } catch (e) { /* 통계 오류가 화면 동작을 막지 않게 합니다 */ }
}

function gaDisplayMode_() {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return 'app';
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return 'app';
    if (window.navigator.standalone === true) return 'app';
  } catch (e) { /* 무시 */ }
  return 'browser';
}

function gaBrowserCtx_() {
  var ua = (navigator && navigator.userAgent) || '';
  if (/KAKAOTALK/i.test(ua)) return 'kakaotalk';
  if (/NAVER/i.test(ua)) return 'naver';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/Line\//i.test(ua)) return 'line';
  if (/FBAN|FBAV/i.test(ua)) return 'facebook';
  return 'normal';
}

/** 사용자 속성: 파트·관리자 여부 (로그인 후), 표시 방식·인앱 여부·앱 버전 (항상) */
function gaSetUser(data) {
  try {
    if (!gaReady_()) return;
    var props = {
      display_mode: gaDisplayMode_(),
      browser_ctx: gaBrowserCtx_(),
      app_version: GA_APP_VERSION || '(unknown)'
    };
    if (data) {
      var me = data.me || null;
      props.part = gaClean_((me && me.part) || '') || '(none)';
      props.is_admin = data.isAdmin === true ? 'y' : 'n';
    }
    window.gtag('set', 'user_properties', props);
  } catch (e) { /* 무시 */ }
}

/** 걸린 시간 측정용 */
function gaNow() {
  try { return (window.performance && performance.now) ? performance.now() : Date.now(); } catch (e) { return Date.now(); }
}

/** 오류 코드를 GA 값으로 (AUTH_FAILED → auth_failed) */
function gaCode(res, fallback) {
  var c = (res && res.error && res.error.code) || fallback || 'error';
  return String(c).toLowerCase();
}

// 첫 화면부터 표시 방식·인앱 여부·버전을 붙입니다.
gaSetUser(null);

// 전화·문자 버튼(카드와 단원 상세 모달 모두): 어떤 버튼인지만 보냅니다. 번호는 보내지 않습니다.
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"], a[href^="sms:"]') : null;
  if (!a) return;
  var href = a.getAttribute('href') || '';
  gaTrack('contact_click', {
    method: href.indexOf('sms:') === 0 ? 'sms' : 'tel',
    context: a.closest('#mm') ? 'modal' : 'card',
    tab_key: (typeof state !== 'undefined' && state) ? state.tab : ''
  });
}, true);
