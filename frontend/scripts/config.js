/* 앱 설정(APP_CONFIG)과 브랜드 문구 반영 */
'use strict';

/* ── 앱 설정 (브랜드 · 외부 주소 · 관리자 그룹) ──────────────
 *  화면 문구와 외부 주소는 여기 APP_CONFIG 한 곳에서 바꿉니다.
 *  (<head>의 정적 <title>·OG 메타태그는 카카오톡 크롤러가 JS를 실행하지
 *   않으므로 별도로 유지합니다. GA4 측정 ID도 <head>에 그대로 있습니다.) */
var APP_CONFIG = {
  apiExecUrl: 'https://script.google.com/macros/s/AKfycbz4jSI1bgp010MRYnakVWLo5XJxZ4jFa8Ro5iz77ZuuEHJxbkjY5fCqYucXccw0jC0X/exec',
  siteUrl: 'https://klmc-nazareth.github.io/',
  churchName: '광림교회',
  choirName: '나사렛성가대',
  choirEngName: 'KLMC · NAZARETH CHOIR',
  appTitle: '광림교회 나사렛성가대 수첩',
  sharePrefix: '[광림교회 나사렛성가대]',
  historyTitle: '나사렛성가대 연혁',
  historySub: '광림교회 나사렛성가대 · 나사렛오케스트라',
  rulesTitle: '나사렛성가대 규범',
  rulesSubDefault: '광림교회 나사렛성가대 · 나사렛오케스트라',
  // 기능 켜기/끄기. 끈 기능은 코드는 그대로 두고 화면에서만 숨깁니다. 다시 쓰려면 true로 바꿉니다.
  features: {
    worshipTab: false,  // 상단 '찬양·공지' 탭 (2026-12 사용하지 않아 숨김)
    worshipAdmin: false // 관리자 페이지 '찬양·공지 관리' 서브탭 (2026-12 사용하지 않아 숨김)
  },
  adminGroups: ['임원', '상임위원', '전공자위원', '운영위원', '소프라노1', '소프라노2', '엘토1', '엘토2', '테너1', '테너2', '베이스1', '베이스2', '오케스트라 임원', '오케스트라']
};

// 브랜드 문구·로고는 APP_CONFIG 한 곳에서 화면에 반영합니다. (초기 HTML 문구는 JS 미실행 대비 폴백)
function applyBrandConfig() {
  var cfg = APP_CONFIG;
  var h1 = document.querySelector('#hdr .hd-brand h1');
  if (h1) h1.textContent = cfg.churchName + ' ' + cfg.choirName;
  ['.lg-eyebrow', '.hd-eyebrow'].forEach(function (sel) {
    var el = document.querySelector(sel);
    if (el) el.textContent = cfg.choirEngName;
  });
  var lgTitle = document.getElementById('lg-title');
  if (lgTitle) lgTitle.textContent = cfg.appTitle;
  var logo = document.querySelector('#login .lg-foot img');
  if (logo) { logo.src = cfg.siteUrl + 'assets/klmc-logo.png'; logo.alt = cfg.churchName; }
}

// 기능 플래그 확인 (APP_CONFIG.features 에 없는 값은 꺼진 것으로 봅니다)
function featureOn(name) {
  return !!(APP_CONFIG.features && APP_CONFIG.features[name]);
}
