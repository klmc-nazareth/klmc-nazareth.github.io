/** 찬양·공지 읽기, 유튜브 제목 처리, 좋아요·댓글 */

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
 *  · 찬양_공지 탭이 없으면(지금은 쓰지 않는 탭) 빈 배열 [] 을 돌려줍니다.
 * @param {Spreadsheet} ss
 * @return {Array<Object>}
 */
function readWorships_(ss) {
  const sh = ss.getSheetByName(WORSHIP_SHEET);
  if (!sh) return [];   // 쓰지 않는 탭(운영 시트에서 뺌) — 없으면 빈 목록으로 처리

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
 *  · 찬양_반응 탭도 지금은 쓰지 않는 탭이라, 없으면 읽기는 빈 반응으로 처리하고
 *    쓰기는 안내 오류(FEATURE_OFF)로 막습니다. (탭을 새로 만들지 않습니다)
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

/** 찬양_반응 탭을 가져옵니다. 쓰지 않는 탭이라 없으면 null 을 돌려주고 새로 만들지 않습니다. */
function getReactionSheet_(ss, create) {
  const sh = ss.getSheetByName(WORSHIP_REACTION_SHEET);
  if (!sh) return null;
  if (create && sh.getLastRow() < 1) writeReactionHeader_(sh);
  return sh;
}

/** 찬양 기능(찬양_반응 탭)을 쓰지 않을 때 돌려주는 안내 오류 */
function worshipFeatureOff_() {
  return { ok: false, error: { code: 'FEATURE_OFF', detail: '찬양·공지 기능은 지금 사용하지 않아요.' } };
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

/** 쓰기 잠금을 잡고 fn 을 실행합니다. (대기 REACTION_LOCK_MS) */
function withReactionLock_(fn) {
  return withScriptLock_(fn, REACTION_LOCK_MS);
}

/** 쓰기 요청 공통 확인: 토큰·활동 단원. 통과하면 이름, 아니면 null */
function reactionMember_(ss, token) {
  const auth = verifyToken_(token, ss);
  if (!auth || !auth.name) return null;
  if (!hasActiveMemberCached_(ss, auth.name)) return null;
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
      if (!sh) return worshipFeatureOff_();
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
      invalidateReactionCaches_();   // 반응 캐시 즉시 무효화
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
      if (!sh) return worshipFeatureOff_();
      const id = 'c_' + Utilities.getUuid();
      const at = reactionNow_();
      appendReactionRow_(sh, [cleanKey, REACTION_KIND_COMMENT, memberName, body, at, id]);
      const rows = readReactionRows_(sh);
      let count = 0;
      rows.forEach(function (r) {
        if (r.key === cleanKey && r.kind === REACTION_KIND_COMMENT) count++;
      });
      invalidateReactionCaches_();   // 반응 캐시 즉시 무효화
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
      const sh = getReactionSheet_(ss, false);
      if (!sh) return worshipFeatureOff_();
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
      invalidateReactionCaches_();   // 반응 캐시 즉시 무효화
      return { ok: true, id: cleanId, commentCount: count };
    });
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}
