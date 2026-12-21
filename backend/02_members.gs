/** 단원 찾기·명단 읽기·본인 정보(me)·단원 통계 집계 */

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
    const group = text_(row[1]);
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
