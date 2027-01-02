/**
 * 광림교회 나사렛성가대 · 모바일 수첩 (Google Apps Script 웹앱)
 * ------------------------------------------------------------------
 * 데이터는 스프레드시트에서 그대로 관리하고, 단원분들은 이 웹앱으로만 봅니다.
 *   · 전체_주소록  : 단원 명단 (A번호 B그룹 C이름 D직분 E파트 F직책 G생년월일 H입단일
 *                   I휴대폰 J자택전화 K주소 L가족 M이메일 N사진URL O상태 P수정일 Q성별)
 *                   P열(수정일)은 단원이 웹앱 '수정' 탭에서 내 정보를 저장할 때 자동으로 기록됩니다.
 *                   Q열(성별)은 '남'/'여'이며, 비어 있으면 통계에서 파트로 대신 판단합니다.
 *   · 나사렛_연혁  : B열에 연혁 (날짜 줄 + 설명 줄)
 *   · 나사렛_규범  : B열에 규범 (제N장 / 제N조 / 본문)
 *   · 찬양_공지    : (쓰지 않는 탭 — 2026-12 운영 시트에서는 뺐습니다)
 *                   있을 때만 찬양·공지 (A날짜 B구분 C찬양제목 D유튜브링크(연습) E공지내용 F실황링크).
 *                   C(찬양제목)를 비워 두고 D(연습) 또는 F(실황)에 유튜브 링크만 넣어도
 *                   서버가 YouTube oEmbed로 제목을 가져와 채워 줍니다. 탭이 없으면 빈 목록으로 처리합니다.
 *   · 찬양_반응    : (쓰지 않는 탭 — 2026-12 운영 시트에서는 뺐습니다)
 *                   있을 때만 찬양 좋아요·댓글 (A키 B종류 C이름 D내용 E시각 FID)을 쓰고,
 *                   탭이 없으면 읽기는 빈 반응, 쓰기는 안내 오류로 처리합니다. (탭을 새로 만들지 않음)
 *   · 단원_관리    : (쓰지 않는 탭) 시트 메뉴의 신규 대원 등록 입력 폼
 *   · 관리자       : 관리자 (A이름 B휴대폰(선택) C비밀번호 D비고)
 *                   웹앱 관리자 페이지에서 쓰는 명단으로, 일반 응답에는 절대 내려보내지 않습니다.
 *   ※ 운영 시트(2026-12 이관)에는 전체_주소록 · 나사렛_연혁 · 나사렛_규범 · 관리자 4개 탭만 있습니다.
 * 시트 값을 고치면 웹앱을 새로고침했을 때 바로 반영됩니다.
 *
 * [인증 방식] (2단계 자체 인증)
 *  · 구글 계정 권한 대신 자체 인증 2단계를 씁니다.
 *      1단계: 이름 + 휴대폰 뒤 4자리 + 생년월일(숫자 6자리 YYMMDD) → verifyChoirStep1
 *             통과하면 10분 유효한 step1Token 을 돌려줍니다.
 *      2단계: 성가대 코드 (관리자 시트 F1:G10 의 '성가대코드') → loginChoir
 *  · 로그인 전에는 명단·연혁·규범 어떤 데이터도 내려보내지 않습니다.
 *  · 잘못된 입력이 AUTH_MAX_FAILS 회 연속되면 AUTH_LOCK_SECONDS 동안 잠깁니다. (1·2단계 공유)
 *  · 성공하면 서명된 세션 토큰을 돌려주고, 이후 getChoirData(token) 로만 데이터를 엽니다.
 *  · 세션 토큰 서명에 관리자 시트의 '세션버전'(기본 '1')이 들어갑니다.
 *    시트의 세션버전 숫자만 올리면(예: 1 → 2) 예전 토큰이 모두 무효(AUTH_REQUIRED)되어
 *    전원 강제 로그아웃됩니다. (세션버전 값은 5분 캐시하므로 시트에서 바꾼 뒤 최대 5분 안에 반영)
 *  · 관리자 시트 설정 영역 F1:G3 (기존 A~D 관리자 목록과 분리):
 *      F1:G1 머리글(설정항목/값) · F2:G2 '성가대코드' · F3:G3 '세션버전'
 *
 * [구조]
 *  · 화면(프론트): https://klmc-nazareth.github.io/ (GitHub Pages, frontend/)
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
 *  평소에는 GitHub 버튼 배포를 씁니다. (docs/apps-script-deploy.md) 아래는 손으로 넣을 때의 순서입니다.
 *  1) script.google.com → 프로젝트 → backend/ 의 .gs 파일마다 같은 이름으로 파일을 만들어 붙여넣기
 *     (예전 Code.gs 가 남아 있으면 같은 선언이 두 번 생겨 오류가 나므로 지웁니다.)
 *     (시트 안 [확장 프로그램] → [Apps Script] 로 열어도 그대로 동작합니다.)
 *  2) 왼쪽 + → HTML 파일 → 이름을 반드시 "Index" 로 만들고 backend/Index.html 내용을 붙여넣기
 *     (가벼운 리다이렉트 페이지입니다. /exec 로 직접 들어오면 화면은
 *      https://klmc-nazareth.github.io/ 로 이동합니다. 화면 원본은 frontend/ 폴더에 있습니다.)
 *  3) [배포] → [배포 관리] → 수정 → 버전 "새 버전" → "배포"
 *       · 설명: 나사렛성가대 수첩
 *       · 다음 사용자로 실행: "나" (klmcnazareth@gmail.com)
 *       · 액세스 권한: "모든 사용자"
 *  4) 배포 후 나오는 웹 앱 URL은 GitHub Pages(frontend/scripts/config.js)의 APP_CONFIG.apiExecUrl 과 같아야 합니다.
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
  SHEET_ID: '1XG-mZWPB-EKGOHPInlqM58NUmkq0TnhhP_1QlXNGrgc', // 운영 시트 (klmcnazareth@gmail.com)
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
   * 이 값은 서버(99_api.gs 의 formatAddress_)에서 적용되므로, 브라우저가 받는 응답에도 상세 주소가 남지 않습니다.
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
  STATS_YEAR: 0                  // 연령대·입단 연차 기준 연도 (0 = 올해 자동, 특정 연도로 고정할 때만 숫자 입력)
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
// 0(기본)이면 한국 시간 기준 올해. 요청마다 다시 계산되므로 해가 바뀌면 자동으로 넘어갑니다.
const STATS_YEAR = CONFIG.STATS_YEAR || Number(Utilities.formatDate(new Date(), TIMEZONE, 'yyyy'));

/* ── 나머지 설정값 (고정) ─────────────────────────────────────────── */
const WORSHIP_COLUMNS = 10;           // 찬양_공지 A~J (G곡명 H작곡가 I출처 J원본일자)
const WORSHIP_TITLE_FALLBACK = '찬양 영상';   // 제목을 가져오지 못했을 때 표시
const YT_TITLE_CACHE_PREFIX = 'choir_yt_title_';
const YT_TITLE_CACHE_SECONDS = 21600;         // 유튜브 제목 캐시 6시간

/* ── 읽기 응답 캐시 (CacheService.getScriptCache) ────────────────────
 *  주일 직후처럼 동시 접속이 몰릴 때 Apps Script 동시 실행(계정당 30개) 한도를 줄이려고
 *  시트를 매번 읽지 않고 읽기 결과를 스크립트 캐시에 담아 둡니다. (08_cache.gs)
 *   · CacheService 는 값 하나당 100KB 한도라, 큰 응답(명단·찬양)은 UTF-8 80KB 이하 청크로 나눠
 *     meta + 청크 키로 저장합니다.
 *   · 시트를 쓰는 경로는 해당 세대번호(_gen)를 올려 그 도메인 캐시를 즉시 비웁니다.
 *   · 캐시를 읽거나 쓰지 못하면 조용히 기존 시트 읽기로 폴백합니다. */
const CACHE_KEY_PREFIX = 'choir_v1_';
const CACHE_CHUNK_BYTES = 80 * 1024;          // 청크 하나 최대 크기(UTF-8 바이트) — 캐시 한도 100KB보다 작게
const CACHE_TTL_MEMBERS = 300;                // 명단·통계·본인 정보·관리자 여부·활동 단원 이름 5분
const CACHE_TTL_SESSION_VERSION = 300;        // 관리자 시트 '세션버전' 값 하나만 5분 (성가대코드·비밀번호는 캐시 안 함)
const CACHE_TTL_WORSHIPS = 600;               // 찬양 목록 10분
const CACHE_TTL_REACTIONS = 300;              // 찬양 반응 5분 (좋아요·댓글 쓰기 때 즉시 무효화)
const CACHE_TTL_CONTENT = 600;                // 연혁·규범 10분
const CACHE_GEN_TTL = 21600;                  // 세대번호 보관 6시간 (항목 TTL보다 길게)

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
  status: { max: 10,  label: '상태' },
  gender: { max: 2,   label: '성별' }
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
const MASTER_READ_COLUMNS = 17;       // 전체_주소록 A~Q (P열 = 수정일, Q열 = 성별)
const EDITED_COL = 16;                // P열: 마지막 수정 시각 (yyyy-MM-dd HH:mm)
const EDITED_HEADER = '수정일';
const GENDER_COL = 17;                // Q열: 성별 ('남'/'여'/빈칸)
const GENDER_HEADER = '성별';
const GENDER_VALUES = ['남', '여'];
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
  '소프라노', '엘토', '테너', '베이스',
  '오케스트라 임원', '오케스트라'];

/* 2027-01 파트 1·2 통합 — 시트에 옛 그룹 이름(소프라노1·소프라노2 …)이 남아 있어도
 * 화면·통계·관리자가 끊기지 않도록 통합 이름으로 바꿔 읽습니다. */
const GROUP_ALIASES = {
  '소프라노1': '소프라노', '소프라노2': '소프라노',
  '엘토1': '엘토', '엘토2': '엘토', '알토1': '엘토', '알토2': '엘토', '앨토1': '엘토', '앨토2': '엘토',
  '테너1': '테너', '테너2': '테너',
  '베이스1': '베이스', '베이스2': '베이스'
};
function mergedGroup_(g) {
  const s = text_(g);
  return GROUP_ALIASES[s] || s;
}

/* ── 성가대 통계 (📊 통계 화면) ───────────────────────────────────
 * 생년월일 등 개인정보 원문은 내려보내지 않고, 집계값만 getChoirData 응답의 stats.members 로 내려보냅니다.
 * 같은 사람이 임원·운영위원·파트 등 여러 행에 있으므로 휴대폰 숫자(없으면 이름+생년월일)로 묶어 고유 인원을 셉니다. */
// STATS_YEAR 는 위 CONFIG(CONFIG_DEFAULTS.STATS_YEAR)에서 옵니다.
const STATS_VOCAL_SECTIONS = ['소프라노', '엘토', '테너', '베이스'];
const STATS_SECTIONS = ['소프라노', '엘토', '테너', '베이스', '오케스트라'];
const STATS_ORCH_GROUPS = ['오케스트라', '오케스트라 임원'];
const STATS_FEMALE_PARTS = ['SOP', 'ALTO'];
const STATS_MALE_PARTS = ['TEN', 'BASS'];
/* ── 오케스트라·반주 파트 코드 → 한글명 ──────────────────────────────
 * 시트 E열에는 Vn1·Hn 같은 영어 코드가 들어 있습니다. 통계 화면에는 한글명으로 보여 줍니다. */
const STATS_ORCH_PART_LABELS = {
  Vn1: '제1바이올린', Vn2: '제2바이올린', Va: '비올라', Vc: '첼로', Db: '더블베이스',
  Fl: '플루트', Ob: '오보에', Cl: '클라리넷', Hn: '호른', Tp: '트럼펫', Tb: '트롬본', Tim: '팀파니',
  LEAD: '지휘', ORGAN: '오르간', PIANO: '피아노'
};
/* 오케스트라 통계 섹션 표시 순서 (악기 → 지휘) */
const STATS_ORCH_SECTION_ORDER = ['Vn1', 'Vn2', 'Va', 'Vc', 'Db', 'Fl', 'Ob', 'Cl', 'Hn', 'Tp', 'Tb', 'Tim', 'LEAD'];
/* 반주자(성가대 통계에 포함) 파트 표시 순서 */
const STATS_ACCOMP_SECTION_ORDER = ['ORGAN', 'PIANO'];
const STATS_STATUS_ORDER = ['활동', '비활동', '제적', '휴직'];
const STATS_AGE_LABELS = ['20대', '30대', '40대', '50대', '60대', '70대 이상'];
const STATS_JOINED_LABELS = ['5년 미만', '5~10년', '10~15년', '15~20년', '20년 이상'];

/** 웹앱 상단 탭 구성. groups 순서대로 섹션이 만들어집니다. */
const WEB_TABS = [
  { key: 'exec', label: '임원', groups: ['임원', '상임위원', '전공자위원', '운영위원'] },
  { key: 'sop', label: '소프라노', groups: ['소프라노'] },
  { key: 'alto', label: '엘토', groups: ['엘토'] },
  { key: 'ten', label: '테너', groups: ['테너'] },
  { key: 'bass', label: '베이스', groups: ['베이스'] },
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
