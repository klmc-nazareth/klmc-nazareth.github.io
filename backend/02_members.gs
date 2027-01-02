/** 단원 찾기·명단 읽기·본인 정보(me)·단원 통계 집계 */

/** 전체_주소록 2행~끝을 A~Q(17열)로 읽어 돌려줍니다. */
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
 *  · 입력은 숫자 6자리(YYMMDD)만 받으며, 칸 값에서 뽑은 8자리(YYYYMMDD)의 뒤 6자리와 비교합니다.
 */
function birthMatches_(cellValue, inputDigits) {
  const ymd = birthYmd_(cellValue);
  if (!ymd) return false;
  if (inputDigits.length !== 6) return false;
  return inputDigits === ymd.slice(2);
}

/**
 * 전체_주소록에서 제적되지 않은 단원 중 이름·휴대폰 뒤 4자리·생년월일이 모두 맞는 사람을 찾습니다.
 * @param {string|number} birth  생년월일 숫자 6자리(YYMMDD)
 * @return {{name:string, key:string}|null} 맞는 단원 이름과 휴대폰 숫자(key), 없으면 null
 */
function findActiveMember_(ss, name, last4, birth) {
  const birthDigits = digitsOf_(birth);
  if (birthDigits.length !== 6) return null;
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

/** 이름이 현재 '활동 중'(제적 아님) 단원으로 전체_주소록에 있는지 확인합니다. (시트를 직접 읽음) */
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
 * 전체_주소록에서 제적되지 않은 단원 이름 목록을 뽑습니다. (활동 단원 캐시용 — 08_cache.gs)
 *  · hasActiveMember_ 와 같은 규칙: C열 이름(text_)을 지우고, O열 상태가 '제적'인 행만 뺍니다.
 *  · 이름 순서·중복은 그대로 두며, 캐시에서는 names.indexOf(name) >= 0 으로 확인합니다.
 */
function readActiveMemberNames_(ss) {
  const values = readMasterRows_(ss);
  const names = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const status = text_(row[14]);
    if (status === '제적') continue;
    names.push(text_(row[2]));
  }
  return names;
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
    const g = mergedGroup_(row[1]);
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
 *  · 인증을 통과한 단원에게만 내려가는 목록이라, 카드·상세 모달 표시용으로 생년월일(G열)도 birth 로 담습니다.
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
    const group = mergedGroup_(row[1]);
    if (!name) continue;              // 이름 없는 빈 줄
    if (status === '제적') continue;  // 제적 단원은 웹앱에서 제외

    members.push({
      name: name,
      group: group,
      duty: text_(row[3]),            // 직분 (장로·권사·집사·성도)
      part: text_(row[4]),            // 파트 (SOP·ALTO·TEN·BASS …)
      pos: text_(row[5]),             // 직책 (대장·총무 …)
      birth: text_(row[6]),           // 생년월일 (YYYY-MM-DD(양)/(음))
      joined: text_(row[7]),          // 입단일 (YYYY-MM-DD 또는 YYYY-MM)
      phone: text_(row[8]),           // 휴대폰
      home: text_(row[9]),            // 자택전화
      addr: formatAddress_(row[10], ADDRESS_MODE), // 주소 (설정에 따라 숨김·축약·표시)
      family: text_(row[11]),         // 가족
      photo: photoUrl_(row[13]),      // 사진 URL
      updatedAt: text_(row[15]),      // 마지막 수정 시각 (P열)
      status: status || '활동',
      gender: text_(row[16])          // 성별 (Q열: '남'/'여', 빈칸 가능)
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
 * 파트 코드(대소문자 무관)를 STATS_ORCH_PART_LABELS 의 정규 키로 돌려줍니다.
 * 해당하는 악기·지휘·반주 코드가 아니면 ''.
 */
function statsPartKey_(part) {
  const up = text_(part).toUpperCase();
  if (!up) return '';
  const keys = Object.keys(STATS_ORCH_PART_LABELS);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toUpperCase() === up) return keys[i];
  }
  return '';
}

/** 통계 범위 하나(전체·성가대·오케스트라)를 세는 그릇 */
function statsNewScope_() {
  return {
    total: 0,
    rows: 0,
    status: {},
    sections: {},
    genders: { female: 0, male: 0, unknown: 0 },
    ages: {},
    joined: {}
  };
}

/**
 * 전체_주소록 A~Q 전체(제적 포함)를 사람 단위로 묶어 통계를 만듭니다.
 *  · 같은 사람이 여러 행(임원·운영위원·파트 등)에 있어도 휴대폰 숫자로 하나로 셉니다.
 *  · 휴대폰이 없으면 이름+생년월일로 묶습니다.
 *  · 반환값에는 집계 숫자만 담고 이름·생년월일·전화번호 원문은 넣지 않습니다.
 *  · scopes: { all, choir, orchestra } — 각 범위마다 total·rows·status·sections·gender·ages·joined 를 계산합니다.
 *      - choir(성가대): 보컬 4파트와 반주자(오르간·피아노)
 *      - orchestra(오케스트라): 보컬 파트가 없고 `오케스트라`·`오케스트라 임원` 그룹이거나
 *        악기·지휘 파트(Vn1…Tim, LEAD)인 사람. 두 범위는 서로 겹치지 않으며 합이 전체(total)와 같습니다.
 *  · 최상위 total·rows·status·sections·gender·ages·joined 는 all 값입니다(하위 호환).
 * @param {Spreadsheet} ss
 * @return {Object}
 */
function buildMemberStats_(ss) {
  const rows = readMasterRows_(ss);   // A~Q 17열, 2행~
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

  const scopes = {
    all: statsNewScope_(),
    choir: statsNewScope_(),
    orchestra: statsNewScope_()
  };

  order.forEach(function (key) {
    const mine = people[key];
    const first = mine[0];

    // 1) 상태: 첫 행 대표값 (빈 값은 활동)
    const st = text_(first[14]) || '활동';

    // 2) 성별: Q열(성별, '남'/'여') 우선 → 비어 있으면 파트로 보완 → 그래도 없으면 unknown
    let gender = '';
    for (let i = 0; i < mine.length; i++) {
      const g = text_(mine[i][16]);
      if (g === '남') { gender = 'male'; break; }
      if (g === '여') { gender = 'female'; break; }
    }
    if (!gender) {
      for (let i = 0; i < mine.length; i++) {
        const p = text_(mine[i][4]).toUpperCase();
        if (STATS_FEMALE_PARTS.indexOf(p) >= 0) { gender = 'female'; break; }
        if (STATS_MALE_PARTS.indexOf(p) >= 0) { gender = 'male'; break; }
      }
    }
    if (!gender) gender = 'unknown';

    // 3) 소속·섹션 판정
    let vocalSection = '';
    let hasVocalPart = false;
    let hasOrchGroup = false;
    let orchPartKey = '';
    let accompPartKey = '';
    let allOrch = false;   // 기존 전체 통계의 '오케스트라' 판정 (오케스트라 그룹 또는 보컬 외 파트)
    for (let i = 0; i < mine.length; i++) {
      const g = mergedGroup_(mine[i][1]);
      const p = text_(mine[i][4]);
      const pu = p.toUpperCase();
      if (g && STATS_VOCAL_SECTIONS.indexOf(g) >= 0 && !vocalSection) vocalSection = g;
      if (STATS_FEMALE_PARTS.indexOf(pu) >= 0 || STATS_MALE_PARTS.indexOf(pu) >= 0) hasVocalPart = true;
      if (STATS_ORCH_GROUPS.indexOf(g) >= 0) { hasOrchGroup = true; allOrch = true; }
      if (p && STATS_FEMALE_PARTS.indexOf(pu) < 0 && STATS_MALE_PARTS.indexOf(pu) < 0) allOrch = true;
      const pk = statsPartKey_(p);
      if (pk) {
        if (STATS_ORCH_SECTION_ORDER.indexOf(pk) >= 0) {
          if (!orchPartKey) orchPartKey = pk;
        } else if (STATS_ACCOMP_SECTION_ORDER.indexOf(pk) >= 0) {
          if (!accompPartKey) accompPartKey = pk;
        }
      }
    }

    // 전체 통계 섹션: 보컬 4파트(그룹 기준) → 아니면 오케스트라 → 기타
    let allSection = vocalSection;
    if (!allSection) allSection = allOrch ? '오케스트라' : '기타';

    // 오케스트라 소속: 보컬 파트가 없고, 오케스트라 그룹이거나 악기·지휘 파트인 사람
    const isOrch = !hasVocalPart && (hasOrchGroup || !!orchPartKey);
    let choirSectionKey = '';
    let orchSectionKey = '';
    if (isOrch) orchSectionKey = orchPartKey || '기타';
    else if (vocalSection) choirSectionKey = vocalSection;
    else if (accompPartKey) choirSectionKey = accompPartKey;   // ORGAN·PIANO
    else choirSectionKey = '기타';

    // 4) 나이대: 첫 생년월일(연도) 기준
    let birthYear = 0;
    for (let i = 0; i < mine.length && !birthYear; i++) birthYear = statsYearOf_(mine[i][6]);
    let ageLabel;
    if (!birthYear) {
      ageLabel = '미상';
    } else {
      const age = STATS_YEAR - birthYear;
      if (age >= 70) ageLabel = '70대 이상';
      else if (age >= 60) ageLabel = '60대';
      else if (age >= 50) ageLabel = '50대';
      else if (age >= 40) ageLabel = '40대';
      else if (age >= 30) ageLabel = '30대';
      else if (age >= 20) ageLabel = '20대';
      else ageLabel = '20대 미만';
    }

    // 5) 입단 연차: 첫 입단일(연도) 기준
    let joinYear = 0;
    for (let i = 0; i < mine.length && !joinYear; i++) joinYear = statsYearOf_(mine[i][7]);
    let joinLabel;
    if (!joinYear) {
      joinLabel = '미상';
    } else {
      const yrs = STATS_YEAR - joinYear;
      if (yrs < 5) joinLabel = '5년 미만';
      else if (yrs < 10) joinLabel = '5~10년';
      else if (yrs < 15) joinLabel = '10~15년';
      else if (yrs < 20) joinLabel = '15~20년';
      else joinLabel = '20년 이상';
    }

    function addToScope_(b, sectionKey) {
      b.total++;
      b.rows += mine.length;
      b.status[st] = (b.status[st] || 0) + 1;
      b.sections[sectionKey] = (b.sections[sectionKey] || 0) + 1;
      b.genders[gender]++;
      b.ages[ageLabel] = (b.ages[ageLabel] || 0) + 1;
      b.joined[joinLabel] = (b.joined[joinLabel] || 0) + 1;
    }

    addToScope_(scopes.all, allSection);
    if (isOrch) addToScope_(scopes.orchestra, orchSectionKey);
    else addToScope_(scopes.choir, choirSectionKey);
  });

  function statusOfCounts_(counts) {
    // 상태: 활동·비활동·제적·휴직 순서, 0인 항목은 빼고, 정의 밖 상태는 뒤에
    const status = {};
    const seen = {};
    STATS_STATUS_ORDER.forEach(function (s) {
      seen[s] = true;
      if (counts[s]) status[s] = counts[s];
    });
    Object.keys(counts).forEach(function (s) {
      if (!seen[s] && counts[s]) status[s] = counts[s];
    });
    return status;
  }

  function agesOfCounts_(counts) {
    // 나이대: 기본 항목은 0이어도 유지, 20대 미만·미상은 있을 때만
    const ages = [];
    if (counts['20대 미만']) ages.push({ label: '20대 미만', count: counts['20대 미만'] });
    STATS_AGE_LABELS.forEach(function (l) { ages.push({ label: l, count: counts[l] || 0 }); });
    if (counts['미상']) ages.push({ label: '미상', count: counts['미상'] });
    return ages;
  }

  function joinedOfCounts_(counts) {
    const joined = STATS_JOINED_LABELS.map(function (l) {
      return { label: l, count: counts[l] || 0 };
    });
    if (counts['미상']) joined.push({ label: '미상', count: counts['미상'] });
    return joined;
  }

  function finalizeScope_(b, kind) {
    let sections = [];
    if (kind === 'all') {
      sections = STATS_SECTIONS.map(function (s) {
        return { key: s, label: s, count: b.sections[s] || 0 };
      });
      Object.keys(b.sections).forEach(function (s) {
        if (STATS_SECTIONS.indexOf(s) < 0 && b.sections[s]) {
          sections.push({ key: s, label: s, count: b.sections[s] });
        }
      });
    } else if (kind === 'choir') {
      sections = STATS_VOCAL_SECTIONS.map(function (s) {
        return { key: s, label: s, count: b.sections[s] || 0 };
      });
      STATS_ACCOMP_SECTION_ORDER.forEach(function (code) {
        if (b.sections[code]) {
          sections.push({ key: code, label: STATS_ORCH_PART_LABELS[code], count: b.sections[code] });
        }
      });
      Object.keys(b.sections).forEach(function (s) {
        if (STATS_VOCAL_SECTIONS.indexOf(s) < 0 && STATS_ACCOMP_SECTION_ORDER.indexOf(s) < 0 && b.sections[s]) {
          sections.push({ key: s, label: s, count: b.sections[s] });
        }
      });
    } else {
      sections = STATS_ORCH_SECTION_ORDER.map(function (code) {
        return { key: code, label: STATS_ORCH_PART_LABELS[code], count: b.sections[code] || 0 };
      });
      Object.keys(b.sections).forEach(function (s) {
        if (STATS_ORCH_SECTION_ORDER.indexOf(s) < 0 && b.sections[s]) {
          sections.push({ key: s, label: s, count: b.sections[s] });
        }
      });
    }

    const gender = { female: b.genders.female, male: b.genders.male };
    if (b.genders.unknown) gender.unknown = b.genders.unknown;

    return {
      total: b.total,
      rows: b.rows,
      status: statusOfCounts_(b.status),
      sections: sections,
      gender: gender,
      ages: agesOfCounts_(b.ages),
      joined: joinedOfCounts_(b.joined)
    };
  }

  const allScope = finalizeScope_(scopes.all, 'all');
  const choirScope = finalizeScope_(scopes.choir, 'choir');
  const orchestraScope = finalizeScope_(scopes.orchestra, 'orchestra');

  return {
    total: allScope.total,
    rows: allScope.rows,
    status: allScope.status,
    sections: allScope.sections,
    gender: allScope.gender,
    ages: allScope.ages,
    joined: allScope.joined,
    scopes: {
      all: allScope,
      choir: choirScope,
      orchestra: orchestraScope
    }
  };
}
