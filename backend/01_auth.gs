/** 2단계 로그인, 세션 토큰 발급·검증, 실패 잠금, 세션버전 */

/* ==================================================================
 *  자체 인증 (이름 + 휴대폰 뒤 4자리)
 * ================================================================== */

/**
 * 인증 입력 오류 객체 (AUTH_INVALID_INPUT)
 */
function authInvalidInput_(detail) {
  return { ok: false, error: { code: 'AUTH_INVALID_INPUT', detail: detail } };
}

/** 1·2단계가 함께 쓰는 실패 잠금 상태를 읽습니다. (이름별 + 접속자별) */
function authFailState_(cleanName) {
  const cache = CacheService.getScriptCache();
  const nameKey = failKeyName_(cleanName);
  const actor = actorKey_();
  const actorKey = actor ? 'choir_fail_actor_' + actor : '';
  const nameFails = Number(cache.get(nameKey) || 0);
  const actorFails = actorKey ? Number(cache.get(actorKey) || 0) : 0;
  return {
    cache: cache,
    nameKey: nameKey,
    actorKey: actorKey,
    nameFails: nameFails,
    actorFails: actorFails,
    locked: nameFails >= AUTH_MAX_FAILS || (!!actorKey && actorFails >= AUTH_MAX_FAILS)
  };
}

/** 실패 횟수를 1 올립니다. 한도에 닿으면 { locked:true, attemptsLeft:0 }. */
function recordAuthFail_(st) {
  const n = st.nameFails + 1;
  const a = st.actorFails + 1;
  st.cache.put(st.nameKey, String(n), AUTH_LOCK_SECONDS);
  if (st.actorKey) st.cache.put(st.actorKey, String(a), AUTH_LOCK_SECONDS);
  const used = Math.max(n, st.actorKey ? a : n);
  if (used >= AUTH_MAX_FAILS) return { locked: true, attemptsLeft: 0 };
  return { locked: false, attemptsLeft: AUTH_MAX_FAILS - used };
}

/** 성공하면 실패 기록을 지웁니다. */
function clearAuthFails_(st) {
  st.cache.remove(st.nameKey);
  if (st.actorKey) st.cache.remove(st.actorKey);
}

/**
 * 관리자 탭 F1:G10 의 설정값을 읽습니다. (기존 A~D 관리자 목록과 분리된 영역)
 *  · F2:G2 '성가대코드' — 2단계 로그인 코드
 *  · F3:G3 '세션버전'  — 세션 토큰 서명에 들어가는 값. 없으면 '1'
 * @return {{choirCode:string, sessionVer:string}}
 */
function readAuthSettings_(ss) {
  const out = { choirCode: '', sessionVer: AUTH_DEFAULT_SESSION_VER };
  if (!ss) return out;
  let sh = null;
  try { sh = ss.getSheetByName(ADMIN_SHEET); } catch (e) { sh = null; }
  if (!sh) return out;
  let values = [];
  try {
    values = sh.getRange(1, ADMIN_SETTINGS_COL, ADMIN_SETTINGS_ROWS, 2).getValues();
  } catch (e1) { return out; }
  for (let i = 1; i < values.length; i++) {   // 1행은 머리글(F1:G1)
    const key = text_(values[i][0]).trim();
    if (!key) continue;
    const val = text_(values[i][1]).trim();
    if (key === ADMIN_SETTING_CHOIR_CODE) out.choirCode = val;
    else if (key === ADMIN_SETTING_SESSION_VER) out.sessionVer = val || AUTH_DEFAULT_SESSION_VER;
  }
  return out;
}

/**
 * 1단계 통과 토큰 서명: 'choir-step1' + name + key + exp 를 HMAC-SHA256 으로 서명합니다.
 * 정식 세션 토큰 서명과 입력이 섞이지 않도록 별도 문구를 붙입니다.
 */
function signStep1_(name, key, exp) {
  const payload = 'choir-step1\n' + name + '\n' + key + '\n' + exp;
  const bytes = Utilities.computeHmacSha256Signature(
    Utilities.newBlob(payload).getBytes(),
    Utilities.newBlob(authSecret_()).getBytes());
  return Utilities.base64EncodeWebSafe(bytes);
}

/** 1단계 통과 토큰 { step1:true, name, key, exp, sig } 를 만듭니다. (AUTH_STEP1_SECONDS = 10분) */
function createStep1Token_(name, key) {
  const exp = Date.now() + AUTH_STEP1_SECONDS * 1000;
  const safeKey = String(key || '').replace(/[^0-9]/g, '');
  const body = { step1: true, name: name, key: safeKey, exp: exp, sig: signStep1_(name, safeKey, exp) };
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify(body)).getBytes());
}

/** 1단계 통과 토큰을 검증해 { name, key } 를 돌려줍니다. 만료·변조·형식 오류면 null. */
function verifyStep1Token_(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const json = Utilities.newBlob(Utilities.base64DecodeWebSafe(token)).getDataAsString('UTF-8');
    const body = JSON.parse(json);
    if (!body || body.step1 !== true) return null;
    if (typeof body.name !== 'string' || !body.name) return null;
    if (typeof body.exp !== 'number' || !isFinite(body.exp)) return null;
    if (Date.now() > body.exp) return null;
    if (typeof body.sig !== 'string' || !body.sig) return null;
    const key = typeof body.key === 'string' ? body.key.replace(/[^0-9]/g, '') : '';
    if (!key) return null;
    if (signStep1_(body.name, key, body.exp) !== body.sig) return null;
    return { name: body.name, key: key };
  } catch (e) {
    return null;
  }
}

/**
 * 1단계 로그인 확인: 이름 + 휴대폰 뒤 4자리 + 생년월일이 전체_주소록의 활동 단원과 맞으면
 * 짧은 만료시간(10분)의 step1Token 을 돌려줍니다. (2단계 성가대 코드 입력에 사용)
 *  · 생년월일은 정확히 숫자 6자리(YYMMDD)만 허용합니다. (8자리 등은 AUTH_INVALID_INPUT)
 *  · 잘못된 입력은 AUTH_INVALID_INPUT, 불일치는 AUTH_FAILED, 5회 연속 실패 시 AUTH_LOCKED.
 * @param {string} name  단원 이름
 * @param {string|number} last4  휴대폰 번호 뒤 4자리
 * @param {string|number} birth  생년월일 숫자 6자리(YYMMDD)
 * @return {Object} { ok:true, step1Token } 또는 { ok:false, error:{ code, detail } }
 */
function verifyChoirStep1(name, last4, birth) {
  try {
    const cleanName = String(name === null || name === undefined ? '' : name).trim();
    const clean4 = digitsOf_(last4);
    const cleanBirth = digitsOf_(birth);

    if (!cleanName) {
      return authInvalidInput_('이름을 입력해 주세요.');
    }
    if (clean4.length !== 4) {
      return authInvalidInput_('휴대폰 뒤 4자리 숫자를 입력해 주세요.');
    }
    if (cleanBirth.length !== 6) {
      return authInvalidInput_('생년월일 6자리 숫자를 입력해 주세요.');
    }

    const st = authFailState_(cleanName);
    if (st.locked) {
      return { ok: false, error: lockError_() };
    }

    const ss = getSpreadsheet_();
    const found = findActiveMember_(ss, cleanName, clean4, cleanBirth);

    if (!found) {
      const f = recordAuthFail_(st);
      if (f.locked) return { ok: false, error: lockError_() };
      return {
        ok: false,
        error: { code: 'AUTH_FAILED', detail: '이름, 휴대폰 뒤 4자리 또는 생년월일이 일치하지 않습니다.' },
        attemptsLeft: f.attemptsLeft
      };
    }

    clearAuthFails_(st);
    return { ok: true, step1Token: createStep1Token_(found.name, found.key) };
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 2단계 로그인: 1단계 정보(이름·휴대폰 뒤 4자리·생년월일) 또는 유효한 step1Token 으로
 * 활동 단원을 재확인하고, 관리자 시트 F2:G10 의 '성가대코드' 와 choirCode 가 맞을 때만
 * 정식 세션 토큰을 발급합니다.
 *  · 공백/미입력 코드 · 코드 미설정 → AUTH_INVALID_INPUT
 *  · 1단계 불일치 · 코드 불일치 → 실패 카운트 증가(AUTH_MAX_FAILS 회에 10분 잠금) 후 AUTH_FAILED
 *  · 통과 → createToken_(name, key, 세션버전) + buildChoirPayload_
 * @param {string} name
 * @param {string|number} last4
 * @param {string|number} birth
 * @param {string|number} choirCode
 * @param {string} [step1Token]  verifyChoirStep1 이 돌려준 토큰(선택)
 * @return {Object} 수첩 데이터(ok:true) 또는 { ok:false, error:{ code, detail } }
 */
function loginChoir(name, last4, birth, choirCode, step1Token) {
  try {
    const ss = getSpreadsheet_();
    const settings = readAuthSettings_(ss);

    const cleanCode = String(choirCode === null || choirCode === undefined ? '' : choirCode).trim();
    if (!cleanCode) {
      return authInvalidInput_('성가대 코드를 입력해 주세요.');
    }
    if (!settings.choirCode) {
      return authInvalidInput_('성가대 코드가 설정되지 않았습니다. 관리자에게 문의해 주세요.');
    }

    let cleanName = String(name === null || name === undefined ? '' : name).trim();
    let clean4 = digitsOf_(last4);
    let cleanBirth = digitsOf_(birth);

    let s1 = null;
    if (step1Token) {
      s1 = verifyStep1Token_(step1Token);
      if (s1) {
        if (!cleanName) cleanName = s1.name;
        if (!clean4 && s1.key) clean4 = String(s1.key).slice(-4);
      }
    }

    if (!cleanName) {
      return authInvalidInput_('이름을 입력해 주세요.');
    }
    if (clean4.length !== 4) {
      return authInvalidInput_('휴대폰 뒤 4자리 숫자를 입력해 주세요.');
    }
    if (cleanBirth && cleanBirth.length !== 6) {
      return authInvalidInput_('생년월일 6자리 숫자를 입력해 주세요.');
    }
    if (!cleanBirth && !s1) {
      return authInvalidInput_('생년월일 6자리 숫자를 입력해 주세요.');
    }

    const st = authFailState_(cleanName);
    if (st.locked) {
      return { ok: false, error: lockError_() };
    }

    // 1단계 재검증: 입력값이 있으면 findActiveMember_ 로, 유효한 step1Token 만 있으면 토큰의 name+key 로 확인합니다.
    let found = null;
    if (cleanBirth) {
      found = findActiveMember_(ss, cleanName, clean4, cleanBirth);
      if (found && s1 && (s1.name !== found.name || s1.key !== found.key)) found = null;
    } else {
      found = findActiveMemberByKey_(ss, s1.name, s1.key);
    }

    if (!found) {
      const f = recordAuthFail_(st);
      if (f.locked) return { ok: false, error: lockError_() };
      return {
        ok: false,
        error: { code: 'AUTH_FAILED', detail: '이름, 휴대폰 뒤 4자리 또는 생년월일이 일치하지 않습니다.' },
        attemptsLeft: f.attemptsLeft
      };
    }

    // 2단계 성가대 코드 대조 (앞뒤 공백 무시)
    if (cleanCode !== settings.choirCode) {
      const f = recordAuthFail_(st);
      if (f.locked) return { ok: false, error: lockError_() };
      return {
        ok: false,
        error: { code: 'AUTH_FAILED', detail: '성가대 코드가 일치하지 않습니다.' },
        attemptsLeft: f.attemptsLeft
      };
    }

    clearAuthFails_(st);

    const memberName = found.name;
    const token = createToken_(memberName, found.key, settings.sessionVer);
    return buildChoirPayload_(ss, memberName, token, found.key);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/** 잠금 안내 오류 객체 */
function lockError_() {
  const mins = Math.round(AUTH_LOCK_SECONDS / 60);
  return {
    code: 'AUTH_LOCKED',
    detail: '로그인에 ' + AUTH_MAX_FAILS + '회 연속 실패하여 ' + mins + '분간 잠겼습니다. 잠시 후 다시 시도해 주세요.'
  };
}

/** 이름별 실패 횟수를 담을 캐시 키 (공백·특수문자 제거) */
function failKeyName_(name) {
  // 한글 이름이 '?' 로 바뀌지 않도록 UTF-8 바이트를 base64 로 씁니다.
  const enc = Utilities.base64EncodeWebSafe(Utilities.newBlob(name).getBytes()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  return 'choir_fail_name_' + enc;
}

/**
 * 전체 IP 대체용 키. Apps Script 에서는 접속자 IP 를 알 수 없어
 * Session.getTemporaryActiveUserKey() 로 접속자별 키를 만듭니다.
 * (같은 사람이 여러 이름으로 시도하는 것을 막습니다.)
 */
function actorKey_() {
  try {
    const k = Session.getTemporaryActiveUserKey();
    return String(k || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  } catch (e) {
    return '';
  }
}

/** HMAC 서명 비밀값 (없으면 최초 1회 생성해 스크립트 속성에 저장) */
function authSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty(AUTH_SECRET_PROP);
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty(AUTH_SECRET_PROP, secret);
  }
  return secret;
}

/**
 * name + exp + key + ver(세션버전) 를 HMAC-SHA256 으로 서명해 돌려줍니다.
 *  · key : 단원 휴대폰 숫자 (동명이인 식별자, 없으면 빈 문자열)
 *  · ver : 관리자 시트 '세션버전' — 이 값이 바뀌면 예전 토큰은 모두 무효가 됩니다.
 */
function signAuth_(name, exp, key, ver) {
  // 한글 이름이 '?' 로 뭉개지지 않도록 입력과 비밀값을 모두 UTF-8 바이트로 넣습니다.
  const payload = String(name) + '\n' + exp + '\n' + (key ? String(key) : '') + '\n' +
    String(ver === null || ver === undefined ? '' : ver);
  const bytes = Utilities.computeHmacSha256Signature(
    Utilities.newBlob(payload).getBytes(),
    Utilities.newBlob(authSecret_()).getBytes());
  return Utilities.base64EncodeWebSafe(bytes);
}

/**
 * { name, exp, key, ver, sig } 를 base64 로 묶어 세션 토큰을 만듭니다.
 * key = 단원 휴대폰 숫자만 (동명이인 중 본인을 가리키는 식별자).
 * sessionVer 를 생략하면 지금 관리자 시트의 '세션버전'을 읽어 넣습니다.
 */
function createToken_(name, key, sessionVer) {
  let ver = (sessionVer === undefined || sessionVer === null) ? '' : String(sessionVer).trim();
  if (!ver) {
    try { ver = readAuthSettings_(getSpreadsheet_()).sessionVer; } catch (e) { ver = AUTH_DEFAULT_SESSION_VER; }
  }
  const exp = Date.now() + AUTH_TOKEN_DAYS * 24 * 60 * 60 * 1000;
  const safeKey = key ? String(key).replace(/[^0-9]/g, '') : '';
  const body = { name: name, exp: exp, key: safeKey, ver: ver, sig: signAuth_(name, exp, safeKey, ver) };
  // JSON 문자열을 UTF-8 바이트로 바꿔 base64 로 묶습니다.
  // (문자열을 그대로 base64EncodeWebSafe 하면 한글이 '?' 로 깨져서 토큰의 이름이 사라집니다.)
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify(body)).getBytes());
}

/**
 * 토큰을 풀어 서명·만료·세션버전을 확인하고 { name, key, ver } 를 돌려줍니다. 틀리면 null.
 *  · 토큰의 ver 이 지금 관리자 시트의 '세션버전'과 다르면(ver 없는 구버전 토큰 포함) null →
 *    호출부가 AUTH_REQUIRED 로 응답해 강제 로그아웃됩니다.
 *  · 세션버전은 값 하나만 5분 캐시(getSessionVersionCached_)해서 읽습니다.
 *    시트에서 세션버전을 올리면 최대 5분 안에 반영됩니다. (성가대코드·비밀번호는 캐시 안 함)
 */
function verifyToken_(token, ss) {
  if (!token || typeof token !== 'string') return null;
  try {
    const json = Utilities.newBlob(Utilities.base64DecodeWebSafe(token)).getDataAsString('UTF-8');
    const body = JSON.parse(json);
    if (!body || typeof body.name !== 'string' || !body.name) return null;
    if (typeof body.exp !== 'number' || !isFinite(body.exp)) return null;
    if (typeof body.sig !== 'string' || !body.sig) return null;
    if (Date.now() > body.exp) return null;
    const key = typeof body.key === 'string' ? body.key.replace(/[^0-9]/g, '') : '';
    const ver = (typeof body.ver === 'string' || typeof body.ver === 'number') ? String(body.ver).trim() : '';
    if (!ver) return null;   // 세션버전 도입 전 구버전 토큰 → 강제 로그아웃
    const currentVer = getSessionVersionCached_(ss);
    if (!currentVer || ver !== currentVer) return null;
    if (signAuth_(body.name, body.exp, key, ver) !== body.sig) return null;
    return { name: body.name, key: key, ver: ver };
  } catch (e) {
    return null;
  }
}
