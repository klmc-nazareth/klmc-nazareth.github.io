/**
 * 광림교회 나사렛성가대 · 모바일 수첩 (Google Apps Script 웹앱)
 * ------------------------------------------------------------------
 * 데이터는 스프레드시트에서 그대로 관리하고, 단원분들은 이 웹앱으로만 봅니다.
 *   · 전체_주소록  : 단원 명단 (A번호 B그룹 C이름 D직분 E파트 F직책 G생년월일 H입단일
 *                   I휴대폰 J자택전화 K주소 L가족 M이메일 N사진URL O상태 P수정일)
 *                   P열(수정일)은 단원이 웹앱 '수정' 탭에서 내 정보를 저장할 때 자동으로 기록됩니다.
 *   · 나사렛_연혁  : B열에 연혁 (날짜 줄 + 설명 줄)
 *   · 나사렛_규범  : B열에 규범 (제N장 / 제N조 / 본문)
 *   · 찬양_공지    : 찬양·공지 (A날짜 B구분 C찬양제목 D유튜브링크(연습) E공지내용 F실황링크)
 *                   C(찬양제목)를 비워 두고 D(연습) 또는 F(실황)에 유튜브 링크만 넣어도
 *                   서버가 YouTube oEmbed로 제목을 가져와 채워 줍니다.
 *   · 찬양_반응    : 찬양 좋아요·댓글 (A키 B종류 C이름 D내용 E시각 FID)
 *                   탭이 없으면 첫 쓰기 때 자동으로 만들고, 읽을 때 없으면 빈 반응으로 처리합니다.
 *   · 관리자       : 관리자 (A이름 B휴대폰(선택) C비밀번호 D비고)
 *                   웹앱 관리자 페이지에서 쓰는 명단으로, 일반 응답에는 절대 내려보내지 않습니다.
 * 시트 값을 고치면 웹앱을 새로고침했을 때 바로 반영됩니다.
 *
 * [인증 방식] (2단계 자체 인증)
 *  · 구글 계정 권한 대신 자체 인증 2단계를 씁니다.
 *      1단계: 이름 + 휴대폰 뒤 4자리 + 생년월일(6자리 YYMMDD 또는 8자리 YYYYMMDD) → verifyChoirStep1
 *             통과하면 10분 유효한 step1Token 을 돌려줍니다.
 *      2단계: 성가대 코드 (관리자 시트 F1:G10 의 '성가대코드') → loginChoir
 *  · 로그인 전에는 명단·연혁·규범 어떤 데이터도 내려보내지 않습니다.
 *  · 잘못된 입력이 AUTH_MAX_FAILS 회 연속되면 AUTH_LOCK_SECONDS 동안 잠깁니다. (1·2단계 공유)
 *  · 성공하면 서명된 세션 토큰을 돌려주고, 이후 getChoirData(token) 로만 데이터를 엽니다.
 *  · 세션 토큰 서명에 관리자 시트의 '세션버전'(기본 '1')이 들어갑니다.
 *    시트의 세션버전 숫자만 올리면(예: 1 → 2) 예전 토큰이 모두 즉시 무효(AUTH_REQUIRED)되어
 *    전원 강제 로그아웃됩니다.
 *  · 관리자 시트 설정 영역 F1:G3 (기존 A~D 관리자 목록과 분리):
 *      F1:G1 머리글(설정항목/값) · F2:G2 '성가대코드' · F3:G3 '세션버전'
 *
 * [구조]
 *  · 화면(프론트): https://klmc-nazareth.github.io/ (GitHub Pages, index.html)
 *  · 데이터(API)  : 이 Apps Script 웹앱의 doGet/doPost(e) JSON API
 *      - action:'verifyChoirStep1' → verifyChoirStep1(name, last4, birth)
 *      - action:'login' → loginChoir(name, last4, birth, choirCode, step1Token)
 *      - action:'data'  → getChoirData(token)
 *      - action:'toggleWorshipLike'    → 찬양 좋아요 토글
 *      - action:'addWorshipComment'    → 찬양 댓글 등록
 *      - action:'deleteWorshipComment' → 본인 찬양 댓글 삭제
 *      - action:'updateMyProfile' → 본인 정보(생년월일·휴대폰·자택전화·주소·이메일·가족·사진) 수정
 *      - action:'updateMyPhoto'   → 본인 사진만 수정 (updateMyProfile 의 별칭)
 *      - doGet ?action=ping → { ok:true }
 *    구글 회색 경고 배너 없이 고정 도메인에서 열리고, localStorage 토큰이 유지됩니다.
 *
 * [넣는 방법]
 *  1) 모바일 크롬에서 script.google.com → 프로젝트 → 이 파일 내용을 Code.gs 에 붙여넣기
 *     (시트 안 [확장 프로그램] → [Apps Script] 로 열어도 그대로 동작합니다.)
 *  2) 왼쪽 + → HTML 파일 → 이름을 반드시 "Index" 로 만들고 source/Index.html 내용을 붙여넣기
 *     (가벼운 리다이렉트 페이지입니다. /exec 로 직접 들어오면 화면은
 *      https://klmc-nazareth.github.io/ 로 이동합니다. 화면 원본은 루트 index.html 하나뿐입니다.)
 *  3) [배포] → [배포 관리] → 수정 → 버전 "새 버전" → "배포"
 *       · 설명: 나사렛성가대 수첩
 *       · 다음 사용자로 실행: "나" (hanseung0609@gmail.com)
 *       · 액세스 권한: "모든 사용자"
 *  4) 배포 후 나오는 웹 앱 URL은 GitHub Pages(index.html)의 APP_CONFIG.apiExecUrl 과 같아야 합니다.
 *
 * ※ 실행을 "나"로 두면 이 스크립트 소유자의 권한으로 시트를 읽습니다.
 *    그래서 접속한 사람은 구글 로그인 없이도 열 수 있고, 대신 위 자체 인증으로
 *    성가대 단원인지 확인합니다.
 */

/* ==================================================================
 *  설정값
 * ------------------------------------------------------------------
 *  · 이 파일 위쪽 CONFIG_DEFAULTS 가 기본값입니다.
 *  · 값을 바꿀 때는 Apps Script [프로젝트 설정 → 스크립트 속성]에
 *    같은 이름(예: SHEET_ID, ADDRESS_MODE)으로 넣으면 이 파일을 고치지 않고도
 *    그 값이 우선 적용됩니다. (속성이 없거나 비어 있으면 기본값 사용)
 *  · 아래 CONFIG 객체가 최종 설정값이며, 기존 상수명(SHEET_ID 등)은
 *    호환을 위해 CONFIG 값을 그대로 가리키는 별칭으로 남겨 둡니다.
 * ================================================================== */
const CONFIG_DEFAULTS = {
  SHEET_ID: '1jRvnDl1ynt7SMIKi5F3mroFTsqQmw_ExmJy3-rS30NI', // 사본 시트 (원본으로 옮길 때 이 값만 교체)
  WEB_APP_URL: 'https://klmc-nazareth.github.io/',            // GitHub Pages 프론트(화면 원본)
  WEBAPP_TITLE: '광림교회 나사렛성가대 수첩',
  TIMEZONE: 'Asia/Seoul',

  MASTER_SHEET: '전체_주소록',   // 단원 명단
  FORM_SHEET: '단원_관리',       // 신규 등록 입력 폼
  HISTORY_SHEET: '나사렛_연혁',  // 연혁
  RULES_SHEET: '나사렛_규범',    // 규범
  WORSHIP_SHEET: '찬양_공지',    // 찬양·공지 (A날짜 B구분 C찬양제목 D유튜브링크(연습) E공지내용 F실황링크 G곡명 H작곡가 I출처 J원본일자)
  ADMIN_SHEET: '관리자',         // 관리자 (A이름 B휴대폰(선택) C비밀번호 D비고)
  WORSHIP_REACTION_SHEET: '찬양_반응',   // 찬양 좋아요·댓글 (A키 B종류 C이름 D내용 E시각 FID)

  /**
   * 단원 카드에 내려보낼 주소의 수준. (개인정보 보호)
   *   'none'     : 주소를 숨김 (빈 문자열)
   *   'district' : 시/도 + 시/군/구까지만 (예: "서울 서초구") — 도로명·읍면동·번지·동호수는 서버에서 잘라냄
   *   'full'     : 시트에 적힌 주소 원문 그대로
   * 이 값은 서버(Code.gs)에서 적용되므로, 브라우저가 받는 응답에도 상세 주소가 남지 않습니다.
   */
  ADDRESS_MODE: 'district',      // 'none' | 'district' | 'full'

  /* ── 자체 인증(이름 + 휴대폰 뒤 4자리) 설정값 ─────────────────────── */
  AUTH_MAX_FAILS: 5,             // 연속 실패 허용 횟수
  AUTH_LOCK_SECONDS: 600,        // AUTH_MAX_FAILS 회 실패 시 잠금 시간(초) — 600 = 10분
  AUTH_TOKEN_DAYS: 30,           // 로그인 세션 토큰 유효 기간(일)

  PROFILE_PHOTO_FOLDER: '성가대_단원_사진',

  /* ── 성가대 통계 (📊 통계 화면) ───────────────────────────────────
   * 생년월일 등 개인정보 원문은 내려보내지 않고, 집계값만 getChoirData 응답의 stats.members 로 내려보냅니다.
   * 같은 사람이 임원·운영위원·파트 등 여러 행에 있으므로 휴대폰 숫자(없으면 이름+생년월일)로 묶어 고유 인원을 셉니다. */
  STATS_YEAR: 2026               // 연령대·입단 연차 기준 연도
};

/**
 * 스크립트 속성(PropertiesService.getScriptProperties())에 같은 이름의 값이 있으면
 * 우선 적용하고, 없으면 CONFIG_DEFAULTS 기본값을 쓰는 최종 설정 객체를 돌려줍니다.
 */
function getConfig_() {
  const out = {};
  let props = null;
  try { props = PropertiesService.getScriptProperties(); } catch (e) { props = null; }
  Object.keys(CONFIG_DEFAULTS).forEach(function (key) {
    const def = CONFIG_DEFAULTS[key];
    let raw = null;
    if (props) {
      try { raw = props.getProperty(key); } catch (e1) { raw = null; }
    }
    if (raw === null || raw === undefined || raw === '') { out[key] = def; return; }
    if (typeof def === 'number') {
      const num = Number(raw);
      out[key] = isNaN(num) ? def : num;
    } else {
      out[key] = String(raw).trim();
    }
  });
  return out;
}

const CONFIG = getConfig_();

/* ── CONFIG 별칭 (기존 코드·테스트 호환용 — 값은 CONFIG에서 옵니다) ── */
const SHEET_ID = CONFIG.SHEET_ID;
const WEB_APP_URL = CONFIG.WEB_APP_URL;
const WEBAPP_TITLE = CONFIG.WEBAPP_TITLE;
const TIMEZONE = CONFIG.TIMEZONE;
const ADDRESS_MODE = CONFIG.ADDRESS_MODE;
const MASTER_SHEET = CONFIG.MASTER_SHEET;
const FORM_SHEET = CONFIG.FORM_SHEET;
const HISTORY_SHEET = CONFIG.HISTORY_SHEET;
const RULES_SHEET = CONFIG.RULES_SHEET;
const WORSHIP_SHEET = CONFIG.WORSHIP_SHEET;
const ADMIN_SHEET = CONFIG.ADMIN_SHEET;
const WORSHIP_REACTION_SHEET = CONFIG.WORSHIP_REACTION_SHEET;
const AUTH_MAX_FAILS = CONFIG.AUTH_MAX_FAILS;
const AUTH_LOCK_SECONDS = CONFIG.AUTH_LOCK_SECONDS;
const AUTH_TOKEN_DAYS = CONFIG.AUTH_TOKEN_DAYS;
const PROFILE_PHOTO_FOLDER = CONFIG.PROFILE_PHOTO_FOLDER;
const STATS_YEAR = CONFIG.STATS_YEAR;

/* ── 나머지 설정값 (고정) ─────────────────────────────────────────── */
const WORSHIP_COLUMNS = 10;           // 찬양_공지 A~J (G곡명 H작곡가 I출처 J원본일자)
const WORSHIP_TITLE_FALLBACK = '찬양 영상';   // 제목을 가져오지 못했을 때 표시
const YT_TITLE_CACHE_PREFIX = 'choir_yt_title_';
const YT_TITLE_CACHE_SECONDS = 21600;         // 유튜브 제목 캐시 6시간

const ADMIN_COLUMNS = 4;                       // 관리자 A~D
const ADMIN_HEADER = ['이름', '휴대폰(선택)', '비밀번호', '비고'];
const ADMIN_LOCK_MS = 5000;                    // 관리자 쓰기 잠금 대기(ms)
const ADMIN_STATUSES = ['활동', '비활동', '제적', '휴직'];   // 전체_주소록 O열 드롭다운(활동·비활동·제적·휴직)
const ADMIN_MEMBER_LIMITS = {
  group:  { max: 40,  label: '그룹' },
  name:   { max: 40,  label: '이름' },
  duty:   { max: 40,  label: '직분' },
  part:   { max: 30,  label: '파트' },
  pos:    { max: 40,  label: '직책' },
  birth:  { max: 20,  label: '생년월일' },
  joined: { max: 20,  label: '입단일' },
  phone:  { max: 20,  label: '휴대폰' },
  home:   { max: 20,  label: '자택전화' },
  addr:   { max: 200, label: '주소' },
  family: { max: 300, label: '가족' },
  email:  { max: 100, label: '이메일' },
  photo:  { max: 500, label: '사진URL' },
  status: { max: 10,  label: '상태' }
};

const WORSHIP_REACTION_COLUMNS = 6;            // 찬양_반응 A~F
const WORSHIP_REACTION_HEADER = ['키', '종류', '이름', '내용', '시각', 'ID'];
const REACTION_KIND_LIKE = '좋아요';
const REACTION_KIND_COMMENT = '댓글';
const REACTION_KEY_MAX = 400;                  // 찬양 키 길이 상한
const REACTION_TEXT_MAX = 500;                 // 댓글 본문 길이 상한
const REACTION_LOCK_MS = 5000;                 // 쓰기 잠금 대기(ms)

const AUTH_SECRET_PROP = 'CHOIR_AUTH_SECRET';   // HMAC 서명 비밀값을 둘 스크립트 속성 이름
const AUTH_STEP1_SECONDS = 600;                 // 1단계 통과(step1Token) 유효 시간(초) — 600 = 10분
const ADMIN_SETTINGS_COL = 6;                   // 관리자 탭 설정 영역 시작 열(F) — F1:G10
const ADMIN_SETTINGS_ROWS = 10;                 // F1:G10
const ADMIN_SETTING_CHOIR_CODE = '성가대코드';  // F2:G2 — 2단계 로그인 코드
const ADMIN_SETTING_SESSION_VER = '세션버전';   // F3:G3 — 강제 로그아웃용 세션 버전
const AUTH_DEFAULT_SESSION_VER = '1';           // 세션버전이 없을 때 기본값

const FORM_VALUE_COL = 4;             // 입력 칸이 있는 열 (D열)
const MASTER_COLUMNS = 15;            // 전체_주소록 A~O (registerMember 가 쓰는 열 수)
const MASTER_READ_COLUMNS = 16;       // 전체_주소록 A~P (P열 = 수정일)
const EDITED_COL = 16;                // P열: 마지막 수정 시각 (yyyy-MM-dd HH:mm)
const EDITED_HEADER = '수정일';
const PROFILE_PHOTO_COL = 14;         // N열: 사진URL
const PROFILE_PHOTO_MAX_BYTES = 1572864;   // 사진 dataURL 디코드 크기 상한 (1.5MB)
const PROFILE_LOCK_MS = 5000;          // 정보 수정 잠금 대기(ms)

/**
 * 단원 본인이 '수정' 탭에서 고칠 수 있는 항목만 모아 둡니다. (키 → 전체_주소록 열/길이 상한)
 * 이름·그룹·직분·파트·직책·입단일·상태는 여기에 없으므로 요청에 있어도 무시됩니다.
 */
const PROFILE_FIELDS = {
  birth:  { col: 7,  max: 20,  label: '생년월일' },
  phone:  { col: 9,  max: 20,  label: '휴대폰' },
  home:   { col: 10, max: 20,  label: '자택전화' },
  addr:   { col: 11, max: 200, label: '주소' },
  family: { col: 12, max: 300, label: '가족' },
  email:  { col: 13, max: 100, label: '이메일' }
};

const GROUPS = ['임원', '상임위원', '전공자위원', '운영위원',
  '소프라노1', '소프라노2', '앨토1', '앨토2',
  '테너1', '테너2', '베이스1', '베이스2',
  '오케스트라 임원', '오케스트라'];

/* ── 성가대 통계 (📊 통계 화면) ───────────────────────────────────
 * 생년월일 등 개인정보 원문은 내려보내지 않고, 집계값만 getChoirData 응답의 stats.members 로 내려보냅니다.
 * 같은 사람이 임원·운영위원·파트 등 여러 행에 있으므로 휴대폰 숫자(없으면 이름+생년월일)로 묶어 고유 인원을 셉니다. */
// STATS_YEAR 는 위 CONFIG(CONFIG_DEFAULTS.STATS_YEAR)에서 옵니다.
const STATS_VOCAL_SECTIONS = ['소프라노1', '소프라노2', '앨토1', '앨토2', '테너1', '테너2', '베이스1', '베이스2'];
const STATS_SECTIONS = ['소프라노1', '소프라노2', '앨토1', '앨토2', '테너1', '테너2', '베이스1', '베이스2', '오케스트라'];
const STATS_ORCH_GROUPS = ['오케스트라', '오케스트라 임원'];
const STATS_FEMALE_PARTS = ['SOP', 'ALTO'];
const STATS_MALE_PARTS = ['TEN', 'BASS'];
const STATS_STATUS_ORDER = ['활동', '비활동', '제적', '휴직'];
const STATS_AGE_LABELS = ['20대', '30대', '40대', '50대', '60대', '70대 이상'];
const STATS_JOINED_LABELS = ['5년 미만', '5~10년', '10~15년', '15~20년', '20년 이상'];

/** 웹앱 상단 탭 구성. groups 순서대로 섹션이 만들어집니다. */
const WEB_TABS = [
  { key: 'exec', label: '임원', groups: ['임원', '상임위원', '전공자위원', '운영위원'] },
  { key: 'sop', label: '소프라노', groups: ['소프라노1', '소프라노2'] },
  { key: 'alto', label: '앨토', groups: ['앨토1', '앨토2'] },
  { key: 'ten', label: '테너', groups: ['테너1', '테너2'] },
  { key: 'bass', label: '베이스', groups: ['베이스1', '베이스2'] },
  { key: 'orch', label: '오케스트라', groups: ['오케스트라 임원', '오케스트라'] }
];

/** 시트 제목 줄처럼 명단/본문이 아닌 줄 (연혁·규범 파싱에서 건너뜀) */
const SKIP_LINES = ['나사렛성가대 연혁', '나사렛성가대 규범',
  '광림교회 나사렛성가대 · 나사렛오케스트라'];

/**
 * 입력 폼의 각 줄 → 전체_주소록의 열.
 * col 은 전체_주소록의 열 번호(1부터), row 는 단원_관리 탭의 행 번호.
 */
const FIELDS = [
  { row: 4, col: 2, label: '그룹' },
  { row: 5, col: 3, label: '이름' },
  { row: 6, col: 4, label: '직분' },
  { row: 7, col: 5, label: '파트' },
  { row: 8, col: 6, label: '직책' },
  { row: 9, col: 7, label: '생년월일' },
  { row: 10, col: 8, label: '입단일' },
  { row: 11, col: 9, label: '휴대폰' },
  { row: 12, col: 10, label: '자택전화' },
  { row: 13, col: 11, label: '주소' },
  { row: 14, col: 12, label: '가족' },
  { row: 15, col: 13, label: '이메일' },
  { row: 16, col: 14, label: '사진URL' },
  { row: 17, col: 15, label: '상태' }
];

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
 *  · 생년월일은 6자리(YYMMDD) 또는 8자리(YYYYMMDD) 숫자를 허용합니다.
 *  · 잘못된 입력은 AUTH_INVALID_INPUT, 불일치는 AUTH_FAILED, 5회 연속 실패 시 AUTH_LOCKED.
 * @param {string} name  단원 이름
 * @param {string|number} last4  휴대폰 번호 뒤 4자리
 * @param {string|number} birth  생년월일 6자리(YYMMDD) 또는 8자리(YYYYMMDD)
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
    if (cleanBirth.length !== 6 && cleanBirth.length !== 8) {
      return authInvalidInput_('생년월일 6자리 또는 8자리 숫자를 입력해 주세요.');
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
    if (cleanBirth && cleanBirth.length !== 6 && cleanBirth.length !== 8) {
      return authInvalidInput_('생년월일 6자리 또는 8자리 숫자를 입력해 주세요.');
    }
    if (!cleanBirth && !s1) {
      return authInvalidInput_('생년월일 6자리 또는 8자리 숫자를 입력해 주세요.');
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

/**
 * 세션 토큰을 확인하고 수첩 데이터를 돌려줍니다.
 * 토큰이 없거나 서명·만료가 틀리면 AUTH_REQUIRED, 제적으로 바뀐 단원도 차단합니다.
 * @param {string} token  loginChoir 가 돌려준 토큰
 * @return {Object} 수첩 데이터(ok:true) 또는 { ok:false, error:{ code, detail } }
 */
function getChoirData(token) {
  try {
    const auth = verifyToken_(token);
    if (!auth) {
      return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '로그인이 필요합니다.' } };
    }
    const memberName = auth.name;

    const ss = getSpreadsheet_();
    // 토큰이 유효해도 지금 활동 중인 단원인지 다시 확인합니다 (중도 제적 시 즉시 차단).
    if (!hasActiveMember_(ss, memberName)) {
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
  const members = readMembers_(ss);
  const warnings = [];
  const key = tokenKey ? String(tokenKey) : '';

  // 본인 정보(수정 탭용 상세). 토큰에 단원 식별자(key = 휴대폰 숫자)가 있는 새 토큰에만 내려보냅니다.
  // 예전 토큰(key 없음)은 동명이인을 가릴 수 없으므로 me 를 null 로 두고 다시 로그인을 안내합니다.
  let me = null;
  if (key) {
    try {
      me = buildMe_(ss, memberName, key);
    } catch (e) {
      warnings.push('내 정보를 읽지 못했습니다 (' + errText_(e) + ')');
    }
  }

  let history = { intro: '', items: [] };
  let rules = { meta: '', blocks: [] };
  let worships = [];
  let worshipReactions = {};
  try {
    history = readHistory_(ss);
  } catch (e) {
    warnings.push('나사렛_연혁 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    rules = readRules_(ss);
  } catch (e) {
    warnings.push('나사렛_규범 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    worships = readWorships_(ss);
  } catch (e) {
    warnings.push('찬양_공지 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }
  try {
    worshipReactions = readWorshipReactions_(ss, memberName);
  } catch (e) {
    warnings.push('찬양_반응 시트를 읽지 못했습니다 (' + errText_(e) + ')');
  }

  // 관리자 여부 (비밀번호·관리자 목록은 절대 내려보내지 않고 true/false 만).
  // key 없는 예전 토큰은 동명이인을 가릴 수 없으므로 false 입니다.
  let isAdmin = false;
  if (key) {
    try { isAdmin = isAdmin_(ss, { name: memberName, key: key }); } catch (e) { isAdmin = false; }
  }

  // 단원 통계 (집계값만 — 생년월일·전화번호 원문은 담지 않습니다).
  let stats = null;
  try {
    stats = { members: buildMemberStats_(ss) };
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
 *  · 토큰의 ver 이 지금 관리자 시트의 '세션버전'과 다르면(ver 없는 구버전 토큰 포함) 즉시 null →
 *    호출부가 AUTH_REQUIRED 로 응답해 강제 로그아웃됩니다.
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
    const currentVer = readAuthSettings_(ss || getSpreadsheet_()).sessionVer;
    if (ver !== currentVer) return null;
    if (signAuth_(body.name, body.exp, key, ver) !== body.sig) return null;
    return { name: body.name, key: key, ver: ver };
  } catch (e) {
    return null;
  }
}

/** 전체_주소록 2행~끝을 A~P(16열)로 읽어 돌려줍니다. */
function readMasterRows_(ss) {
  const sh = ss.getSheetByName(MASTER_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);

  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  return sh.getRange(2, 1, lastRow - 1, MASTER_READ_COLUMNS).getValues();
}

/** 값에서 숫자만 남깁니다. (휴대폰·자택전화 비교용) */
function digitsOf_(v) {
  return text_(v).replace(/[^0-9]/g, '');
}

/** 생년월일 칸 값에서 YYYYMMDD 8자리를 뽑습니다. ("1963-01-25(음)" → "19630125") */
function birthYmd_(v) {
  const s = text_(v);
  const m = s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (m) {
    const mm = Number(m[2]), dd = Number(m[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return m[1] + pad2_(mm) + pad2_(dd);
    }
  }
  const d = digitsOf_(v);
  return d.length >= 8 ? d.slice(0, 8) : '';
}

/**
 * 입력한 생년월일이 칸의 생년월일과 맞는지 봅니다.
 *  · 칸 값에서 숫자만 추출한 8자리(YYYYMMDD)와 뒤 6자리(YYMMDD)를 모두 허용합니다.
 */
function birthMatches_(cellValue, inputDigits) {
  const ymd = birthYmd_(cellValue);
  if (!ymd) return false;
  if (inputDigits.length === 8) return inputDigits === ymd;
  if (inputDigits.length === 6) return inputDigits === ymd.slice(2);
  return false;
}

/**
 * 전체_주소록에서 제적되지 않은 단원 중 이름·휴대폰 뒤 4자리·생년월일이 모두 맞는 사람을 찾습니다.
 * @param {string|number} birth  생년월일 6자리(YYMMDD) 또는 8자리(YYYYMMDD)
 * @return {{name:string, key:string}|null} 맞는 단원 이름과 휴대폰 숫자(key), 없으면 null
 */
function findActiveMember_(ss, name, last4, birth) {
  const birthDigits = digitsOf_(birth);
  if (birthDigits.length !== 6 && birthDigits.length !== 8) return null;
  const values = readMasterRows_(ss);
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowName = text_(row[2]);
    const status = text_(row[14]);
    if (!rowName || status === '제적') continue;
    if (rowName !== name) continue;
    const phone = digitsOf_(row[8]);
    if (phone.length < 4) continue;
    if (phone.slice(-4) !== last4) continue;
    if (!birthMatches_(row[6], birthDigits)) continue;
    return { name: rowName, key: phone };
  }
  return null;
}

/** 이름과 휴대폰 전체 숫자(key)가 맞는 활동 단원을 찾습니다. (유효한 step1Token 재검증용) */
function findActiveMemberByKey_(ss, name, key) {
  const want = digitsOf_(key);
  if (!name || !want) return null;
  const values = readMasterRows_(ss);
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowName = text_(row[2]);
    const status = text_(row[14]);
    if (!rowName || status === '제적') continue;
    if (rowName !== name) continue;
    const phone = digitsOf_(row[8]);
    if (phone.length < 4 || phone !== want) continue;
    return { name: rowName, key: phone };
  }
  return null;
}

/** 이름이 현재 '활동 중'(제적 아님) 단원으로 전체_주소록에 있는지 확인합니다. */
function hasActiveMember_(ss, name) {
  const values = readMasterRows_(ss);
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowName = text_(row[2]);
    const status = text_(row[14]);
    if (rowName === name && status !== '제적') return true;
  }
  return false;
}

/**
 * 본인 정보(수정 탭용)를 전체_주소록에서 모읍니다.
 *  · 이름이 같고 휴대폰 숫자가 key 와 같은 활동 행을 모두 합칩니다 (임원·파트 등 중복 행).
 *  · 본인에게만 내려가는 값이라 상세 주소·생년월일·이메일을 그대로 담습니다.
 * @return {Object|null} 맞는 행이 없으면 null
 */
function buildMe_(ss, name, key) {
  const rows = readMasterRows_(ss);
  const mine = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (text_(row[2]) !== name) continue;
    if (text_(row[14]) === '제적') continue;
    if (!key || digitsOf_(row[8]) !== key) continue;
    mine.push(row);
  }
  if (!mine.length) return null;

  function firstText(col) {
    for (let i = 0; i < mine.length; i++) {
      const v = text_(mine[i][col]);
      if (v) return v;
    }
    return '';
  }

  const groups = [];
  mine.forEach(function (row) {
    const g = text_(row[1]);
    if (g && groups.indexOf(g) < 0) groups.push(g);
  });

  let updatedAt = '';
  mine.forEach(function (row) {
    const u = text_(row[15]);
    if (u && u > updatedAt) updatedAt = u;   // 'yyyy-MM-dd HH:mm' 문자열은 사전순이 곧 시간순
  });

  const addrRaw = firstText(10);
  return {
    name: name,
    groups: groups,
    duty: firstText(3),
    part: firstText(4),
    pos: firstText(5),
    birth: firstText(6),
    joined: firstText(7),
    phone: firstText(8),
    home: firstText(9),
    addr: addrRaw,
    addrShort: formatAddress_(addrRaw, ADDRESS_MODE),   // 다른 탭·카드에 보여 줄 시·구 축약 주소
    family: firstText(11),
    email: firstText(12),
    photo: photoUrl_(firstText(13)),
    updatedAt: updatedAt
  };
}

/* ==================================================================
 *  명단 읽기
 * ================================================================== */

/**
 * 전체_주소록에서 제적되지 않은 단원을 읽습니다.
 * @param {Spreadsheet} ss
 * @return {Array<Object>} 단원 목록 (시트 순서 그대로)
 */
function readMembers_(ss) {
  const sh = ss.getSheetByName(MASTER_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);

  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const values = sh.getRange(2, 1, lastRow - 1, MASTER_READ_COLUMNS).getValues();
  const members = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const name = text_(row[2]);
    const status = text_(row[14]);
    const group = text_(row[1]);
    if (!name) continue;              // 이름 없는 빈 줄
    if (status === '제적') continue;  // 제적 단원은 웹앱에서 제외

    members.push({
      name: name,
      group: group,
      duty: text_(row[3]),            // 직분 (장로·권사·집사·성도)
      part: text_(row[4]),            // 파트 (SOP·ALTO·TEN·BASS …)
      pos: text_(row[5]),             // 직책 (대장·총무 …)
      joined: text_(row[7]),          // 입단일 (YYYY-MM-DD 또는 YYYY-MM)
      phone: text_(row[8]),           // 휴대폰
      home: text_(row[9]),            // 자택전화
      addr: formatAddress_(row[10], ADDRESS_MODE), // 주소 (설정에 따라 숨김·축약·표시)
      family: text_(row[11]),         // 가족
      photo: photoUrl_(row[13]),      // 사진 URL
      updatedAt: text_(row[15]),      // 마지막 수정 시각 (P열)
      status: status || '활동'
    });
  }
  return members;
}

/**
 * 단원 목록을 웹앱 탭 구조로 묶습니다.
 * WEB_TABS 에 없는 그룹이 새로 생기면 '기타' 탭으로 모아 보여 줍니다.
 */
function buildTabs_(members) {
  const byGroup = {};
  members.forEach(function (m) {
    const g = m.group || '기타';
    if (!byGroup[g]) byGroup[g] = [];
    byGroup[g].push(m);
  });

  const used = {};
  const tabs = [];

  WEB_TABS.forEach(function (def) {
    const sections = [];
    def.groups.forEach(function (g) {
      used[g] = true;
      if (byGroup[g] && byGroup[g].length) {
        sections.push({ label: g, members: byGroup[g] });
      }
    });
    let count = 0;
    sections.forEach(function (s) { count += s.members.length; });
    tabs.push({ key: def.key, label: def.label, count: count, sections: sections });
  });

  // 정의에 없는 그룹 → '기타'
  const extras = [];
  Object.keys(byGroup).forEach(function (g) {
    if (!used[g] && byGroup[g].length) extras.push({ label: g, members: byGroup[g] });
  });
  if (extras.length) {
    let count = 0;
    extras.forEach(function (s) { count += s.members.length; });
    tabs.push({ key: 'etc', label: '기타', count: count, sections: extras });
  }

  // 빈 탭은 숨깁니다 (연혁·규범 탭은 화면에서 따로 붙임)
  return tabs.filter(function (t) { return t.count > 0; });
}

/* ==================================================================
 *  단원 통계 (📊 통계 화면용 집계값)
 * ================================================================== */

/** 값에서 4자리 연도만 뽑습니다. 없으면 0. */
function statsYearOf_(v) {
  const m = text_(v).match(/(?:19|20)\d{2}/);
  return m ? Number(m[0]) : 0;
}

/**
 * 전체_주소록 A~O 전체(제적 포함)를 사람 단위로 묶어 통계를 만듭니다.
 *  · 같은 사람이 여러 행(임원·운영위원·파트 등)에 있어도 휴대폰 숫자로 하나로 셉니다.
 *  · 휴대폰이 없으면 이름+생년월일로 묶습니다.
 *  · 반환값에는 집계 숫자만 담고 이름·생년월일·전화번호 원문은 넣지 않습니다.
 * @param {Spreadsheet} ss
 * @return {Object} { total, rows, status:{활동,제적,…}, sections:[{key,label,count}], gender:{female,male,orch}, ages:[{label,count}], joined:[{label,count}] }
 */
function buildMemberStats_(ss) {
  const rows = readMasterRows_(ss);   // A~P 16열, 2행~
  const people = {};
  const order = [];
  let rowCount = 0;

  rows.forEach(function (row) {
    const name = text_(row[2]);
    if (!name) return;                       // 이름 없는 빈 줄은 세지 않습니다
    rowCount++;
    const phone = digitsOf_(row[8]);
    const birth = text_(row[6]);
    const key = phone ? ('p:' + phone) : ('n:' + name + '|' + birth);
    if (!people[key]) { people[key] = []; order.push(key); }
    people[key].push(row);
  });

  const statusCounts = {};
  const sectionCounts = {};
  const genderCounts = { female: 0, male: 0, orch: 0 };
  const ageCounts = {};
  const joinedCounts = {};

  STATS_SECTIONS.forEach(function (s) { sectionCounts[s] = 0; });
  STATS_AGE_LABELS.forEach(function (l) { ageCounts[l] = 0; });
  STATS_JOINED_LABELS.forEach(function (l) { joinedCounts[l] = 0; });

  order.forEach(function (key) {
    const mine = people[key];
    const first = mine[0];

    // 1) 상태: 첫 행 대표값 (빈 값은 활동)
    const st = text_(first[14]) || '활동';
    statusCounts[st] = (statusCounts[st] || 0) + 1;

    // 2) 소속 섹션: 보컬 8개 파트(그룹 기준) 중 하나 → 그 파트, 아니면 오케스트라
    let section = '';
    for (let i = 0; i < mine.length; i++) {
      const g = text_(mine[i][1]);
      if (STATS_VOCAL_SECTIONS.indexOf(g) >= 0) { section = g; break; }
    }
    if (!section) {
      let orch = false;
      for (let i = 0; i < mine.length; i++) {
        const g = text_(mine[i][1]);
        const part = text_(mine[i][4]);
        if (STATS_ORCH_GROUPS.indexOf(g) >= 0) orch = true;
        if (part && STATS_FEMALE_PARTS.indexOf(part) < 0 && STATS_MALE_PARTS.indexOf(part) < 0) orch = true;
      }
      section = orch ? '오케스트라' : '기타';
    }
    sectionCounts[section] = (sectionCounts[section] || 0) + 1;

    // 3) 남녀 구분: 파트 필드 기준 (SOP·ALTO = 여성부, TEN·BASS = 남성부, 그 외 = 오케스트라)
    let gender = '';
    for (let i = 0; i < mine.length; i++) {
      const part = text_(mine[i][4]);
      if (STATS_FEMALE_PARTS.indexOf(part) >= 0) { gender = 'female'; break; }
      if (STATS_MALE_PARTS.indexOf(part) >= 0) { gender = 'male'; break; }
    }
    if (!gender) gender = 'orch';
    genderCounts[gender]++;

    // 4) 나이대: 첫 생년월일(연도) 기준
    let birthYear = 0;
    for (let i = 0; i < mine.length && !birthYear; i++) birthYear = statsYearOf_(mine[i][6]);
    if (!birthYear) {
      ageCounts['미상'] = (ageCounts['미상'] || 0) + 1;
    } else {
      const age = STATS_YEAR - birthYear;
      let al;
      if (age >= 70) al = '70대 이상';
      else if (age >= 60) al = '60대';
      else if (age >= 50) al = '50대';
      else if (age >= 40) al = '40대';
      else if (age >= 30) al = '30대';
      else if (age >= 20) al = '20대';
      else al = '20대 미만';
      ageCounts[al] = (ageCounts[al] || 0) + 1;
    }

    // 5) 입단 연차: 첫 입단일(연도) 기준
    let joinYear = 0;
    for (let i = 0; i < mine.length && !joinYear; i++) joinYear = statsYearOf_(mine[i][7]);
    if (!joinYear) {
      joinedCounts['미상'] = (joinedCounts['미상'] || 0) + 1;
    } else {
      const yrs = STATS_YEAR - joinYear;
      let jl;
      if (yrs < 5) jl = '5년 미만';
      else if (yrs < 10) jl = '5~10년';
      else if (yrs < 15) jl = '10~15년';
      else if (yrs < 20) jl = '15~20년';
      else jl = '20년 이상';
      joinedCounts[jl] = (joinedCounts[jl] || 0) + 1;
    }
  });

  // 상태: 활동·비활동·제적·휴직 순서, 0인 항목은 빼고, 정의 밖 상태는 뒤에
  const status = {};
  const statusSeen = {};
  STATS_STATUS_ORDER.forEach(function (s) {
    statusSeen[s] = true;
    if (statusCounts[s]) status[s] = statusCounts[s];
  });
  Object.keys(statusCounts).forEach(function (s) {
    if (!statusSeen[s] && statusCounts[s]) status[s] = statusCounts[s];
  });

  // 섹션: 고정 순서(보컬 8 + 오케스트라), 정의 밖(기타)은 있으면 뒤에
  const sections = STATS_SECTIONS.map(function (s) {
    return { key: s, label: s, count: sectionCounts[s] || 0 };
  });
  Object.keys(sectionCounts).forEach(function (s) {
    if (STATS_SECTIONS.indexOf(s) < 0 && sectionCounts[s]) {
      sections.push({ key: s, label: s, count: sectionCounts[s] });
    }
  });

  // 나이대·입단 연차: 기본 항목은 0이어도 유지, 미상·20대 미만은 있을 때만
  const ages = [];
  if (ageCounts['20대 미만']) ages.push({ label: '20대 미만', count: ageCounts['20대 미만'] });
  STATS_AGE_LABELS.forEach(function (l) { ages.push({ label: l, count: ageCounts[l] || 0 }); });
  if (ageCounts['미상']) ages.push({ label: '미상', count: ageCounts['미상'] });

  const joined = STATS_JOINED_LABELS.map(function (l) {
    return { label: l, count: joinedCounts[l] || 0 };
  });
  if (joinedCounts['미상']) joined.push({ label: '미상', count: joinedCounts['미상'] });

  return {
    total: order.length,
    rows: rowCount,
    status: status,
    sections: sections,
    gender: genderCounts,
    ages: ages,
    joined: joined
  };
}

/* ==================================================================
 *  연혁 읽기
 * ================================================================== */

const DATE_LINE = /^(\d{4}[.\-/]\d{1,2}(?:[.\-/]\d{1,2})?)\s*(.*)$/;

/**
 * 나사렛_연혁 B열을 읽어 { intro, items:[{date,text}] } 로 정리합니다.
 * 시트는 "날짜 줄 → 설명 줄"이 반복되는 구조입니다. 날짜가 같은 줄에 함께 적혀 있어도 처리합니다.
 */
function readHistory_(ss) {
  const sh = ss.getSheetByName(HISTORY_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + HISTORY_SHEET);

  const lastRow = sh.getLastRow();
  if (lastRow < 1) return { intro: '', items: [] };

  const rows = sh.getRange(1, 2, lastRow, 1).getValues();
  let intro = '';
  const items = [];
  let started = false;

  for (let i = 0; i < rows.length; i++) {
    const line = text_(rows[i][0]);
    if (!line) continue;
    if (line.charAt(0) === '←') continue;                 // '← 목차' 같은 이동 링크 줄
    if (SKIP_LINES.indexOf(line) >= 0) continue;          // 화면 제목 줄

    const m = line.match(DATE_LINE);
    if (m && !isNaN(Number(m[1].slice(0, 4))) && Number(m[1].slice(0, 4)) >= 1900) {
      started = true;
      items.push({ date: m[1], text: (m[2] || '').trim() });
      continue;
    }

    if (!started) {
      intro = intro ? intro + ' ' + line : line;          // 첫 날짜 앞의 소개 문단
    } else if (items.length) {
      const last = items[items.length - 1];
      last.text = last.text ? last.text + ' ' + line : line;
    }
  }
  return { intro: intro, items: items };
}

/* ==================================================================
 *  규범 읽기
 * ================================================================== */

const RX_CHAPTER = /^제\s*\d+\s*장/;                       // 제1장 총칙
const RX_ARTICLE = /^제\s*\d+\s*조?\s*[\(\[]/;              // 제1조 (명칭) / 제35 (경고) / 제 43조 (…)
const RX_L1 = /^\d+\.\s/;                                  // 1. …
const RX_L2 = /^\d+\)\s*/;                                 // 1) …
const RX_L3 = /^\(\d+\)/;                                  // (1) …
const RX_BULLET = /^[·▪•∙‧]/;                              // · …
const RX_DASH = /^[-–—]\s/;                                // - …

/**
 * 나사렛_규범 B열을 읽어 { meta, blocks:[{k, t}] } 로 정리합니다.
 * k: chapter(장) / article(조) / l1·l2·l3(번호 항목) / bullet(·) / body(본문)
 */
function readRules_(ss) {
  const sh = ss.getSheetByName(RULES_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + RULES_SHEET);

  const lastRow = sh.getLastRow();
  if (lastRow < 1) return { meta: '', blocks: [] };

  const rows = sh.getRange(1, 2, lastRow, 1).getValues();
  const blocks = [];
  let meta = '';

  for (let i = 0; i < rows.length; i++) {
    const line = text_(rows[i][0]);
    if (!line) continue;
    if (line.charAt(0) === '←') continue;
    if (SKIP_LINES.indexOf(line) >= 0) continue;
    if (!meta && line.indexOf('선포') === 0) { meta = line; continue; }  // 선포·개정 이력 줄

    let k = 'body';
    if (RX_CHAPTER.test(line)) k = 'chapter';
    else if (RX_ARTICLE.test(line)) k = 'article';
    else if (RX_L3.test(line)) k = 'l3';
    else if (RX_L2.test(line)) k = 'l2';
    else if (RX_L1.test(line)) k = 'l1';
    else if (RX_BULLET.test(line)) k = 'bullet';
    else if (RX_DASH.test(line)) k = 'bullet';

    blocks.push({ k: k, t: line });
  }
  return { meta: meta, blocks: blocks };
}

/* ==================================================================
 *  찬양·공지 읽기 (찬양_공지 시트)
 *  A: 날짜(YYYY-MM-DD) | B: 구분 | C: 찬양제목 | D: 유튜브링크(연습) | E: 공지내용 | F: 실황링크
 *  · 최신 날짜순(내림차순)으로 정렬하고, 같은 날은 시트 순서를 유지합니다.
 *  · C가 비어 있고 D(연습) 또는 F(실황)에 유튜브 링크가 있으면 YouTube oEmbed로 제목을 가져와
 *    캐시에 담고, 받은 제목을 시트 C칸에도 채워 둡니다. 실패하면 '찬양 영상'.
 * ================================================================== */

/**
 * 찬양_공지 시트를 읽어 [{ date, kind, title, song, composer, source, originDate, url, videoId, liveUrl, liveVideoId, notice }] 로 정리합니다.
 *  · title = C열 원문 그대로
 *  · song/composer/source/originDate = G~J열 (곡명·작곡가·출처·원본일자)
 *  · url/videoId  = D열 유튜브링크(연습 영상)
 *  · liveUrl/liveVideoId = F열 실황링크(예배 실황)
 * @param {Spreadsheet} ss
 * @return {Array<Object>}
 */
function readWorships_(ss) {
  const sh = ss.getSheetByName(WORSHIP_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + WORSHIP_SHEET);

  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const values = sh.getRange(2, 1, lastRow - 1, WORSHIP_COLUMNS).getValues();
  const items = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const date = normalizeWorshipDate_(row[0]);
    const kind = text_(row[1]);
    let title = text_(row[2]);
    const url = normalizeYoutubeUrl_(row[3]);
    const notice = text_(row[4]);
    const liveUrlRaw = row[5];
    const liveUrl = normalizeYoutubeUrl_(liveUrlRaw);
    const liveVideoId = youtubeId_(liveUrlRaw);
    const song = text_(row[6]);
    const composer = text_(row[7]);
    const source = text_(row[8]);
    const originDate = text_(row[9]);
    if (!date && !title && !url && !liveUrl && !song && !composer && !source && !originDate) continue;   // 날짜·제목·영상 링크·곡명 정보가 모두 없는 빈 줄

    const videoId = youtubeId_(url);
    if (!title) {
      const titleVideoId = videoId || liveVideoId;   // 연습 영상이 없으면 실황으로 제목 조회
      if (titleVideoId) {
        title = youtubeTitle_(titleVideoId);   // 캐시 → oEmbed
        if (title) {
          writeWorshipTitle_(sh, i + 2, title);  // 시트 C칸이 비어 있으면 채워 둡니다
        } else {
          title = WORSHIP_TITLE_FALLBACK;
        }
      } else if (url || liveUrl) {
        title = WORSHIP_TITLE_FALLBACK;
      }
    }

    items.push({
      date: date,
      kind: kind,
      title: title,
      song: song,
      composer: composer,
      source: source,
      originDate: originDate,
      url: url,
      videoId: videoId,
      liveUrl: liveUrl,
      liveVideoId: liveVideoId,
      notice: notice,
      _order: i
    });
  }

  // 최신 날짜순(내림차순). 같은 날짜는 시트에 적힌 순서 그대로.
  items.sort(function (a, b) {
    const da = a.date || '';
    const db = b.date || '';
    if (da !== db) return da < db ? 1 : -1;
    return a._order - b._order;
  });
  items.forEach(function (it) { delete it._order; });
  return items;
}

/** 날짜 칸을 YYYY-MM-DD 문자열로 맞춥니다. (Date 객체·2026.12.20 같은 표기도 허용) */
function normalizeWorshipDate_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, TIMEZONE, 'yyyy-MM-dd');
  }
  const s = text_(v);
  if (!s) return '';
  const m = s.match(/^(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
  if (m) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);
  return s;
}

function pad2_(n) {
  const s = String(n);
  return s.length < 2 ? '0' + s : s;
}

/** 유튜브 링크 칸을 정리합니다. 링크만 있거나 영상 ID만 있어도 통하게 맞춥니다. */
function normalizeYoutubeUrl_(v) {
  const s = text_(v);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return 'https://youtu.be/' + s;   // 영상 ID만 적은 경우
  if (/^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(s)) return 'https://' + s;
  return s;
}

/**
 * 유튜브 주소에서 11자리 영상 ID를 뽑습니다.
 * youtu.be/ID · youtube.com/watch?v=ID · /shorts/ID · /embed/ID · /live/ID 모두 처리.
 */
function youtubeId_(u) {
  const s = text_(u);
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return '';
}

/** 유튜브 영상 제목: 캐시 → YouTube oEmbed. 못 가져오면 빈 문자열. */
function youtubeTitle_(videoId) {
  if (!videoId) return '';
  const cache = CacheService.getScriptCache();
  const key = YT_TITLE_CACHE_PREFIX + videoId;
  try {
    const hit = cache.get(key);
    if (hit) return hit;
  } catch (e) { /* 캐시를 못 쓰면 oEmbed만 시도 */ }

  const title = fetchYoutubeTitle_(videoId);
  if (title) {
    try { cache.put(key, title, YT_TITLE_CACHE_SECONDS); } catch (e) { /* 무시 */ }
  }
  return title;
}

function fetchYoutubeTitle_(videoId) {
  try {
    const watchUrl = 'https://www.youtube.com/watch?v=' + videoId;
    const oembed = 'https://www.youtube.com/oembed?url=' + encodeURIComponent(watchUrl) + '&format=json';
    const res = UrlFetchApp.fetch(oembed, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return '';
    const data = JSON.parse(res.getContentText());
    return (data && data.title) ? String(data.title).trim() : '';
  } catch (e) {
    return '';
  }
}

/** 비어 있던 찬양제목을 시트 C칸에 적어 둡니다. (못 써도 화면에는 제목이 내려갑니다) */
function writeWorshipTitle_(sh, row, title) {
  try {
    sh.getRange(row, 3).setValue(title);
  } catch (e) { /* 무시 */ }
}

/* ==================================================================
 *  찬양 원문 제목 분리 (곡명·작곡가·출처·원본일자)
 *  찬양_공지 C열(찬양제목) 원문에서 곡명을 나눠 G~J열 값(곡명·작곡가·출처·원본일자)을 만듭니다.
 *  규칙은 work/nasaret_stats/parse_titles.py 를 그대로 옮겼고,
 *  사람이 정리한 예외 11건(WORSHIP_TITLE_EXCEPTIONS)을 포함합니다.
 * ================================================================== */

/** 작곡가로 보지 않는 단어 (parse_titles.py 의 BAD 와 동일) */
const WORSHIP_TITLE_BAD = ['합창', '파트연습', '연습', '찬양', 'Chorus', 'chorus', '어린이', '가정의달', '악보', '찬양대', '성가대', '교회', '주일', '특별'];

/** 원문 제목 → [곡명, 작곡가, 출처, 원본일자] 예외 표 (시트 G~J열 정리 결과 11건) */
const WORSHIP_TITLE_EXCEPTIONS = {
  "[사랑의교회] 빈 들에 마른 풀같이-할렐루야찬양대": ["빈 들에 마른 풀같이", "", "사랑의교회 할렐루야찬양대", ""],
  "나의 찬미 (김기영)- 주일찬양 지구촌교회 주은혜찬양대": ["나의 찬미", "김기영", "지구촌교회 주은혜찬양대", ""],
  "[합창] 송축해 내 영혼(Matt Redman, Arr 서선애) / 주를 찬양할 만가지 이유 악보동영상(Chorus)": ["송축해 내 영혼", "Matt Redman · Arr 서선애", "합창", ""],
  "길을 만드시는 주 (합창) 전체파트 연습": ["길을 만드시는 주", "", "", ""],
  "주 하나님 지으신 모든 세계(이현철) - 나사렛성가대 2019.10.27": ["주 하나님 지으신 모든 세계", "이현철", "나사렛성가대", "2019.10.27"],
  "성령께서 내 맘 속에 ( Holy Spirit is in My Heart ) / Arr. 박지훈  #성령강림주일찬양  #오순절찬양  #성가연습 #성령강림절": ["성령께서 내 맘 속에 (Holy Spirit is in My Heart)", "Arr. 박지훈", "", ""],
  "나의 영혼이 잠잠히_박나리 곡_합창_파트연습": ["나의 영혼이 잠잠히", "박나리", "", ""],
  "어머니의 넓은 사랑 Precious Love, the Love of Mother 이현철 작곡6024합창": ["어머니의 넓은 사랑", "이현철", "", ""],
  "[합창] 어린 아이처럼(임영웅) / As a Child 어린이주일 찬양, 가정의달 찬양, 파트연습": ["어린 아이처럼", "임영웅", "합창", ""],
  "[신의악단] ‘광야를 지나며’ 감독판 풀버전 공개🥹👏🏻": ["광야를 지나며", "", "신의악단", ""],
  "주 하나님 지으신 모든 세계⭐️여의도순복음교회 (제갈수영 편곡)": ["주 하나님 지으신 모든 세계", "제갈수영 편곡", "여의도순복음교회", ""]
};

function worshipLooksPerson_(x) {
  const s = String(x === null || x === undefined ? '' : x).replace(/^\s+|\s+$/g, '');
  if (!s || s.length > 40) return false;
  for (let i = 0; i < WORSHIP_TITLE_BAD.length; i++) {
    if (s.indexOf(WORSHIP_TITLE_BAD[i]) >= 0) return false;
  }
  return true;
}

/** 분리 결과 칸 정리: 연속 공백을 한 칸으로, 앞뒤 공백·끝 쉼표 제거 */
function cleanWorshipParsedField_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/\s+/g, ' ')
    .replace(/^\s+|\s+$/g, '')
    .replace(/\s*,\s*$/, '');
}

/**
 * 찬양 원문 제목(C열)을 곡명·작곡가·출처·원본일자로 나눕니다.
 *  ① 앞 [출처] 추출 ② 끝 YYYY.M.D → 원본일자 ③ '…집 NN. …' → 앨범
 *  ④ 맨 앞 'NN. ' 트랙번호(출처 있으면 앨범='출처 NN') ⑤ 끝 '- 합창'/'파트연습' 등 제거
 *  ⑥ 끝 (작곡가) 또는 - 작곡가 → 작곡가(사람 이름 같을 때만) ⑦ 출처 문자열 결합
 * @param {string} raw
 * @return {{song:string, composer:string, source:string, originDate:string}}
 */
function parseWorshipTitle_(raw) {
  const rawTrim = text_(raw);
  if (Object.prototype.hasOwnProperty.call(WORSHIP_TITLE_EXCEPTIONS, rawTrim)) {
    const ex = WORSHIP_TITLE_EXCEPTIONS[rawTrim];
    return { song: ex[0], composer: ex[1], source: ex[2], originDate: ex[3] };
  }

  let s = rawTrim;
  let source = '';
  let date = '';
  let album = '';

  let m = s.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (m) {
    source = m[1].replace(/^\s+|\s+$/g, '');
    s = m[2].replace(/^\s+|\s+$/g, '');
  }

  m = s.match(/(?:\s*[-–]\s*|\s+)((?:19|20)\d{2})\.\s?(\d{1,2})\.\s?(\d{1,2})\s*$/);
  if (m) {
    date = m[1] + '.' + m[2] + '.' + m[3];
    s = s.slice(0, m.index).replace(/^\s+|\s+$/g, '');
  }

  m = s.match(/^(.+?집)\s*(\d{1,2})\s*[.]\s*(.+)$/);
  if (m) {
    album = m[1] + ' ' + m[2];
    s = m[3].replace(/^\s+|\s+$/g, '');
  } else {
    m = s.match(/^(\d{1,2})\s*[.]\s*(.+)$/);
    if (m && source) {
      album = source + ' ' + m[1];
      s = m[2].replace(/^\s+|\s+$/g, '');
    }
  }

  // 끝의 연주 표시 제거: '- 합창', '_파트연습', ' 전체파트 연습', ' 합창' 등
  s = s.replace(/\s*[-_]\s*(합창|파트연습|전체파트\s*연습)\s*$/, '').replace(/^\s+|\s+$/g, '');
  s = s.replace(/\s+(합창|파트연습)\s*$/, '').replace(/^\s+|\s+$/g, '');

  let composer = '';
  m = s.match(/\(([^()]+)\)\s*$/);
  if (m && worshipLooksPerson_(m[1])) {
    composer = m[1].replace(/^\s+|\s+$/g, '');
    s = s.slice(0, m.index).replace(/^\s+|\s+$/g, '');
  } else {
    m = s.match(/^(.+?)\s*[-–]\s*(.+)$/);
    if (m && worshipLooksPerson_(m[2])) {
      composer = m[2].replace(/^\s+|\s+$/g, '');
      s = m[1].replace(/^\s+|\s+$/g, '');
    }
  }
  s = s.replace(/\s*[-–]\s*$/, '').replace(/^\s+|\s+$/g, '');

  let finalSource;
  if (source && album) finalSource = album.indexOf(source) === 0 ? album : source + ' · ' + album;
  else finalSource = source || album;

  return {
    song: cleanWorshipParsedField_(s),
    composer: cleanWorshipParsedField_(composer),
    source: cleanWorshipParsedField_(finalSource),
    originDate: cleanWorshipParsedField_(date)
  };
}

/* ==================================================================
 *  찬양 좋아요·댓글 (찬양_반응 시트)
 *  A: 키 | B: 종류(좋아요|댓글) | C: 이름 | D: 내용(댓글 본문) | E: 시각 | F: ID(댓글만 c_…)
 *  · 키는 프론트의 worshipKey(w) 를 그대로 씁니다. (v:영상ID 또는 t:날짜|제목)
 *  · 탭이 없으면 첫 쓰기 때 헤더와 함께 자동으로 만들고, 읽을 때 없으면 빈 반응으로 처리합니다.
 * ================================================================== */

/** 시각 표시용 문자열 (예: 2026-12-19 13:45) */
function reactionNow_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
}

/** 시각 칸 값 → 표시용 문자열 (시트가 Date 로 바꿔 둔 경우도 시간까지 살립니다) */
function reactionAtText_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, TIMEZONE, 'yyyy-MM-dd HH:mm');
  }
  return text_(v);
}

function invalidInput_(detail) {
  return { ok: false, error: { code: 'INVALID_INPUT', detail: detail } };
}

function authRequired_() {
  return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '로그인이 필요합니다.' } };
}

/** 찬양_반응 탭을 가져옵니다. create=true 면 없을 때 헤더까지 넣어 새로 만듭니다. */
function getReactionSheet_(ss, create) {
  let sh = ss.getSheetByName(WORSHIP_REACTION_SHEET);
  if (sh) {
    if (create && sh.getLastRow() < 1) writeReactionHeader_(sh);
    return sh;
  }
  if (!create) return null;
  sh = ss.insertSheet(WORSHIP_REACTION_SHEET);
  writeReactionHeader_(sh);
  return sh;
}

/** 새 탭의 1행 헤더와 간단한 서식(굵게·배경·틀 고정·텍스트 서식)을 넣습니다. */
function writeReactionHeader_(sh) {
  try {
    sh.getRange(1, 1, 1, WORSHIP_REACTION_COLUMNS).setValues([WORSHIP_REACTION_HEADER]);
    sh.getRange(1, 1, 1, WORSHIP_REACTION_COLUMNS).setFontWeight('bold');
    sh.getRange(1, 1, 1, WORSHIP_REACTION_COLUMNS).setBackground('#EEF3FA');
    sh.setFrozenRows(1);
    // 키·시각·ID 가 날짜 등으로 자동 변환되지 않도록 텍스트 서식으로 둡니다.
    const maxRows = sh.getMaxRows ? sh.getMaxRows() : 1000;
    if (maxRows > 0) sh.getRange(1, 1, maxRows, WORSHIP_REACTION_COLUMNS).setNumberFormat('@');
  } catch (e) { /* 서식을 못 넣어도 동작에는 지장 없음 */ }
}

/** 다음 빈 줄에 반응 한 줄을 적습니다. */
function appendReactionRow_(sh, values) {
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, WORSHIP_REACTION_COLUMNS).setNumberFormat('@').setValues([values]);
  return row;
}

/**
 * 찬양_반응 탭의 2행부터 읽어 [{row, key, kind, name, text, at, id}] 로 돌려줍니다.
 * row 는 시트의 실제 행 번호(삭제할 때 사용)입니다.
 */
function readReactionRows_(sh) {
  const out = [];
  if (!sh) return out;
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return out;
  const values = sh.getRange(2, 1, lastRow - 1, WORSHIP_REACTION_COLUMNS).getValues();
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const key = text_(row[0]);
    const kind = text_(row[1]);
    if (!key || !kind) continue;
    out.push({
      row: i + 2,
      key: key,
      kind: kind,
      name: text_(row[2]),
      text: text_(row[3]),
      at: reactionAtText_(row[4]),
      id: text_(row[5])
    });
  }
  return out;
}

/**
 * 화면에 내려줄 반응 모음: { [key]: { likeCount, likedByMe, comments:[{id,name,text,at}] } }
 *  · 댓글은 시트 순(오래된 순) 그대로입니다.
 *  · 좋아요는 (키 + 이름) 중복을 세지 않습니다.
 */
function readWorshipReactions_(ss, viewerName) {
  const out = {};
  const sh = getReactionSheet_(ss, false);
  if (!sh) return out;
  const rows = readReactionRows_(sh);
  const likers = {};
  rows.forEach(function (r) {
    let rec = out[r.key];
    if (!rec) rec = out[r.key] = { likeCount: 0, likedByMe: false, comments: [] };
    if (r.kind === REACTION_KIND_LIKE) {
      if (!likers[r.key]) likers[r.key] = {};
      if (r.name && !likers[r.key][r.name]) {
        likers[r.key][r.name] = true;
        rec.likeCount++;
      }
      if (viewerName && r.name === viewerName) rec.likedByMe = true;
    } else if (r.kind === REACTION_KIND_COMMENT) {
      rec.comments.push({ id: r.id, name: r.name, text: r.text, at: r.at });
    }
  });
  return out;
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

/** 쓰기 잠금을 잡고 fn 을 실행합니다. (대기 REACTION_LOCK_MS) */
function withReactionLock_(fn) {
  return withScriptLock_(fn, REACTION_LOCK_MS);
}

/** 쓰기 요청 공통 확인: 토큰·활동 단원. 통과하면 이름, 아니면 null */
function reactionMember_(ss, token) {
  const auth = verifyToken_(token, ss);
  if (!auth || !auth.name) return null;
  if (!hasActiveMember_(ss, auth.name)) return null;
  return auth.name;
}

/** 찬양 키 정리·검증. 문제가 있으면 오류 객체, 괜찮으면 문자열을 돌려줍니다. */
function cleanReactionKey_(key) {
  const cleanKey = String(key === null || key === undefined ? '' : key).trim();
  if (!cleanKey) return invalidInput_('찬양 정보를 찾을 수 없습니다.');
  if (cleanKey.length > REACTION_KEY_MAX) return invalidInput_('찬양 정보가 너무 깁니다.');
  return cleanKey;
}

/**
 * 좋아요 토글: 같은 (키, 이름) 좋아요 행이 있으면 지우고, 없으면 추가합니다.
 * @return {Object} { ok:true, key, liked, likeCount } 또는 오류
 */
function toggleWorshipLike(token, key) {
  try {
    const ss = getSpreadsheet_();
    const memberName = reactionMember_(ss, token);
    if (!memberName) return authRequired_();

    const cleanKey = cleanReactionKey_(key);
    if (typeof cleanKey !== 'string') return cleanKey;

    return withReactionLock_(function () {
      const sh = getReactionSheet_(ss, true);
      const rows = readReactionRows_(sh);
      const mine = [];
      const names = {};
      rows.forEach(function (r) {
        if (r.key === cleanKey && r.kind === REACTION_KIND_LIKE) {
          names[r.name] = true;
          if (r.name === memberName) mine.push(r.row);
        }
      });

      let liked;
      if (mine.length) {
        // 같은 (키, 이름) 좋아요가 여러 줄 있으면 모두 지웁니다.
        mine.sort(function (a, b) { return b - a; });
        mine.forEach(function (rowNo) { sh.deleteRow(rowNo); });
        liked = false;
        delete names[memberName];
      } else {
        appendReactionRow_(sh, [cleanKey, REACTION_KIND_LIKE, memberName, '', reactionNow_(), '']);
        liked = true;
        names[memberName] = true;
      }
      return { ok: true, key: cleanKey, liked: liked, likeCount: Object.keys(names).length };
    });
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 댓글 등록: 본문은 trim 후 1~500자.
 * @return {Object} { ok:true, key, comment:{id,name,text,at}, commentCount } 또는 오류
 */
function addWorshipComment(token, key, textArg) {
  try {
    const ss = getSpreadsheet_();
    const memberName = reactionMember_(ss, token);
    if (!memberName) return authRequired_();

    const cleanKey = cleanReactionKey_(key);
    if (typeof cleanKey !== 'string') return cleanKey;

    const body = String(textArg === null || textArg === undefined ? '' : textArg)
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!body) return invalidInput_('댓글 내용을 입력해 주세요.');
    if (body.length > REACTION_TEXT_MAX) {
      return invalidInput_('댓글은 ' + REACTION_TEXT_MAX + '자까지 입력할 수 있습니다.');
    }

    return withReactionLock_(function () {
      const sh = getReactionSheet_(ss, true);
      const id = 'c_' + Utilities.getUuid();
      const at = reactionNow_();
      appendReactionRow_(sh, [cleanKey, REACTION_KIND_COMMENT, memberName, body, at, id]);
      const rows = readReactionRows_(sh);
      let count = 0;
      rows.forEach(function (r) {
        if (r.key === cleanKey && r.kind === REACTION_KIND_COMMENT) count++;
      });
      return { ok: true, key: cleanKey, comment: { id: id, name: memberName, text: body, at: at }, commentCount: count };
    });
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 댓글 삭제: 본인 댓글만 지울 수 있습니다.
 * @return {Object} { ok:true, id, commentCount } 또는 오류
 */
function deleteWorshipComment(token, id) {
  try {
    const ss = getSpreadsheet_();
    const memberName = reactionMember_(ss, token);
    if (!memberName) return authRequired_();

    const cleanId = String(id === null || id === undefined ? '' : id).trim();
    if (!cleanId) return invalidInput_('삭제할 댓글을 찾을 수 없습니다.');

    return withReactionLock_(function () {
      const sh = ss.getSheetByName(WORSHIP_REACTION_SHEET);
      const rows = readReactionRows_(sh);
      let target = null;
      rows.forEach(function (r) {
        if (!target && r.kind === REACTION_KIND_COMMENT && r.id === cleanId) target = r;
      });
      if (!target) return { ok: false, error: { code: 'NOT_FOUND', detail: '댓글을 찾을 수 없습니다.' } };
      if (target.name !== memberName) {
        return { ok: false, error: { code: 'FORBIDDEN', detail: '본인이 작성한 댓글만 삭제할 수 있습니다.' } };
      }
      sh.deleteRow(target.row);
      let count = 0;
      rows.forEach(function (r) {
        if (r.key === target.key && r.kind === REACTION_KIND_COMMENT && r.id !== cleanId) count++;
      });
      return { ok: true, id: cleanId, commentCount: count };
    });
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/* ==================================================================
 *  내 정보 수정 ('수정' 탭) — updateMyProfile
 *  · 로그인 토큰의 name + key(휴대폰 숫자)로 본인 행(중복 행 포함)을 찾아
 *    생년월일(G)·휴대폰(I)·자택전화(J)·주소(K)·가족(L)·이메일(M)·사진(N)만 고칩니다.
 *  · 이름·그룹·직분·파트·직책·입단일·상태는 이 함수가 건드리지 않습니다.
 *  · 저장한 시각을 P열(수정일)에 'yyyy-MM-dd HH:mm' 로 기록합니다.
 * ================================================================== */

/** 오류 객체({ ok:false, error })인지 확인합니다. */
function isProfileError_(v) {
  return !!(v && v.ok === false && v.error);
}

/**
 * 허용된 필드만 정리·검증합니다.
 *  · fields 에 있는 항목만 돌려줍니다. (없는 항목은 건드리지 않음)
 *  · 허용 목록(PROFILE_FIELDS) 밖의 이름·그룹·직분·파트·직책·입단일·상태 등은 무시합니다.
 * @return {{ok:true, values:Object}|Object} 정리된 값 또는 INVALID_INPUT 오류
 */
function cleanProfileFields_(fields) {
  const out = {};
  if (fields === null || fields === undefined) return { ok: true, values: out };
  if (typeof fields !== 'object' || Array.isArray(fields)) {
    return invalidInput_('수정할 내용을 읽을 수 없습니다.');
  }
  const keys = Object.keys(PROFILE_FIELDS);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!Object.prototype.hasOwnProperty.call(fields, k)) continue;
    const def = PROFILE_FIELDS[k];
    let s = String(fields[k] === null || fields[k] === undefined ? '' : fields[k])
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

    if (k === 'phone') {
      // 휴대폰은 로그인(이름 + 뒤 4자리)에 쓰는 값이라 비울 수 없습니다.
      if (!s) return invalidInput_('휴대폰 번호는 비울 수 없습니다. 로그인에 쓰여요.');
      s = s.replace(/[^0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
      const d = s.replace(/[^0-9]/g, '');
      if (d.length < 4) return invalidInput_('휴대폰 번호를 확인해 주세요.');
      if (d.length > 15) return invalidInput_('휴대폰 번호가 너무 깁니다.');
    } else if (k === 'home') {
      s = s.replace(/[^0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
      if (s.replace(/[^0-9]/g, '').length > 15) return invalidInput_('자택전화 번호가 너무 깁니다.');
    } else if (k === 'email') {
      // 너그럽게: 공백 없이 '@' 앞뒤가 있으면 허용합니다.
      if (s && !/^[^\s@]+@[^\s@]+$/.test(s)) return invalidInput_('이메일 형식을 확인해 주세요.');
    } else if (k === 'addr') {
      s = s.replace(/\s+/g, ' ');
    }

    if (s.length > def.max) {
      return invalidInput_(def.label + ' 항목은 ' + def.max + '자까지 입력할 수 있습니다.');
    }
    out[k] = s;
  }
  return { ok: true, values: out };
}

/**
 * 사진 dataURL(data:image/jpeg;base64,...)을 검사해 바이트로 풀어 줍니다.
 * 빈 값이면 null(사진 변경 없음). 잘못되었거나 크면 INVALID_INPUT 오류.
 */
function parsePhotoDataUrl_(dataUrl) {
  if (dataUrl === null || dataUrl === undefined || dataUrl === '') return null;
  if (typeof dataUrl !== 'string') return invalidInput_('사진을 읽을 수 없습니다.');
  const m = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return invalidInput_('사진 형식을 읽을 수 없습니다. (JPEG · PNG · WEBP)');
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  let bytes;
  try {
    bytes = Utilities.base64Decode(m[2].replace(/\s+/g, ''));
  } catch (e) {
    return invalidInput_('사진을 읽지 못했습니다.');
  }
  if (!bytes || !bytes.length) return invalidInput_('사진이 비어 있습니다.');
  if (bytes.length > PROFILE_PHOTO_MAX_BYTES) {
    return invalidInput_('사진이 너무 큽니다. 1.5MB 이하로 올려 주세요.');
  }
  const ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  return { ok: true, bytes: bytes, mime: mime, ext: ext };
}

/** 사진을 두는 드라이브 폴더(성가대_단원_사진)를 찾거나 만듭니다. */
function getPhotoFolder_() {
  const folders = DriveApp.getFoldersByName(PROFILE_PHOTO_FOLDER);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(PROFILE_PHOTO_FOLDER);
}

/** 전체_주소록 P1(수정일) 헤더가 비어 있으면 채워 둡니다. */
function ensureEditedHeader_(sh) {
  try {
    if (!text_(sh.getRange(1, EDITED_COL).getValue())) {
      sh.getRange(1, EDITED_COL).setValue(EDITED_HEADER);
    }
  } catch (e) { /* 서식을 못 넣어도 동작에는 지장 없음 */ }
}

/**
 * 본인 정보 수정: 생년월일 · 휴대폰 · 자택전화 · 주소 · 이메일 · 가족 · 사진
 *  · 토큰의 name + key(휴대폰 숫자)가 맞는 활동 행을 '전부' 갱신합니다.
 *  · 휴대폰이 바뀌면 key 가 바뀌므로 새 토큰을 돌려줍니다.
 *  · key 가 없는 예전 토큰은 AUTH_REQUIRED('다시 로그인해 주세요.') 로 막습니다.
 * @param {string} token
 * @param {Object} fields  { birth, phone, home, addr, email, family } 중 바꿀 항목만
 * @param {string} [photoDataUrl]  data:image/jpeg;base64,...
 * @return {Object} { ok:true, me, updatedAt, token, phoneChanged, photo? } 또는 오류
 */
function updateMyProfile(token, fields, photoDataUrl) {
  try {
    const ss = getSpreadsheet_();
    const auth = verifyToken_(token, ss);
    if (!auth || !auth.name) return authRequired_();
    if (!auth.key) {
      return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '다시 로그인해 주세요.' } };
    }

    const cleaned = cleanProfileFields_(fields);
    if (isProfileError_(cleaned)) return cleaned;

    const photo = parsePhotoDataUrl_(photoDataUrl);
    if (isProfileError_(photo)) return photo;

    const hasFields = Object.keys(cleaned.values).length > 0;
    const hasPhoto = !!photo;
    if (!hasFields && !hasPhoto) return invalidInput_('수정할 내용이 없습니다.');

    return withScriptLock_(function () {
      const sh = ss.getSheetByName(MASTER_SHEET);
      if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);
      const rows = readMasterRows_(ss);

      const matched = [];   // 전체_주소록의 실제 행 번호 (2부터)
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (text_(row[2]) !== auth.name) continue;
        if (text_(row[14]) === '제적') continue;
        if (digitsOf_(row[8]) !== auth.key) continue;
        matched.push(i + 2);
      }
      if (!matched.length) {
        return { ok: false, error: { code: 'AUTH_REQUIRED', detail: '활동 중인 단원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.' } };
      }

      ensureEditedHeader_(sh);

      // 1) 글자 항목
      if (hasFields) {
        const keys = Object.keys(cleaned.values);
        matched.forEach(function (rowNo) {
          keys.forEach(function (k) {
            sh.getRange(rowNo, PROFILE_FIELDS[k].col).setNumberFormat('@').setValue(cleaned.values[k]);
          });
        });
      }

      // 2) 사진 — 드라이브 폴더에 저장하고 N열 사진URL 을 바꿉니다.
      let photoUrl = '';
      if (hasPhoto) {
        const stamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMddHHmmss');
        const fileName = auth.name + '_' + stamp + '.' + photo.ext;
        const folder = getPhotoFolder_();
        const file = folder.createFile(Utilities.newBlob(photo.bytes, photo.mime, fileName));
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        photoUrl = 'https://lh3.googleusercontent.com/d/' + file.getId();
        matched.forEach(function (rowNo) {
          sh.getRange(rowNo, PROFILE_PHOTO_COL).setNumberFormat('@').setValue(photoUrl);
        });
      }

      // 3) 수정일(P열) — 본인 행 모두 같은 시각으로 기록
      const now = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
      matched.forEach(function (rowNo) {
        sh.getRange(rowNo, EDITED_COL).setNumberFormat('@').setValue(now);
      });

      // 4) 휴대폰이 바뀌었으면 key 가 바뀌므로 새 토큰을 발급
      const newKey = cleaned.values.phone !== undefined
        ? cleaned.values.phone.replace(/[^0-9]/g, '') : auth.key;
      const phoneChanged = newKey !== auth.key;
      const outToken = phoneChanged ? createToken_(auth.name, newKey, auth.ver) : token;

      const me = buildMe_(ss, auth.name, newKey);
      const res = { ok: true, me: me, updatedAt: now, token: outToken, phoneChanged: phoneChanged };
      if (hasPhoto) res.photo = photoUrl;
      return res;
    }, PROFILE_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/* ==================================================================
 *  관리자 (관리자 시트 · 관리자 페이지 API)
 *  · 관리자 탭: A이름 | B휴대폰(선택) | C비밀번호 | D비고
 *    - 휴대폰 칸이 비어 있으면 이름만으로, 적혀 있으면 이름+휴대폰 숫자로 매칭합니다.
 *    - 비밀번호가 비어 있는 행은 관리자로 보지 않습니다.
 *  · 모든 admin* action 은 세션 토큰(이름+key) 확인 → 관리자 탭 대조 →
 *    요청의 adminPassword 대조를 모두 통과해야 동작합니다.
 *  · 관리자 탭의 비밀번호·전체 목록은 일반 getChoirData 응답에 절대 담지 않습니다.
 * ================================================================== */

/** 관리자 탭 2행~끝을 읽어 [{rowIndex, name, phone, password, note}] 로 돌려줍니다. */
function readAdminRows_(ss) {
  const sh = ss.getSheetByName(ADMIN_SHEET);
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, ADMIN_COLUMNS).getValues();
  const out = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const name = text_(row[0]);
    const password = text_(row[2]);
    if (!name || !password) continue;   // 비밀번호가 빈 행은 관리자 아님
    out.push({
      rowIndex: i + 2,
      name: name,
      phone: digitsOf_(row[1]),
      password: password,
      note: text_(row[3])
    });
  }
  return out;
}

/**
 * viewer({name, key})가 관리자 탭의 어느 행과 맞는지 찾습니다. 없으면 null.
 *  · key(휴대폰 숫자)가 없는 구 토큰은 null.
 *  · 관리자 행의 휴대폰이 비어 있으면 이름만으로 매칭합니다.
 *  · 적혀 있으면 이름+휴대폰 숫자로 매칭(전체 숫자 일치, 또는 뒤 4자리만 적힌 경우도 허용).
 */
function findAdminRow_(ss, viewer) {
  if (!viewer) return null;
  let name = '';
  let key = '';
  if (typeof viewer === 'string') {
    name = viewer.trim();
  } else {
    name = text_(viewer.name);
    key = digitsOf_(viewer.key);
  }
  if (!name || !key) return null;
  const rows = readAdminRows_(ss);
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    if (a.name !== name) continue;
    if (a.phone) {
      const ok = (a.phone === key) ||
        (a.phone.length >= 4 && a.phone.length <= key.length && key.slice(-a.phone.length) === a.phone);
      if (!ok) continue;
    }
    return a;
  }
  return null;
}

/** 관리자 여부 (Boolean) */
function isAdmin_(ss, viewer) {
  return !!findAdminRow_(ss, viewer);
}

/**
 * 관리자 요청 공통 확인: a) 토큰 b) 관리자 여부 c) 비밀번호.
 * 통과하면 { ok:true, admin, auth }, 아니면 오류 객체.
 */
function adminAuth_(ss, token, adminPassword) {
  const auth = verifyToken_(token, ss);
  if (!auth || !auth.name) return authRequired_();
  const admin = findAdminRow_(ss, { name: auth.name, key: auth.key });
  if (!admin) {
    return { ok: false, error: { code: 'ADMIN_FORBIDDEN', detail: '관리자 권한이 없어요.' } };
  }
  const pw = String(adminPassword === null || adminPassword === undefined ? '' : adminPassword).trim();
  if (!pw || pw !== String(admin.password).trim()) {
    return { ok: false, error: { code: 'ADMIN_AUTH_FAILED', detail: '관리자 비밀번호가 맞지 않아요.' } };
  }
  return { ok: true, admin: admin, auth: auth };
}

/** 관리자 페이지용: 전체_주소록 전체 행(제적·비활동 포함)을 rowIndex 와 함께 돌려줍니다. */
function adminMembersPayload_(ss) {
  const sh = ss.getSheetByName(MASTER_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, MASTER_READ_COLUMNS).getValues();
  const out = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rec = {
      rowIndex: i + 2,
      no: text_(row[0]),
      group: text_(row[1]),
      name: text_(row[2]),
      duty: text_(row[3]),
      part: text_(row[4]),
      pos: text_(row[5]),
      birth: text_(row[6]),
      joined: text_(row[7]),
      phone: text_(row[8]),
      home: text_(row[9]),
      addr: text_(row[10]),
      family: text_(row[11]),
      email: text_(row[12]),
      photo: text_(row[13]),
      status: text_(row[14]) || '활동',
      updatedAt: text_(row[15])
    };
    let any = false;
    for (let k = 0; k < MASTER_READ_COLUMNS; k++) {
      if (text_(row[k])) { any = true; break; }
    }
    if (any) out.push(rec);
  }
  return out;
}

/** 관리자 페이지용: 찬양_공지 전체 행을 rowIndex 와 함께 최신 날짜순으로 돌려줍니다. */
function adminWorshipsPayload_(ss) {
  const sh = ss.getSheetByName(WORSHIP_SHEET);
  if (!sh) throw new Error('SHEET_MISSING:' + WORSHIP_SHEET);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, WORSHIP_COLUMNS).getValues();
  const items = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const date = normalizeWorshipDate_(row[0]);
    const kind = text_(row[1]);
    const title = text_(row[2]);
    const url = normalizeYoutubeUrl_(row[3]);
    const notice = text_(row[4]);
    const liveUrl = normalizeYoutubeUrl_(row[5]);
    const song = text_(row[6]);
    const composer = text_(row[7]);
    const source = text_(row[8]);
    const originDate = text_(row[9]);
    if (!date && !kind && !title && !url && !notice && !liveUrl && !song && !composer && !source && !originDate) continue;
    items.push({
      rowIndex: i + 2,
      date: date,
      kind: kind,
      title: title,
      song: song,
      composer: composer,
      source: source,
      originDate: originDate,
      url: url,
      notice: notice,
      liveUrl: liveUrl,
      _order: i
    });
  }
  items.sort(function (a, b) {
    const da = a.date || '';
    const db = b.date || '';
    if (da !== db) return da < db ? 1 : -1;
    return a._order - b._order;
  });
  items.forEach(function (it) { delete it._order; });
  return items;
}

/** 관리자 비밀번호 확인 + 전체 데이터 반환 (왕복 절약) */
function adminVerify(token, adminPassword) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;
    return {
      ok: true,
      adminName: auth.admin.name,
      members: adminMembersPayload_(ss),
      worships: adminWorshipsPayload_(ss)
    };
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/** 관리자 비밀번호 확인 후 전체 데이터만 다시 받기 */
function adminGetAll(token, adminPassword) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;
    return {
      ok: true,
      adminName: auth.admin.name,
      members: adminMembersPayload_(ss),
      worships: adminWorshipsPayload_(ss)
    };
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/** 관리자 저장용 단원 필드 정리·검증. 전체_주소록 한 행의 값을 모두 돌려줍니다. */
function cleanAdminMember_(member) {
  if (!member || typeof member !== 'object' || Array.isArray(member)) {
    return invalidInput_('단원 정보를 읽을 수 없어요.');
  }
  const keys = Object.keys(ADMIN_MEMBER_LIMITS);
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    let s = String(member[k] === null || member[k] === undefined ? '' : member[k])
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (k === 'phone' || k === 'home') {
      s = s.replace(/[^0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
      if (s.replace(/[^0-9]/g, '').length > 15) {
        return invalidInput_(ADMIN_MEMBER_LIMITS[k].label + ' 번호가 너무 깁니다.');
      }
    } else if (k === 'email') {
      if (s && !/^[^\s@]+@[^\s@]+$/.test(s)) return invalidInput_('이메일 형식을 확인해 주세요.');
    } else if (k === 'addr') {
      s = s.replace(/\s+/g, ' ');
    } else if (k === 'photo') {
      if (s && !/^https?:\/\//i.test(s)) {
        return invalidInput_('사진 주소는 http로 시작하는 주소여야 해요.');
      }
    }
    if (s.length > ADMIN_MEMBER_LIMITS[k].max) {
      return invalidInput_(ADMIN_MEMBER_LIMITS[k].label + ' 항목은 ' + ADMIN_MEMBER_LIMITS[k].max + '자까지 입력할 수 있어요.');
    }
    out[k] = s;
  }
  if (!out.name) return invalidInput_('이름을 입력해 주세요.');
  if (out.group && GROUPS.indexOf(out.group) < 0) {
    return invalidInput_('그룹은 목록에 있는 값 중에서 골라 주세요.');
  }
  if (!out.status) out.status = '활동';
  if (ADMIN_STATUSES.indexOf(out.status) < 0) {
    return invalidInput_('상태는 활동·비활동·제적 중 하나여야 해요.');
  }
  return { ok: true, values: out };
}

/** 관리자 사진 업로드: 드라이브 폴더에 저장하고 사진 주소를 돌려줍니다. */
function saveAdminPhoto_(name, photo) {
  const stamp = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMddHHmmss');
  const fileName = (name || '단원') + '_' + stamp + '.' + photo.ext;
  const folder = getPhotoFolder_();
  const file = folder.createFile(Utilities.newBlob(photo.bytes, photo.mime, fileName));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

/**
 * 관리자 단원 저장.
 *  · rowIndex 없음/null → 맨 아래 새 행 추가 (번호 A열 max+1, 수정일 P열 기록)
 *  · rowIndex >= 2 → 기존 행 수정 (origName 이 있으면 행 이름이 같은지 먼저 확인)
 *  · photoDataUrl 이 오면 드라이브에 저장하고 N열에 반영
 * @return {Object} { ok:true, saved:'added'|'updated', rowIndex, member, members, worships } 또는 오류
 */
function adminSaveMember(token, adminPassword, rowIndex, member, photoDataUrl) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;

    const cleaned = cleanAdminMember_(member);
    if (isProfileError_(cleaned)) return cleaned;
    const v = cleaned.values;

    const photoArg = (photoDataUrl !== undefined && photoDataUrl !== null && photoDataUrl !== '')
      ? photoDataUrl
      : (member && typeof member === 'object' ? member.photoDataUrl : '');
    const photo = parsePhotoDataUrl_(photoArg);
    if (isProfileError_(photo)) return photo;

    let idx = null;
    if (rowIndex !== null && rowIndex !== undefined && rowIndex !== '') {
      idx = Number(rowIndex);
      if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 2) {
        return invalidInput_('수정할 단원 위치가 올바르지 않아요.');
      }
    }
    const origName = (member && typeof member === 'object' && member.origName !== undefined && member.origName !== null)
      ? text_(member.origName) : '';

    return withScriptLock_(function () {
      const sh = ss.getSheetByName(MASTER_SHEET);
      if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);
      const lastRow = sh.getLastRow();
      const now = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm');
      const photoUrl = photo ? saveAdminPhoto_(v.name, photo) : v.photo;

      let targetRow;
      let saved;
      let nextNo = '';

      if (idx !== null) {
        if (idx > lastRow) {
          return { ok: false, error: { code: 'NOT_FOUND', detail: '수정할 단원 행을 찾을 수 없어요.' } };
        }
        const cur = sh.getRange(idx, 1, 1, MASTER_READ_COLUMNS).getValues()[0] || [];
        if (origName && text_(cur[2]) !== origName) {
          return { ok: false, error: { code: 'ROW_CHANGED', detail: '시트 내용이 바뀌어 저장하지 않았어요. 새로고침 후 다시 시도해 주세요.' } };
        }
        targetRow = idx;
        saved = 'updated';
        nextNo = text_(cur[0]);   // 번호(A열)는 기존 값 유지
        ensureEditedHeader_(sh);
      } else {
        targetRow = lastRow + 1;
        saved = 'added';
        let maxNo = 0;
        if (lastRow >= 2) {
          const nums = sh.getRange(2, 1, lastRow - 1, 1).getValues();
          for (let i = 0; i < nums.length; i++) {
            const n = Number(nums[i][0]);
            if (isFinite(n) && n > maxNo) maxNo = n;
          }
        }
        nextNo = String(maxNo + 1);
      }

      const record = [
        nextNo, v.group, v.name, v.duty, v.part, v.pos,
        v.birth, v.joined, v.phone, v.home, v.addr, v.family,
        v.email, photoUrl, v.status, now
      ];
      sh.getRange(targetRow, 1, 1, MASTER_READ_COLUMNS).setValues([record]);
      try {
        sh.getRange(targetRow, 7, 1, 8).setNumberFormat('@');   // G~N 글자 서식
        sh.getRange(targetRow, 16).setNumberFormat('@');        // P 수정일
        sh.getRange(targetRow, 1).setNumberFormat('0');
      } catch (e) { /* 서식을 못 넣어도 저장에는 지장 없음 */ }

      const savedMember = {
        rowIndex: targetRow, no: nextNo, group: v.group, name: v.name, duty: v.duty, part: v.part,
        pos: v.pos, birth: v.birth, joined: v.joined, phone: v.phone, home: v.home, addr: v.addr,
        family: v.family, email: v.email, photo: photoUrl, status: v.status, updatedAt: now
      };
      const res = {
        ok: true, saved: saved, rowIndex: targetRow, updatedAt: now, member: savedMember,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
      if (photo) res.photo = photoUrl;
      return res;
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 관리자 단원 완전 삭제 (sh.deleteRow).
 *  · rowIndex >= 2 이고 그 행의 이름이 name 과 같을 때만 지웁니다.
 */
function adminDeleteMember(token, adminPassword, rowIndex, name) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;

    const idx = Number(rowIndex);
    if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 2) {
      return invalidInput_('삭제할 단원 위치가 올바르지 않아요.');
    }
    const cleanName = text_(name);
    if (!cleanName) return invalidInput_('삭제할 단원을 찾을 수 없어요.');

    return withScriptLock_(function () {
      const sh = ss.getSheetByName(MASTER_SHEET);
      if (!sh) throw new Error('SHEET_MISSING:' + MASTER_SHEET);
      const lastRow = sh.getLastRow();
      if (idx > lastRow) {
        return { ok: false, error: { code: 'NOT_FOUND', detail: '삭제할 단원 행을 찾을 수 없어요.' } };
      }
      const cur = sh.getRange(idx, 1, 1, MASTER_READ_COLUMNS).getValues()[0] || [];
      if (text_(cur[2]) !== cleanName) {
        return { ok: false, error: { code: 'ROW_CHANGED', detail: '행의 이름이 일치하지 않아 삭제하지 않았어요. 새로고침 후 다시 시도해 주세요.' } };
      }
      sh.deleteRow(idx);
      return {
        ok: true, deleted: true, rowIndex: idx,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/** 관리자 찬양 저장용 필드 정리·검증 */
function cleanAdminWorship_(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) {
    return invalidInput_('찬양 정보를 읽을 수 없어요.');
  }
  const date = normalizeWorshipDate_(w.date);
  if (!date) return invalidInput_('날짜를 입력해 주세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return invalidInput_('날짜는 YYYY-MM-DD 형식으로 입력해 주세요.');
  }
  const kind = text_(w.kind);
  if (kind.length > 20) return invalidInput_('구분은 20자까지 입력할 수 있어요.');
  const title = text_(w.title);
  if (title.length > 200) return invalidInput_('원문 제목은 200자까지 입력할 수 있어요.');
  const song = text_(w.song);
  if (song.length > 200) return invalidInput_('곡명은 200자까지 입력할 수 있어요.');
  const composer = text_(w.composer);
  if (composer.length > 100) return invalidInput_('작곡가는 100자까지 입력할 수 있어요.');
  const source = text_(w.source);
  if (source.length > 100) return invalidInput_('출처는 100자까지 입력할 수 있어요.');
  const originDate = text_(w.originDate);
  if (originDate.length > 20) return invalidInput_('원본일자는 20자까지 입력할 수 있어요.');
  const url = normalizeYoutubeUrl_(w.url);
  if (url.length > 500) return invalidInput_('연습 링크가 너무 깁니다.');
  const notice = text_(w.notice);
  if (notice.length > 500) return invalidInput_('공지는 500자까지 입력할 수 있어요.');
  const liveUrl = normalizeYoutubeUrl_(w.liveUrl);
  if (liveUrl.length > 500) return invalidInput_('실황 링크가 너무 깁니다.');
  return { ok: true, values: { date: date, kind: kind, title: title, url: url, notice: notice, liveUrl: liveUrl, song: song, composer: composer, source: source, originDate: originDate } };
}

/**
 * 관리자 찬양 저장.
 *  · rowIndex 없음/null → 날짜 내림차순을 유지하는 위치에 새 행 삽입
 *  · 제목이 비어 있고 유튜브 링크가 있으면 YouTube oEmbed(youtubeTitle_)로 제목을 자동 추출
 *  · 추가할 때 곡명(G)이 비어 있고 원문 제목(C)이 있으면 parseWorshipTitle_ 로 곡명·작곡가·출처·원본일자를 자동 분리
 *    (사용자가 이미 적은 값이 있으면 그 값 유지)
 *  · rowIndex >= 2 → 기존 행 수정
 */
function adminSaveWorship(token, adminPassword, rowIndex, worship) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;

    const cleaned = cleanAdminWorship_(worship);
    if (isProfileError_(cleaned)) return cleaned;
    const v = cleaned.values;

    let titleFilled = false;
    if (!v.title) {
      const videoId = youtubeId_(v.url) || youtubeId_(v.liveUrl);
      if (videoId) {
        const found = youtubeTitle_(videoId);
        if (found) { v.title = found; titleFilled = true; }
      }
    }
    if (!v.title && !v.url && !v.liveUrl && !v.notice) {
      return invalidInput_('곡명이나 유튜브 링크를 입력해 주세요.');
    }

    // 추가할 때 곡명이 비어 있으면 원문 제목(C)에서 곡명·작곡가·출처·원본일자를 자동으로 나눕니다.
    // (oEmbed로 제목을 방금 채운 경우 titleFilled 도 여기서 분리됩니다. 사용자가 적은 값이 우선)
    if ((rowIndex === null || rowIndex === undefined || rowIndex === '') && !v.song && v.title) {
      const parsed = parseWorshipTitle_(v.title);
      if (!v.song && parsed.song) v.song = parsed.song;
      if (!v.composer && parsed.composer) v.composer = parsed.composer;
      if (!v.source && parsed.source) v.source = parsed.source;
      if (!v.originDate && parsed.originDate) v.originDate = parsed.originDate;
    }

    let idx = null;
    if (rowIndex !== null && rowIndex !== undefined && rowIndex !== '') {
      idx = Number(rowIndex);
      if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 2) {
        return invalidInput_('수정할 찬양 위치가 올바르지 않아요.');
      }
    }
    const origTitle = (worship && typeof worship === 'object' && worship.origTitle !== undefined && worship.origTitle !== null)
      ? text_(worship.origTitle) : null;

    return withScriptLock_(function () {
      const sh = ss.getSheetByName(WORSHIP_SHEET);
      if (!sh) throw new Error('SHEET_MISSING:' + WORSHIP_SHEET);
      const lastRow = sh.getLastRow();
      let targetRow;

      if (idx !== null) {
        if (idx > lastRow) {
          return { ok: false, error: { code: 'NOT_FOUND', detail: '수정할 찬양 행을 찾을 수 없어요.' } };
        }
        const cur = sh.getRange(idx, 1, 1, WORSHIP_COLUMNS).getValues()[0] || [];
        if (origTitle !== null && origTitle !== text_(cur[2])) {
          return { ok: false, error: { code: 'ROW_CHANGED', detail: '시트 내용이 바뀌어 저장하지 않았어요. 새로고침 후 다시 시도해 주세요.' } };
        }
        targetRow = idx;
      } else {
        // 날짜 내림차순 유지: 기존 날짜 >= 새 날짜인 줄들 다음에, 날짜가 더 이른 첫 줄 앞에 넣습니다.
        targetRow = lastRow + 1;
        if (lastRow >= 2) {
          const dates = sh.getRange(2, 1, lastRow - 1, 1).getValues();
          let pos = lastRow + 1;
          for (let i = 0; i < dates.length; i++) {
            const d = normalizeWorshipDate_(dates[i][0]);
            if (!d || d < v.date) { pos = i + 2; break; }
          }
          targetRow = pos;
          if (targetRow <= lastRow) sh.insertRowBefore(targetRow);
        }
      }

      sh.getRange(targetRow, 1, 1, WORSHIP_COLUMNS).setValues([[v.date, v.kind, v.title, v.url, v.notice, v.liveUrl, v.song, v.composer, v.source, v.originDate]]);
      try {
        sh.getRange(targetRow, 1, 1, WORSHIP_COLUMNS).setNumberFormat('@');
      } catch (e) { /* 서식 무시 */ }

      const savedWorship = {
        rowIndex: targetRow, date: v.date, kind: v.kind, title: v.title,
        song: v.song, composer: v.composer, source: v.source, originDate: v.originDate,
        url: v.url, notice: v.notice, liveUrl: v.liveUrl
      };
      return {
        ok: true, saved: idx !== null ? 'updated' : 'added', rowIndex: targetRow,
        titleFilled: titleFilled, worship: savedWorship,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/**
 * 관리자 찬양 완전 삭제 (sh.deleteRow).
 *  · rowIndex >= 2 확인, date/title 이 오면 그 행과 맞는지 먼저 확인
 */
function adminDeleteWorship(token, adminPassword, rowIndex, date, title) {
  try {
    const ss = getSpreadsheet_();
    const auth = adminAuth_(ss, token, adminPassword);
    if (!auth.ok) return auth;

    const idx = Number(rowIndex);
    if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 2) {
      return invalidInput_('삭제할 찬양 위치가 올바르지 않아요.');
    }
    const wantDate = (date === null || date === undefined) ? '' : normalizeWorshipDate_(date);
    const wantTitle = text_(title);

    return withScriptLock_(function () {
      const sh = ss.getSheetByName(WORSHIP_SHEET);
      if (!sh) throw new Error('SHEET_MISSING:' + WORSHIP_SHEET);
      const lastRow = sh.getLastRow();
      if (idx > lastRow) {
        return { ok: false, error: { code: 'NOT_FOUND', detail: '삭제할 찬양 행을 찾을 수 없어요.' } };
      }
      const cur = sh.getRange(idx, 1, 1, WORSHIP_COLUMNS).getValues()[0] || [];
      const curDate = normalizeWorshipDate_(cur[0]);
      const curTitle = text_(cur[2]);
      if ((wantDate && wantDate !== curDate) || (wantTitle && wantTitle !== curTitle)) {
        return { ok: false, error: { code: 'ROW_CHANGED', detail: '행의 내용이 일치하지 않아 삭제하지 않았어요. 새로고침 후 다시 시도해 주세요.' } };
      }
      sh.deleteRow(idx);
      return {
        ok: true, deleted: true, rowIndex: idx,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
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

/* ==================================================================
 *  시트 메뉴 · 단원 등록 (시트에서 직접 쓸 때)
 *  ※ 웹앱(doGet·getChoirData)과 달리, 이 기능들은 시트에 붙은 스크립트에서만 동작합니다.
 * ================================================================== */

/** 시트를 열 때 상단 메뉴를 만듭니다. */
function onOpen() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;   // 독립 스크립트(웹앱 전용)에서는 메뉴를 만들지 않습니다.

  SpreadsheetApp.getUi()
    .createMenu('🎼 성가대 관리')
    .addItem('➕ 신규 대원 등록', 'registerMember')
    .addItem('📷 사진 파일 업로드 (D16)', 'openPhotoUploader')
    .addItem('🧹 입력칸 초기화', 'clearForm')
    .addSeparator()
    .addItem('🎵 빈 찬양제목 채우기', 'fillEmptyWorshipTitles')
    .addToUi();
}

function openPhotoUploader() {
  const html = HtmlService.createHtmlOutputFromFile('PhotoUpload')
    .setWidth(380)
    .setHeight(320);
  SpreadsheetApp.getUi().showModalDialog(html, '📷 단원 사진 업로드');
}

function uploadMemberPhoto(base64Data, mimeType, fileName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const form = ss.getSheetByName(FORM_SHEET);
  if (!form) throw new Error('단원_관리 시트를 찾을 수 없습니다.');

  const memberName = String(form.getRange(5, FORM_VALUE_COL).getValue()).trim();
  const safeName = memberName ? memberName + '_' + fileName : fileName;
  const folderName = '성가대_단원_사진';
  const folders = DriveApp.getFoldersByName(folderName);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

  const bytes = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const url = 'https://lh3.googleusercontent.com/d/' + file.getId();
  form.getRange(16, FORM_VALUE_COL).setValue(url);
  return url;
}

/**
 * 찬양_공지 탭에서 찬양제목(C열)이 비어 있고 유튜브 링크(D열 연습 또는 F열 실황)가 있는 줄의
 * 제목을 YouTube oEmbed로 가져와 채웁니다. (메뉴: 성가대 관리 → 🎵 빈 찬양제목 채우기)
 */
function fillEmptyWorshipTitles() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;   // 독립 스크립트(웹앱 전용)에서는 동작하지 않습니다.
  const sh = ss.getSheetByName(WORSHIP_SHEET);
  if (!sh) {
    SpreadsheetApp.getUi().alert('"' + WORSHIP_SHEET + '" 탭을 찾을 수 없습니다.');
    return;
  }

  const lastRow = sh.getLastRow();
  if (lastRow < 2) {
    ss.toast('채울 찬양제목이 없습니다.', '🎵 빈 찬양제목 채우기', 4);
    return;
  }

  const values = sh.getRange(2, 1, lastRow - 1, WORSHIP_COLUMNS).getValues();
  let filled = 0;
  let failed = 0;
  for (let i = 0; i < values.length; i++) {
    const title = text_(values[i][2]);
    const videoId = youtubeId_(normalizeYoutubeUrl_(values[i][3])) || youtubeId_(normalizeYoutubeUrl_(values[i][5]));
    if (title || !videoId) continue;
    const found = youtubeTitle_(videoId);
    if (found) {
      sh.getRange(i + 2, 3).setValue(found);
      filled++;
    } else {
      failed++;
    }
  }

  let msg = filled ? filled + '곡의 찬양제목을 채웠습니다.' : '채울 찬양제목이 없습니다.';
  if (failed) msg += ' (' + failed + '곡은 제목을 가져오지 못했습니다)'; 
  ss.toast(msg, '🎵 빈 찬양제목 채우기', 5);
}

/**
 * 단원_관리 탭의 입력 칸을 읽어 전체_주소록 맨 아래에 새 행을 추가합니다.
 * 필수값: 그룹, 이름
 */
function registerMember() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;   // 독립 스크립트(웹앱 전용)에서는 동작하지 않습니다.
  const ui = SpreadsheetApp.getUi();
  const form = ss.getSheetByName(FORM_SHEET);
  const master = ss.getSheetByName(MASTER_SHEET);

  if (!form || !master) {
    ui.alert('시트를 찾을 수 없습니다.',
      '"' + FORM_SHEET + '" 와 "' + MASTER_SHEET + '" 탭 이름을 확인해 주세요.',
      ui.ButtonSet.OK);
    return;
  }

  // 1) 입력값 읽기
  const values = FIELDS.map(function (f) {
    return String(form.getRange(f.row, FORM_VALUE_COL).getValue()).trim();
  });
  const group = values[0];
  const name = values[1];
  const status = values[13] || '활동';

  // 2) 필수값 검사
  if (!group) {
    ui.alert('그룹을 선택해 주세요.', '입력 폼의 첫 줄 [그룹*] 드롭다운에서 고르면 됩니다.', ui.ButtonSet.OK);
    form.getRange(4, FORM_VALUE_COL).activate();
    return;
  }
  if (!name) {
    ui.alert('이름을 입력해 주세요.', '입력 폼의 [이름*] 칸이 비어 있습니다.', ui.ButtonSet.OK);
    form.getRange(5, FORM_VALUE_COL).activate();
    return;
  }
  if (GROUPS.indexOf(group) < 0) {
    ui.alert('그룹 이름을 확인해 주세요.',
      '"' + group + '" 은(는) 등록된 그룹이 아닙니다.\n사용 가능: ' + GROUPS.join(', '),
      ui.ButtonSet.OK);
    form.getRange(4, FORM_VALUE_COL).activate();
    return;
  }

  // 3) 같은 이름 + 같은 번호가 이미 있는지 확인
  const lastRow = master.getLastRow();
  const dataRows = Math.max(lastRow - 1, 0);
  const existing = dataRows > 0
    ? master.getRange(2, 1, dataRows, MASTER_COLUMNS).getValues()
    : [];
  const phone = values[7];
  for (let i = 0; i < existing.length; i++) {
    const sameName = String(existing[i][2]).trim() === name;
    const samePhone = phone && String(existing[i][8]).trim() === phone;
    if (sameName && (samePhone || !phone)) {
      const answer = ui.alert('이미 등록된 대원입니다',
        name + ' 님(' + existing[i][1] + (phone ? ', ' + phone : '') + ')이(가) ' +
        (i + 2) + '행에 있습니다.\n\n그래도 새로 추가할까요?',
        ui.ButtonSet.YES_NO);
      if (answer !== ui.Button.YES) {
        return;
      }
      break;
    }
  }

  // 4) 다음 번호 계산
  let nextNo = 1;
  if (dataRows > 0) {
    const numbers = existing.map(function (r) { return Number(r[0]); })
      .filter(function (n) { return !isNaN(n); });
    if (numbers.length) nextNo = Math.max.apply(null, numbers) + 1;
  }

  // 5) 전체_주소록에 새 행 추가
  const newRow = lastRow + 1;
  const target = master.getRange(newRow, 1, 1, MASTER_COLUMNS);

  const record = new Array(MASTER_COLUMNS).fill('');
  record[0] = nextNo;
  for (let i = 0; i < FIELDS.length; i++) {
    record[FIELDS[i].col - 1] = values[i];
  }
  record[MASTER_COLUMNS - 1] = status;   // 상태
  target.setValues([record]);

  // 이전 행의 서식을 복사해 표 모양을 유지하고, 날짜·전화 열은 텍스트 서식으로 되돌립니다.
  if (lastRow >= 2) {
    master.getRange(lastRow, 1, 1, MASTER_COLUMNS)
      .copyTo(target, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  }
  master.getRange(newRow, 7, 1, 4).setNumberFormat('@');   // 생년월일·입단일·휴대폰·자택전화
  master.getRange(newRow, 1).setNumberFormat('0');
  master.getRange(newRow, 1, 1, MASTER_COLUMNS)
    .setVerticalAlignment('middle');

  // 6) 입력 칸 비우기 (상태는 '활동' 유지)
  clearForm(false);

  // 7) 완료 알림
  ss.toast(name + ' 님을 [' + group + ']에 등록했습니다. (' + newRow + '행)', '➕ 신규 대원 등록', 6);
}

/**
 * 단원_관리 탭의 입력 칸을 비웁니다.
 * @param {boolean} notify 토스트로 알릴지 여부 (메뉴에서 직접 실행할 때 사용)
 */
function clearForm(notify) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  const form = ss.getSheetByName(FORM_SHEET);
  if (!form) return;

  FIELDS.forEach(function (f) {
    if (f.col === 15) return;                 // 상태는 따로 처리
    form.getRange(f.row, FORM_VALUE_COL).clearContent();
  });
  form.getRange(17, FORM_VALUE_COL).setValue('활동');   // 상태 기본값
  form.getRange(4, FORM_VALUE_COL).activate();

  if (notify !== false) {
    ss.toast('입력 칸을 비웠습니다.', '🧹 입력칸 초기화', 4);
  }
}
