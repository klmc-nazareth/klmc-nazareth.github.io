/** doGet·doPost 요청 처리, 수첩 응답 조립, 여러 파일이 함께 쓰는 공통 함수 */

/* ==================================================================
 *  웹앱 진입점
 * ================================================================== */

/**
 * GET 진입점.
 *  · /exec?action=ping → { ok: true } JSON (GitHub Pages 프론트가 API 상태를 확인할 때)
 *  · 그 밖의 일반 브라우저 접속 → 기존 Index 화면을 그대로 보여 줍니다.
 *    (Index.html 은 google.script.run 이 있으면 그걸 쓰고, 없으면 /exec JSON API 로 통신합니다.)
 * @param {Object} e 배포 URL 파라미터
 * @return {HtmlOutput|TextOutput}
 */
function doGet(e) {
  const p = (e && e.parameter) ? e.parameter : {};
  if (p.action === 'ping') {
    return jsonOutput_({ ok: true });
  }
  if (p.action === 'verifyChoirStep1') {
    return jsonOutput_(verifyChoirStep1(p.name, p.last4, p.birth));
  }
  if (p.action === 'login') {
    return jsonOutput_(loginChoir(p.name, p.last4, p.birth, p.choirCode, p.step1Token));
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(WEBAPP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/**
 * JSON API 진입점 (GitHub Pages 프론트에서 호출)
 *  · 요청: fetch(API_EXEC_URL, {
 *      method: 'POST',
 *      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
 *      body: JSON.stringify({ action, name, last4, token })
 *    })
 *    처럼 Content-Type 을 text/plain 으로 보내면 CORS preflight(OPTIONS) 없이 전달됩니다.
 *  · action === 'verifyChoirStep1' → verifyChoirStep1(name, last4, birth)
 *  · action === 'login' → loginChoir(name, last4, birth, choirCode, step1Token)
 *  · action === 'data'  → getChoirData(token)
 *  · 예외 → { ok:false, error:{ code:'ERROR', detail:... } }
 * @param {Object} e POST 요청
 * @return {TextOutput} JSON
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    const body = raw ? JSON.parse(raw) : {};
    const action = body && body.action;
    let res;
    if (action === 'verifyChoirStep1') {
      res = verifyChoirStep1(body.name, body.last4, body.birth);
    } else if (action === 'login') {
      res = loginChoir(body.name, body.last4, body.birth, body.choirCode, body.step1Token);
    } else if (action === 'data') {
      res = getChoirData(body.token);
    } else if (action === 'toggleWorshipLike') {
      res = toggleWorshipLike(body.token, body.key);
    } else if (action === 'addWorshipComment') {
      res = addWorshipComment(body.token, body.key, body.text);
    } else if (action === 'deleteWorshipComment') {
      res = deleteWorshipComment(body.token, body.id);
    } else if (action === 'updateMyProfile') {
      res = updateMyProfile(body.token, body.fields, body.photoDataUrl);
    } else if (action === 'updateMyPhoto') {
      res = updateMyProfile(body.token, null, body.photoDataUrl || body.dataUrl);
    } else if (action === 'adminVerify') {
      res = adminVerify(body.token, body.adminPassword);
    } else if (action === 'adminGetAll') {
      res = adminGetAll(body.token, body.adminPassword);
    } else if (action === 'adminSaveMember') {
      res = adminSaveMember(body.token, body.adminPassword, body.rowIndex, body.member, body.photoDataUrl);
    } else if (action === 'adminDeleteMember') {
      res = adminDeleteMember(body.token, body.adminPassword, body.rowIndex, body.name);
    } else if (action === 'adminSaveWorship') {
      res = adminSaveWorship(body.token, body.adminPassword, body.rowIndex, body.worship);
    } else if (action === 'adminDeleteWorship') {
      res = adminDeleteWorship(body.token, body.adminPassword, body.rowIndex, body.date, body.title);
    } else {
      res = { ok: false, error: { code: 'ERROR', detail: '요청을 처리할 수 없습니다.' } };
    }
    return jsonOutput_(res);
  } catch (err) {
    return jsonOutput_({ ok: false, error: { code: 'ERROR', detail: errText_(err) } });
  }
}

/** 객체를 JSON 문자열 응답으로 돌려줍니다. */
function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * 현재 스프레드시트를 돌려줍니다.
 *  · 시트에 붙인 스크립트([확장 프로그램] → [Apps Script])에서는 getActiveSpreadsheet() 가 잡히고,
 *  · script.google.com 에서 새로 만든 독립 스크립트에서는 null 이므로 openById 로 엽니다.
 * 어느 쪽이든 "이 스크립트를 실행하는 사람"의 권한으로 열립니다.
 */
function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(SHEET_ID);
}

/**
 * 이번 실행에서 스프레드시트가 처음 필요할 때 한 번만 엽니다.
 *  · 캐시가 모두 적중하면 이 함수를 부르지 않아 SpreadsheetApp 접근이 0회입니다.
 *  · 08_cache.gs 의 캐시 래퍼들은 ss 자리에 이 함수를 그대로 받아, 캐시 미스 때만 부릅니다.
 */
function lazySpreadsheet_() {
  let opened = null;
  return function () {
    if (!opened) opened = getSpreadsheet_();
    return opened;
  };
}

/**
 * 세션 토큰을 확인하고 수첩 데이터를 돌려줍니다.
 * 토큰이 없거나 서명·만료가 틀리면 AUTH_REQUIRED, 제적으로 바뀐 단원도 차단합니다.
 *  · 세션버전(5분 캐시)·활동 단원 이름 목록(members 세대 5분 캐시)까지 적중하면
 *    스프레드시트를 전혀 읽지 않습니다. 단원 수정·저장·삭제 때는 활동 단원 캐시가 즉시 무효화됩니다.
 * @param {string} token  loginChoir 가 돌려준 토큰
 * @return {Object} 수첩 데이터(ok:true) 또는 { ok:false, error:{ code, detail } }
 */
function getChoirData(token) {
  try {
    const ss = lazySpreadsheet_();
    const auth = verifyToken_(token, ss);
    if (!auth) {
      return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '로그인이 필요합니다.' } };
    }
    const memberName = auth.name;

    // 토큰이 유효해도 지금 활동 중인 단원인지 다시 확인합니다 (중도 제적 시 차단).
    if (!hasActiveMemberCached_(ss, memberName)) {
      return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '활동 중인 단원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.' } };
    }

    return buildChoirPayload_(ss, memberName, token, auth.key || '');
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 수첩 화면에 필요한 모든 데이터를 한 번에 만듭니다. (인증을 통과한 뒤에만 호출)
 * @param {Spreadsheet} ss
 * @param {string} memberName  로그인한 단원 이름
 * @param {string} token  세션 토큰
 * @return {Object}
 */
function buildChoirPayload_(ss, memberName, token, tokenKey) {
  const members = readMembersCached_(ss);
  const warnings = [];
  const key = tokenKey ? String(tokenKey) : '';

  // 본인 정보(수정 탭용 상세). 토큰에 단원 식별자(key = 휴대폰 숫자)가 있는 새 토큰에만 내려보냅니다.
  // 예전 토큰(key 없음)은 동명이인을 가릴 수 없으므로 me 를 null 로 두고 다시 로그인을 안내합니다.
  let me = null;
  if (key) {
    try {
      me = buildMeCached_(ss, memberName, key);
    } catch (e) {
      warnings.push('내 정보를 읽지 못했습니다 (' + errText_(e) + ')');
    }
  }

  let history = { intro: '', items: [] };
  let rules = { meta: '', blocks: [] };
  let worships = [];
  let worshipReactions = {};
  try {
    history = readHistoryCached_(ss);
  } catch (e) {
    warnings.push('나사렛_연혁 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    rules = readRulesCached_(ss);
  } catch (e) {
    warnings.push('나사렛_규범 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    worships = readWorshipsCached_(ss);
  } catch (e) {
    warnings.push('찬양_공지 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    worshipReactions = readWorshipReactionsCached_(ss, memberName);
  } catch (e) {
    warnings.push('찬양_반응 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }

  // 관리자 여부 (비밀번호·관리자 목록은 절대 내려보내지 않고 true/false 만).
  // key 없는 예전 토큰은 동명이인을 가릴 수 없으므로 false 입니다.
  let isAdmin = false;
  if (key) {
    try { isAdmin = isAdminCached_(ss, memberName, key); } catch (e) { isAdmin = false; }
  }

  // 단원 통계 (집계값만 — 생년월일·전화번호 원문은 담지 않습니다).
  // year 는 나이대·입단 연차의 기준 연도(STATS_YEAR)로, 화면이 같은 기준을 쓰도록 함께 내려보냅니다.
  let stats = null;
  try {
    stats = { year: STATS_YEAR, members: buildMemberStatsCached_(ss) };
  } catch (e) {
    warnings.push('단원 통계를 계산하지 못했습니다 (' + errText_(e) + ')');
  }

  // 상단 '총 N명' 은 명부 행 수(members.length)가 아니라 고유 인원 기준으로 보여 줍니다.
  // (임원·파트·운영위원 등 여러 행에 이름이 올라간 같은 사람은 한 명으로 셉니다.)
  // 통계 계산이 실패하면 예전처럼 행 수로 폴백합니다.
  const uniqueTotal = (stats && stats.members && typeof stats.members.total === 'number')
    ? stats.members.total
    : members.length;

  return {
    ok: true,
    token: token,
    viewer: memberName,
    total: uniqueTotal,
    tabs: buildTabs_(members),
    addressMode: ADDRESS_MODE,
    history: history,
    rules: rules,
    worships: worships,
    worshipReactions: worshipReactions,
    me: me,
    needRelogin: !me,
    isAdmin: isAdmin,
    stats: stats,
    warnings: warnings,
    generatedAt: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy년 M월 d일 HH:mm')
  };
}

function pad2_(n) {
  const s = String(n);
  return s.length < 2 ? '0' + s : s;
}

function invalidInput_(detail) {
  return { ok: false, error: { code: 'INVALID_INPUT', detail: detail } };
}

function authRequired_() {
  return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '로그인이 필요합니다.' } };
}

/** 쓰기 잠금을 잡고 fn 을 실행합니다. (대기 ms) */
function withScriptLock_(fn, ms) {
  const lock = LockService.getScriptLock();
  lock.waitLock(ms || REACTION_LOCK_MS);
  try {
    return fn();
  } finally {
    try { lock.releaseLock(); } catch (e) { /* 무시 */ }
  }
}

/* ==================================================================
 *  주소 정리 (개인정보 보호)
 * ================================================================== */

/** 시/도 이름 — 긴 표기부터 검사합니다. */
const ADDRESS_PROVINCES = [
  '서울특별시', '서울시', '서울',
  '부산광역시', '부산시', '부산',
  '대구광역시', '대구시', '대구',
  '인천광역시', '인천시', '인천',
  '광주광역시', '광주시', '광주',
  '대전광역시', '대전시', '대전',
  '울산광역시', '울산시', '울산',
  '세종특별자치시', '세종시', '세종',
  '경기도', '경기',
  '강원특별자치도', '강원도', '강원',
  '충청북도', '충북',
  '충청남도', '충남',
  '전북특별자치도', '전라북도', '전북',
  '전라남도', '전남',
  '경상북도', '경북',
  '경상남도', '경남',
  '제주특별자치도', '제주도', '제주'
];

/** 주소 앞머리에서 시/군/구 한 덩이를 집습니다. (예: "성남시", "강남구", "양평군") */
const RX_ADMIN_AREA = /^([가-힣]+?(?:시|군|구))(?=\s|$|[가-힣])/;

/**
 * 주소를 화면에 내보낼 형태로 정리합니다.
 * @param {*} raw  시트의 주소 칸 값
 * @param {string} mode  'none' | 'district' | 'full'
 * @return {string}
 *   · 'none'     → ''
 *   · 'full'     → 원문
 *   · 'district' → 시/도 + 시/군/구까지만. 예: "서울 서초구", "경기도 성남시 분당구"
 *                  도로명(~로/길), 읍/면/동/리, 번지, 아파트·동호수는 버립니다.
 *                  시/구를 알아낼 수 없는 주소는 상세 주소가 새지 않도록 ''를 돌려줍니다.
 */
function formatAddress_(raw, mode) {
  const original = text_(raw);
  if (!original) return '';
  if (mode === 'full') return original;
  if (mode !== 'district') return '';

  // 1) 공백·구두점 정리, 앞쪽 우편번호(예: "06253 ", "(우)06253 ")는 버림
  let s = original.replace(/\s+/g, ' ').trim();
  s = s.replace(/^(?:\(?우\)?\s*)?\d{5}\s*/, '');
  s = s.replace(/[,.·]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return '';

  // 2) 시/도 찾기 (긴 표기부터). "서울" 이 다른 낱말 앞에 온 경우는 제외합니다.
  let prov = '';
  let rest = '';
  for (let i = 0; i < ADDRESS_PROVINCES.length; i++) {
    const p = ADDRESS_PROVINCES[i];
    if (s.indexOf(p) !== 0) continue;
    const after = s.slice(p.length);
    if (/^(특별시|광역시|특별자치시|특별자치도|시|도)/.test(after)) continue;
    if (after === '' || /^\s/.test(after) || RX_ADMIN_AREA.test(after)) {
      prov = p;
      rest = after.trim();
      break;
    }
  }

  // 3) 시/군/구 한 덩이 (시는 바로 뒤의 구까지: "성남시 분당구")
  let district = '';
  if (prov) {
    const m = rest.match(RX_ADMIN_AREA);
    if (m) {
      district = m[1];
      if (/시$/.test(district)) {
        const m2 = rest.slice(district.length).trim().match(/^([가-힣]+?구)(?=\s|$|[가-힣])/);
        if (m2) district += ' ' + m2[1];
      }
    }
    return district ? prov + ' ' + district : prov;
  }

  // 4) 시/도 없이 시/군/구로 시작하는 주소 (예: "강남구 압구정로 123")
  const m = s.match(RX_ADMIN_AREA);
  if (m) {
    district = m[1];
    if (/시$/.test(district)) {
      const m2 = s.slice(district.length).trim().match(/^([가-힣]+?구)(?=\s|$|[가-힣])/);
      if (m2) district += ' ' + m2[1];
    }
    return district;
  }

  // 5) 주소 형태를 알아보지 못하면 상세 주소가 새지 않게 빈 값
  return '';
}

/* ==================================================================
 *  값 정리 / 오류 안내
 * ================================================================== */

/** 셀 값을 문자열로 정리합니다. (날짜·이미지 수식·빈 칸 처리) */
function text_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, TIMEZONE, 'yyyy-MM-dd');
  if (typeof v === 'object') {
    try {
      if (typeof v.getContentUrl === 'function') return String(v.getContentUrl() || '').trim();
    } catch (e) { /* 무시 */ }
    return '';
  }
  return String(v).trim();
}

/** 사진 칸에서 http(s) 주소만 남깁니다. */
function photoUrl_(v) {
  const s = text_(v);
  if (s.indexOf('http://') === 0 || s.indexOf('https://') === 0) return s;
  return '';
}

function errText_(err) {
  if (!err) return '알 수 없는 오류';
  return String(err.message || err);
}

/**
 * 예외를 화면에 보여 줄 안내 정보로 바꿉니다.
 * code: NO_PERMISSION | NO_SHEET | NO_DATA | ERROR
 */
function describeError_(err) {
  const msg = errText_(err);
  let code = 'ERROR';

  if (/SHEET_MISSING:/.test(msg)) code = 'NO_SHEET';
  else if (/권한|permission|not authorized|access denied|you do not have|forbidden/i.test(msg)) code = 'NO_PERMISSION';

  return { code: code, detail: msg };
}
