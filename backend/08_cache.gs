/**
 * 읽기 응답 캐시 (CacheService.getScriptCache) · 청크 분할 · 세대번호 무효화
 * ------------------------------------------------------------------
 *  · Apps Script CacheService 는 값 하나당 100KB, 키당 250자, 항목 1,000개 한도가 있습니다.
 *    그래서 JSON 이 CACHE_CHUNK_BYTES(80KB, UTF-8)를 넘으면 청크로 나눠
 *    `base_m`(meta) + `base_<id>_0`, `base_<id>_1` … 로 저장하고,
 *    작으면 `base` 키 하나에 그대로 저장합니다. (항목 수 절약)
 *  · 무효화는 도메인별 세대번호(`choir_v1_<domain>_gen`)를 올리는 방식입니다.
 *    캐시 키 이름에 세대번호가 들어가므로, 글자 하나만 올려도 이전 세대 캐시는 즉시 안 보입니다.
 *      - members  : 명단·통계·본인 정보(me)  ← 단원 정보 수정, 관리자 단원 저장·삭제
 *      - worships : 찬양 목록                  ← 관리자 찬양 저장·삭제, 빈 제목 채우기
 *      - reactions: 찬양 좋아요·댓글           ← 좋아요 토글, 댓글 등록·삭제
 *      - content  : 연혁·규범 (앱에서 쓰지 않음 → TTL 만료로 갱신)
 *  · 캐시를 읽거나 쓰지 못해도 오류를 내지 않고 null 을 돌려줘 시트 읽기로 폴백합니다.
 *  · 캐시에 담는 것은 기존 API 가 내려주는 읽기 결과(명단·통계·찬양·반응·연혁·규범·본인 정보)와
 *    아래 두 가지 보안 확인용 값뿐입니다.
 *      - 세션버전 : 관리자 시트 F3:G3 의 값 하나만 별도 키(choir_v1_session_ver)에 5분 캐시
 *      - 활동 단원 이름 목록 : members 세대(5분)에 캐시, 단원 수정·저장·삭제 때 즉시 무효화
 *    관리자 비밀번호·성가대 코드는 절대 담지 않습니다.
 *    (로그인 verifyChoirStep1 · loginChoir 는 기존처럼 시트에서 생년월일·성가대 코드를 직접 읽습니다.)
 *  · ss 인자에 지연 접근 함수(spreadsheetOf_)를 넘길 수 있습니다.
 *    캐시 히트일 때는 함수를 부르지 않아 스프레드시트를 아예 열지 않습니다.
 *  · 반응의 likedByMe 는 보는 사람마다 달라서, 캐시에는 좋아요를 누른 이름 목록(likers)을 담고
 *    응답을 만들 때 viewer 기준으로 likedByMe 를 계산합니다.
 */

/** ss 가 지연 접근 함수면 지금 열어 돌려주고, 이미 스프레드시트 객체면 그대로 돌려줍니다. */
function spreadsheetOf_(ss) {
  return (typeof ss === 'function') ? ss() : ss;
}

/** 도메인 캐시 세대번호 (없으면 0) */
function cacheGen_(domain) {
  try {
    const cache = CacheService.getScriptCache();
    const raw = cache.get(CACHE_KEY_PREFIX + domain + '_gen');
    const n = Number(raw || 0);
    return isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch (e) {
    return 0;
  }
}

/** 도메인 캐시 세대번호를 1 올립니다. (이전 세대 캐시는 즉시 안 보임) */
function cacheBumpGen_(domain) {
  try {
    const cache = CacheService.getScriptCache();
    const key = CACHE_KEY_PREFIX + domain + '_gen';
    const n = Number(cache.get(key) || 0);
    cache.put(key, String((isFinite(n) && n > 0 ? Math.floor(n) : 0) + 1), CACHE_GEN_TTL);
  } catch (e) { /* 캐시를 못 쓰면 TTL 뒤에 자동 반영 */ }
}

/** 단원 명단·통계·본인 정보·활동 단원 이름 캐시 무효화 */
function invalidateMemberCaches_() {
  cacheBumpGen_('members');
}

/** 찬양 목록 캐시 무효화 */
function invalidateWorshipCaches_() {
  cacheBumpGen_('worships');
}

/** 찬양 좋아요·댓글 캐시 무효화 */
function invalidateReactionCaches_() {
  cacheBumpGen_('reactions');
}

/** 문자열의 UTF-8 바이트 길이 */
function utf8ByteLength_(str) {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      const c2 = str.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF) { bytes += 4; i++; }
      else bytes += 3;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * 문자열을 UTF-8 바이트 기준 maxBytes 이하 조각으로 나눕니다.
 * 서로게이트 쌍(이모지 등) 중간은 자르지 않습니다.
 */
function splitUtf8Chunks_(str, maxBytes) {
  const chunks = [];
  if (!str) return [''];
  let start = 0;
  let bytes = 0;
  let i = 0;
  while (i < str.length) {
    const c = str.charCodeAt(i);
    let w;
    let step = 1;
    if (c < 0x80) w = 1;
    else if (c < 0x800) w = 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      const c2 = str.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF) { w = 4; step = 2; }
      else w = 3;
    } else w = 3;

    if (bytes + w > maxBytes && i > start) {
      chunks.push(str.slice(start, i));
      start = i;
      bytes = 0;
    }
    bytes += w;
    i += step;
  }
  chunks.push(str.slice(start));
  return chunks;
}

/** 캐시에서 JSON 값을 읽습니다. 없거나 깨졌거나 오류면 null. */
function cacheGetJson_(name) {
  try {
    const base = CACHE_KEY_PREFIX + name;
    const cache = CacheService.getScriptCache();

    // 1) 작은 값: base 키 하나
    const single = cache.get(base);
    if (single !== undefined && single !== null) {
      try {
        return JSON.parse(single);
      } catch (eSingle) { /* 깨졌으면 청크 쪽을 본다 */ }
    }

    // 2) 큰 값: base_m(meta) + 청크들
    const metaRaw = cache.get(base + '_m');
    if (!metaRaw) return null;
    const meta = JSON.parse(metaRaw);
    if (!meta || !meta.id || !meta.n || meta.n < 1) return null;
    const keys = [];
    for (let i = 0; i < meta.n; i++) keys.push(base + '_' + meta.id + '_' + i);
    const all = cache.getAll(keys);
    if (!all) return null;
    const parts = [];
    for (let j = 0; j < keys.length; j++) {
      const v = all[keys[j]];
      if (v === undefined || v === null) return null;   // 한 조각이라도 없으면 미스 → 시트 폴백
      parts.push(v);
    }
    return JSON.parse(parts.join(''));
  } catch (e) {
    return null;
  }
}

/** JSON 값을 캐시에 씁니다. 성공하면 true. (실패해도 예외를 던지지 않음) */
function cachePutJson_(name, value, ttlSeconds) {
  try {
    const json = JSON.stringify(value);
    if (json === undefined || json === null) return false;
    const ttl = Math.max(1, Math.min(21600, ttlSeconds || 600));
    const base = CACHE_KEY_PREFIX + name;
    const cache = CacheService.getScriptCache();

    if (utf8ByteLength_(json) <= CACHE_CHUNK_BYTES) {
      cache.put(base, json, ttl);
      try { cache.remove(base + '_m'); } catch (eRm) { /* 무시 */ }
      return true;
    }

    const chunks = splitUtf8Chunks_(json, CACHE_CHUNK_BYTES);
    if (chunks.length > 60) return false;   // 비정상적으로 큰 값은 캐시하지 않음
    let id = '';
    try {
      id = Utilities.getUuid().replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
    } catch (eUuid) { id = '' + Date.now(); }
    if (!id) id = '' + Date.now();

    try {
      for (let i = 0; i < chunks.length; i++) {
        if (utf8ByteLength_(chunks[i]) > 100 * 1024) return false;   // 한도 초과 방지
        cache.put(base + '_' + id + '_' + i, chunks[i], ttl);
      }
      cache.put(base + '_m', JSON.stringify({ id: id, n: chunks.length }), ttl);
    } catch (ePut) {
      return false;   // meta 를 못 썼거나 청크 실패 → 다음 요청은 미스로 시트 폴백
    }
    try { cache.remove(base); } catch (eRm2) { /* 무시 */ }
    return true;
  } catch (e) {
    return false;
  }
}

/** 단원 이름+key 를 캐시 키용으로 짧게 해시 (이름·전화번호를 키에 그대로 쓰지 않음) */
function viewerCacheHash_(name, key) {
  try {
    const raw = String(name || '') + '\n' + String(key || '');
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, Utilities.newBlob(raw).getBytes());
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = (bytes[i] + 256) % 256;
      hex += ('0' + b.toString(16)).slice(-2);
    }
    return hex.slice(0, 32);
  } catch (e) {
    return '';
  }
}

/* ==================================================================
 *  인증 확인용 캐시 — 값 하나(세션버전)·활동 단원 이름 목록만
 * ================================================================== */

/**
 * 관리자 시트의 '세션버전' 값만 캐시해서 돌려줍니다. (TTL CACHE_TTL_SESSION_VERSION = 5분)
 *  · 성가대 코드·관리자 비밀번호는 절대 캐시하지 않습니다. — 캐시 키는 choir_v1_session_ver 하나.
 *  · 캐시 미스일 때만 시트를 읽고, ss 가 없으면 그때만 getSpreadsheet_() 로 엽니다.
 *  · 시트를 읽지 못하면 null 을 돌려줘 verifyToken_ 이 토큰을 거부합니다 (기본값으로 통과시키지 않음).
 */
function getSessionVersionCached_(ss) {
  const key = CACHE_KEY_PREFIX + 'session_ver';
  try {
    const hit = CacheService.getScriptCache().get(key);
    if (hit !== null && hit !== undefined && hit !== '') return String(hit);
  } catch (e) { /* 캐시를 못 읽으면 시트에서 읽는다 */ }
  let settings = null;
  try {
    const spreadsheet = spreadsheetOf_(ss) || getSpreadsheet_();
    settings = readAuthSettings_(spreadsheet);
  } catch (e2) {
    return null;
  }
  const ver = (settings && settings.sessionVer) ? String(settings.sessionVer) : AUTH_DEFAULT_SESSION_VER;
  try {
    CacheService.getScriptCache().put(key, ver, CACHE_TTL_SESSION_VERSION);
  } catch (e3) { /* 캐시를 못 쓰면 다음 요청도 시트에서 읽는다 */ }
  return ver;
}

/**
 * 활동 단원 이름 목록 (제적 제외) — members 세대 · 명단과 같은 TTL(5분).
 *  · 단원 추가·수정·삭제(updateMyProfile · adminSaveMember · adminDeleteMember · registerMember) 때
 *    invalidateMemberCaches_() 가 세대번호를 올려 즉시 무효화됩니다.
 */
function readActiveMemberNamesCached_(ss) {
  const key = 'active_names_g' + cacheGen_('members');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const names = readActiveMemberNames_(spreadsheetOf_(ss));
  cachePutJson_(key, names, CACHE_TTL_MEMBERS);
  return names;
}

/** 이름이 지금 활동 중(제적 아님) 단원인지 — hasActiveMember_ 와 같은 매칭 규칙을 캐시로 확인 */
function hasActiveMemberCached_(ss, name) {
  const names = readActiveMemberNamesCached_(ss);
  return Array.isArray(names) && names.indexOf(name) >= 0;
}

/* ==================================================================
 *  도메인별 캐시 래퍼 — 캐시 미스·실패 시 기존 시트 읽기 함수로 폴백
 * ================================================================== */

/** 명단 (readMembers_ 결과) — members 세대 */
function readMembersCached_(ss) {
  const key = 'members_g' + cacheGen_('members');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const members = readMembers_(spreadsheetOf_(ss));
  cachePutJson_(key, members, CACHE_TTL_MEMBERS);
  return members;
}

/** 단원 통계 (buildMemberStats_ 결과) — members 세대 · 기준 연도별 키 (해가 바뀌면 지난해 집계를 쓰지 않음) */
function buildMemberStatsCached_(ss) {
  const key = 'stats_y' + STATS_YEAR + '_g' + cacheGen_('members');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const stats = buildMemberStats_(spreadsheetOf_(ss));
  cachePutJson_(key, stats, CACHE_TTL_MEMBERS);
  return stats;
}

/** 본인 정보 (buildMe_ 결과, null 일 수도 있음) — members 세대 · 사람별 키 */
function buildMeCached_(ss, name, key) {
  const hash = viewerCacheHash_(name, key);
  const cacheName = hash ? ('me_g' + cacheGen_('members') + '_' + hash) : '';
  if (cacheName) {
    const hit = cacheGetJson_(cacheName);
    if (hit !== null && hit !== undefined && hit.has) return hit.v;
  }
  const me = buildMe_(spreadsheetOf_(ss), name, key);
  if (cacheName) cachePutJson_(cacheName, { has: true, v: me }, CACHE_TTL_MEMBERS);
  return me;
}

/** 관리자 여부 (isAdmin_ 결과) — 사람별 키, 5분 TTL (관리자 시트에서 직접 바꾸면 최대 5분 지연)
 *  실제 관리자 기능(adminAuth_)은 매번 관리자 시트를 직접 읽어 비밀번호를 대조합니다. */
function isAdminCached_(ss, name, key) {
  const hash = viewerCacheHash_(name, key);
  const cacheName = hash ? ('adm_' + hash) : '';
  if (cacheName) {
    const hit = cacheGetJson_(cacheName);
    if (hit !== null && hit !== undefined && hit.has) return !!hit.v;
  }
  let v = false;
  try { v = isAdmin_(spreadsheetOf_(ss), { name: name, key: key }); } catch (e) { v = false; }
  if (cacheName) cachePutJson_(cacheName, { has: true, v: v }, CACHE_TTL_MEMBERS);
  return v;
}

/** 찬양 목록 (readWorships_ 결과) — worships 세대 */
function readWorshipsCached_(ss) {
  const key = 'worships_g' + cacheGen_('worships');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const worships = readWorships_(spreadsheetOf_(ss));
  cachePutJson_(key, worships, CACHE_TTL_WORSHIPS);
  return worships;
}

/** 찬양 반응(보는 사람 무관한 기본형): { key: { likeCount, likers:[이름], comments:[...] } } */
function readWorshipReactionsBase_(ss) {
  const out = {};
  const sh = getReactionSheet_(ss, false);
  if (!sh) return out;
  const rows = readReactionRows_(sh);
  const likers = {};
  rows.forEach(function (r) {
    let rec = out[r.key];
    if (!rec) rec = out[r.key] = { likeCount: 0, likers: [], comments: [] };
    if (r.kind === REACTION_KIND_LIKE) {
      if (!likers[r.key]) likers[r.key] = {};
      if (r.name && !likers[r.key][r.name]) {
        likers[r.key][r.name] = true;
        rec.likers.push(r.name);
        rec.likeCount++;
      }
    } else if (r.kind === REACTION_KIND_COMMENT) {
      rec.comments.push({ id: r.id, name: r.name, text: r.text, at: r.at });
    }
  });
  return out;
}

/** 캐시해 둔 반응 기본형에 viewer 기준 likedByMe 를 입혀 기존 응답 모양으로 돌려줍니다. */
function reactionsForViewer_(base, viewerName) {
  const out = {};
  const keys = base ? Object.keys(base) : [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const src = base[k] || {};
    const comments = [];
    const srcComments = src.comments || [];
    for (let j = 0; j < srcComments.length; j++) {
      const c = srcComments[j];
      comments.push({ id: c.id, name: c.name, text: c.text, at: c.at });
    }
    out[k] = {
      likeCount: src.likeCount || 0,
      likedByMe: !!(viewerName && src.likers && src.likers.indexOf(viewerName) >= 0),
      comments: comments
    };
  }
  return out;
}

/** 찬양 반응 (readWorshipReactions_ 결과 모양) — reactions 세대 */
function readWorshipReactionsCached_(ss, viewerName) {
  const key = 'reactions_g' + cacheGen_('reactions');
  let base = cacheGetJson_(key);
  if (base === null || base === undefined) {
    base = readWorshipReactionsBase_(spreadsheetOf_(ss));
    cachePutJson_(key, base, CACHE_TTL_REACTIONS);
  }
  return reactionsForViewer_(base, viewerName);
}

/** 연혁 (readHistory_ 결과) — content 세대 */
function readHistoryCached_(ss) {
  const key = 'history_g' + cacheGen_('content');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const history = readHistory_(spreadsheetOf_(ss));
  cachePutJson_(key, history, CACHE_TTL_CONTENT);
  return history;
}

/** 규범 (readRules_ 결과) — content 세대 */
function readRulesCached_(ss) {
  const key = 'rules_g' + cacheGen_('content');
  const hit = cacheGetJson_(key);
  if (hit !== null && hit !== undefined) return hit;
  const rules = readRules_(spreadsheetOf_(ss));
  cachePutJson_(key, rules, CACHE_TTL_CONTENT);
  return rules;
}
