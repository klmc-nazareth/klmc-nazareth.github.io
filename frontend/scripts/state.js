/* 공용 상태·DOM 참조·공통 도우미 (모든 화면 파일이 함께 씀) */
'use strict';

var DATA = null;
var state = { tab: '', q: '', wFilter: 'all', wLimit: 12, secFilter: '', secExpanded: false, bdOpen: false };
var tabs = [];
var qTimer = null;

var elBody = document.getElementById('body');
var elTabs = document.getElementById('tabs');
var elFoot = document.getElementById('foot');
var elState = document.getElementById('state');
var elLoad = document.getElementById('load');
var elQ = document.getElementById('q');
var elQC = document.getElementById('qclear');
var elCount = document.getElementById('h-count');
var elTabLabel = document.getElementById('h-tab');
var elTop = document.getElementById('top');
var elHdr = document.getElementById('hdr');
var elRefresh = document.getElementById('refresh');
var elNav = document.getElementById('bnav');
var elRecent = document.getElementById('recent');
var elAdm = document.getElementById('adm');
var elAdmBody = document.getElementById('adm-body');
var elAdmPass = document.getElementById('adm-pass');
var elAdmPassForm = document.getElementById('adm-pass-form');
var elAdmPassInput = document.getElementById('adm-pass-input');
var elAdmPassErr = document.getElementById('adm-pass-err');
var elAdmPassBtn = document.getElementById('adm-pass-submit');
var elStats = document.getElementById('stats');
var elStatsBody = document.getElementById('stats-body');
var elStatsDrill = document.getElementById('stats-drill');
var elStatsDrillKind = document.getElementById('sd-kind');
var elStatsDrillTitle = document.getElementById('sd-title');
var elStatsDrillNote = document.getElementById('sd-note');
var elStatsDrillScroll = document.getElementById('sd-scroll');
var elStatsDrillList = document.getElementById('sd-list');
var adminState = { open: false, tab: 'members', password: '', members: [], worships: [], q: '', status: 'all', mode: 'list', form: null, photoData: '', saving: false, error: '', note: '', confirmDelete: false, dirty: false };
var statsState = { open: false, tab: 'members', scope: 'all' };
var ADMIN_GROUPS = APP_CONFIG.adminGroups;
var elToast = document.getElementById('toast');
var elMM = document.getElementById('mm');
var elMMBody = document.getElementById('mm-body');
var elMMScroll = document.getElementById('mm-scroll');
var elWM = document.getElementById('wm');
var elWMBody = document.getElementById('wm-body');
var elWMScroll = document.getElementById('wm-scroll');
var elPV = document.getElementById('pv');
var elPVImg = document.getElementById('pv-img');
var elPVName = document.getElementById('pv-name');
var elPVSub = document.getElementById('pv-sub');
var toastTimer = null;
var refreshing = false;
var editState = { saving: false, photoData: '', error: '', ok: '', note: '' };

// 자체 인증 2단계 (1단계 이름 + 휴대폰 뒤 4자리 + 생년월일 → 2단계 성가대 코드)
var TOKEN_KEY = 'choir_auth_token';
// GitHub Pages 프론트 + Apps Script JSON API (V1 /exec) — 주소는 APP_CONFIG.apiExecUrl
var elMain = document.getElementById('main');
var elLogin = document.getElementById('login');
var elLgForm = document.getElementById('lg-form');
var elLgStep1 = document.getElementById('lg-step1');
var elLgStep2 = document.getElementById('lg-step2');
var elLgName = document.getElementById('lg-name');
var elLgLast4 = document.getElementById('lg-last4');
var elLgBirth = document.getElementById('lg-birth');
var elLgCode = document.getElementById('lg-code');
var elLgDone = document.getElementById('lg-done');
var elLgErr = document.getElementById('lg-err');
var elLgActs1 = document.getElementById('lg-acts1');
var elLgActs2 = document.getElementById('lg-acts2');
var elLgBtn = document.getElementById('lg-submit');
var elLgBtnTxt = document.getElementById('lg-btn-txt');
var elLgSpin = document.getElementById('lg-spin');
var elLgLoginBtn = document.getElementById('lg-login');
var elLgLoginTxt = document.getElementById('lg-btn2-txt');
var elLgSpin2 = document.getElementById('lg-spin2');
var elLgBack = document.getElementById('lg-back');
var loggingIn = false;
var loginStep = 1;
var step1Auth = { token: '', name: '', last4: '', birth: '' };

/* ── 도우미 ─────────────────────────────────── */
function esc(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function telHref(p) { return String(p || '').replace(/[^0-9+]/g, ''); }
function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }
// 같은 사람이 임원 탭과 파트 탭에 중복 등록되어 있어도 하나로 묶기 위한 키입니다.
// 휴대폰(없으면 자택전화) 번호 기준, 번호가 모두 없으면 이름+파트 기준입니다.
function memberUniqueKey(m) {
  if (!m) return '';
  var nm = String(m.name || '').trim();
  var ph = digits(m.phone) || digits(m.home);
  if (ph) return nm + '|' + ph;
  return nm + '|' + String(m.part || '').trim();
}
function initial(name) { var s = String(name || '?').replace(/\s+/g, ''); return s.charAt(0) || '?'; }
/* 생년월일 양력/음력 — 시트 값은 'YYYY-MM-DD(양)' · 'YYYY-MM-DD(음)' 형식이고,
   괄호가 없거나 (양)이면 양력(기본)으로 봅니다. */
function parseBirthValue(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  var lunar = /\(\s*음\s*\)/.test(s);
  var date = s.replace(/\(\s*[양음]\s*\)/g, '').replace(/\s+/g, ' ').trim();
  return { date: date, lunar: lunar };
}
function formatBirthValue(date, lunar) {
  var d = String(date === null || date === undefined ? '' : date).replace(/\(\s*[양음]\s*\)/g, '').trim();
  if (!d) return '';
  return d + (lunar ? '(음)' : '(양)');
}

/* ── 이번 주 생일 판별 (한국 시간 기준, 오늘이 속한 월요일~일요일 7일) ──
   m.birth ('YYYY-MM-DD' · 'YYYY-MM-DD(양)' · 'YYYY-MM-DD(음)')를 읽어
   이번 주에 생일이 있는지 확인합니다.
   · 양력: 이번 주 7일 각각의 실제 달력 날짜 (월, 일)과 생일 (월, 일)을 비교합니다.
     그래서 연말·연초 주간(12월 말~1월 초, Y-1·Y·Y+1 경계)과 2/29 윤년
     (윤년이 아니면 그 주에 2/29가 없어 자동으로 걸러짐)도 따로 계산할 필요 없이 맞습니다.
   · 음력: 이번 주 7일 각각의 양력 날짜를 Intl 중국력(음력)으로 변환해 (월, 일)을 비교합니다.
   반환: 이번 주가 아니면 null, 맞으면 { isWeek: true, isToday, solarLabel: '12/24' } (solarLabel 은 이번 주 해당 양력 날짜). */
var BDAY_WEEK_CACHE = { key: '', days: null };
var BDAY_SEOUL_FMT = null;
var BDAY_LUNAR_FMT = null;

function bdaySeoulToday_() {
  var now = new Date();
  try {
    if (!BDAY_SEOUL_FMT) {
      BDAY_SEOUL_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
    }
    var parts = BDAY_SEOUL_FMT.formatToParts(now);
    var y = 0, m = 0, d = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'year') y = parseInt(parts[i].value, 10);
      else if (parts[i].type === 'month') m = parseInt(parts[i].value, 10);
      else if (parts[i].type === 'day') d = parseInt(parts[i].value, 10);
    }
    if (y && m && d) return { y: y, m: m, d: d };
  } catch (e) { /* Intl 미지원 기기는 UTC+9 고정 계산으로 대체 */ }
  var kst = new Date(now.getTime() + 9 * 3600 * 1000);
  return { y: kst.getUTCFullYear(), m: kst.getUTCMonth() + 1, d: kst.getUTCDate() };
}

// 양력 날짜 하나를 음력 (월, 일)로 변환합니다. 윤달은 Intl 이 '6bis' 처럼 주므로 숫자만 읽습니다(6).
function bdayLunarMd_(y, m, d) {
  try {
    if (!BDAY_LUNAR_FMT) {
      BDAY_LUNAR_FMT = new Intl.DateTimeFormat('en-u-ca-chinese', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    }
    // 정오(UTC)로 두면 어느 시간대에서도 그 양력 날짜의 음력 날짜가 나옵니다.
    var parts = BDAY_LUNAR_FMT.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
    var lm = 0, ld = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'month') lm = parseInt(parts[i].value, 10);
      else if (parts[i].type === 'day') ld = parseInt(parts[i].value, 10);
    }
    if (lm && ld) return { m: lm, d: ld };
  } catch (e) { /* 변환 불가 → 음력 판별 불가(null) */ }
  return null;
}

// 오늘이 속한 월요일~일요일 7일(양력 날짜 + 각 날의 음력 날짜). 하루 동안 캐시합니다.
function bdayWeekDays_(ty, tm, td) {
  var key = ty + '-' + tm + '-' + td;
  if (BDAY_WEEK_CACHE.key === key && BDAY_WEEK_CACHE.days) return BDAY_WEEK_CACHE.days;
  var baseUtc = Date.UTC(ty, tm - 1, td);
  var dow = new Date(baseUtc).getUTCDay();      // 0=일요일 … 6=토요일
  var sinceMon = (dow + 6) % 7;                 // 월요일부터 며칠 지났나
  var monUtc = baseUtc - sinceMon * 86400000;
  var days = [];
  for (var i = 0; i < 7; i++) {
    var dt = new Date(monUtc + i * 86400000);
    var y = dt.getUTCFullYear(), mo = dt.getUTCMonth() + 1, da = dt.getUTCDate();
    days.push({ y: y, m: mo, d: da, lunar: bdayLunarMd_(y, mo, da), isToday: (y === ty && mo === tm && da === td) });
  }
  BDAY_WEEK_CACHE.key = key;
  BDAY_WEEK_CACHE.days = days;
  return days;
}

// birth 문자열 → 이번 주 생일 정보. todayYmd('YYYY-MM-DD')를 주면 그 날을 기준으로 계산합니다(검증용).
function birthWeekInfo(birth, todayYmd) {
  var raw = String(birth === null || birth === undefined ? '' : birth).trim();
  if (!raw) return null;
  var pv = parseBirthValue(raw);
  var mt = String(pv.date || '').match(/(\d{4})\s*[-.\/]\s*(\d{1,2})\s*[-.\/]\s*(\d{1,2})/);
  if (!mt) return null;
  var bm = parseInt(mt[2], 10), bd = parseInt(mt[3], 10);
  if (!bm || !bd || bm > 12 || bd > 31) return null;

  var t = null;
  if (todayYmd) {
    var tm0 = String(todayYmd).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (tm0) t = { y: parseInt(tm0[1], 10), m: parseInt(tm0[2], 10), d: parseInt(tm0[3], 10) };
  }
  if (!t) t = bdaySeoulToday_();
  var days = bdayWeekDays_(t.y, t.m, t.d);

  var hit = null;
  for (var i = 0; i < 7; i++) {
    var w = days[i];
    var match = pv.lunar
      ? !!(w.lunar && w.lunar.m === bm && w.lunar.d === bd)
      : (w.m === bm && w.d === bd);
    if (!match) continue;
    // 윤달이 끼어 이번 주에 같은 월·일이 두 번이면 오늘을 우선합니다.
    if (!hit || w.isToday) hit = w;
  }
  if (!hit) return null;
  return {
    isWeek: true,
    isToday: !!hit.isToday,
    solarLabel: hit.m + '/' + hit.d,
    lunar: !!pv.lunar
  };
}

function birthSegHTML(prefix, lunar) {
  var solarOn = !lunar;
  return '<div class="birth-seg" role="radiogroup" aria-label="생년월일 양력/음력">' +
    '<button type="button" role="radio" class="birth-opt' + (solarOn ? ' on' : '') + '" aria-checked="' + (solarOn ? 'true' : 'false') + '" data-birth-kind="solar" id="' + prefix + '-birth-solar">양력</button>' +
    '<button type="button" role="radio" class="birth-opt' + (lunar ? ' on' : '') + '" aria-checked="' + (lunar ? 'true' : 'false') + '" data-birth-kind="lunar" id="' + prefix + '-birth-lunar">음력</button>' +
    '</div>';
}
function applyBirthKindClick(btn) {
  var seg = btn && btn.closest ? btn.closest('.birth-seg') : null;
  if (!seg) return false;
  var lunar = btn.getAttribute('data-birth-kind') === 'lunar';
  var opts = seg.querySelectorAll('[data-birth-kind]');
  for (var i = 0; i < opts.length; i++) {
    var on = (opts[i].getAttribute('data-birth-kind') === 'lunar') === lunar;
    opts[i].classList.toggle('on', on);
    opts[i].setAttribute('aria-checked', on ? 'true' : 'false');
  }
  return true;
}
function birthKindLunar(inputId) {
  var inp = document.getElementById(inputId);
  var row = inp && inp.parentNode;
  var seg = row && row.querySelector ? row.querySelector('.birth-seg') : null;
  var on = seg ? seg.querySelector('.birth-opt.on') : null;
  return !!(on && on.getAttribute('data-birth-kind') === 'lunar');
}

/* ── 입력칸 자동 하이픈 ────────────────────────────────────────
   숫자만 입력해도 생년월일·입단일은 YYYY-MM-DD, 전화번호는
   010-1234-5678 꼴로 보이게 합니다. (값도 그대로 그 꼴로 저장) */
function formatDateHyphen(s) {
  var d = digits(s).slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return d.slice(0, 4) + '-' + d.slice(4);
  return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
}
function formatPhoneHyphen(s) {
  var d = digits(s).slice(0, 11);
  if (!d) return '';
  if (d.indexOf('02') === 0) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return d.slice(0, 2) + '-' + d.slice(2);
    if (d.length <= 9) return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5);
    return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6);
  }
  if (d.indexOf('01') === 0) {
    if (d.length <= 3) return d;
    if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  }
  if (d.length <= 3) return d;
  if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
  if (d.length <= 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
}
/* 자동 하이픈을 넣을 입력칸 (내 정보 수정·관리자 단원 폼) */
var HYPHEN_FIELD_KIND = {
  'edit-birth': 'date', 'adm-f-birth': 'date', 'adm-f-joined': 'date',
  'edit-phone': 'phone', 'edit-home': 'phone', 'adm-f-phone': 'phone', 'adm-f-home': 'phone'
};
function autoHyphenField(input) {
  if (!input || !input.id) return;
  var kind = HYPHEN_FIELD_KIND[input.id];
  if (!kind) return;
  var old = String(input.value || '');
  var next = kind === 'date' ? formatDateHyphen(old) : formatPhoneHyphen(old);
  if (next === old) return;
  var pos = null;
  try { pos = input.selectionStart; } catch (e) { pos = null; }
  input.value = next;
  if (pos === null || pos < 0 || pos > old.length) return;
  // 커서 앞에 있던 숫자 개수를 세어, 새 문자열에서 같은 숫자 뒤로 커서를 옮깁니다.
  var want = digits(old.slice(0, pos)).length;
  var i = 0, n = 0;
  while (i < next.length && n < want) {
    if (next.charAt(i) >= '0' && next.charAt(i) <= '9') n++;
    i++;
  }
  try { input.setSelectionRange(i, i); } catch (e) {}
}

// 구글 드라이브 사진은 =w600 같은 크기 파라미터가 붙습니다. 목록용으로 작게 받습니다.
function thumbUrl(u) {
  if (!u) return '';
  return String(u).replace(/=(w|s|h)\d+(-[a-z0-9]+)?$/i, '=w240');
}

// plain=true: 실패·안내처럼 체크 표시가 어울리지 않는 문구
function toast(msg, plain) {
  if (!elToast) return;
  elToast.querySelector('span').textContent = msg;
  elToast.classList.toggle('plain', !!plain);
  elToast.classList.add('on');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { elToast.classList.remove('on'); }, 2000);
}
