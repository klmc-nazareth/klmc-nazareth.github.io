/** 관리자 인증, 단원·찬양 추가·수정·삭제 */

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
      group: mergedGroup_(row[1]),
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
      updatedAt: text_(row[15]),
      gender: text_(row[16])            // Q열: 성별 ('남'/'여'/빈칸)
    };
    let any = false;
    for (let k = 0; k < MASTER_READ_COLUMNS; k++) {
      if (text_(row[k])) { any = true; break; }
    }
    if (any) out.push(rec);
  }
  return out;
}

/** 관리자 페이지용: 찬양_공지 전체 행을 rowIndex 와 함께 최신 날짜순으로 돌려줍니다. (탭이 없으면 빈 배열) */
function adminWorshipsPayload_(ss) {
  const sh = ss.getSheetByName(WORSHIP_SHEET);
  if (!sh) return [];   // 쓰지 않는 탭(운영 시트에서 뺌) — 관리자 화면은 단원 관리만 보여 줍니다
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
    } else if (k === 'gender' && s === '미지정') {
      s = '';
    }
    if (s.length > ADMIN_MEMBER_LIMITS[k].max) {
      return invalidInput_(ADMIN_MEMBER_LIMITS[k].label + ' 항목은 ' + ADMIN_MEMBER_LIMITS[k].max + '자까지 입력할 수 있어요.');
    }
    out[k] = s;
  }
  if (!out.name) return invalidInput_('이름을 입력해 주세요.');
  out.group = mergedGroup_(out.group);   // 옛 1·2 그룹 이름이 남아 있으면 통합 이름으로 저장
  if (out.group && GROUPS.indexOf(out.group) < 0) {
    return invalidInput_('그룹은 목록에 있는 값 중에서 골라 주세요.');
  }
  if (!out.status) out.status = '활동';
  if (ADMIN_STATUSES.indexOf(out.status) < 0) {
    return invalidInput_('상태는 활동·비활동·제적 중 하나여야 해요.');
  }
  if (out.gender && GENDER_VALUES.indexOf(out.gender) < 0) {
    return invalidInput_('성별은 남 또는 여로 골라 주세요.');
  }
  return { ok: true, values: out };
}

/** 전체_주소록 Q1(성별) 헤더가 비어 있으면 채워 둡니다. */
function ensureGenderHeader_(sh) {
  try {
    if (!text_(sh.getRange(1, GENDER_COL).getValue())) {
      sh.getRange(1, GENDER_COL).setValue(GENDER_HEADER);
    }
  } catch (e) { /* 서식을 못 넣어도 동작에는 지장 없음 */ }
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
    // 예전 화면이 gender 를 보내지 않으면 기존 Q열 값을 그대로 둡니다.
    const genderProvided = !!(member && typeof member === 'object' &&
      Object.prototype.hasOwnProperty.call(member, 'gender') && member.gender !== undefined && member.gender !== null);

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
        if (!genderProvided) v.gender = text_(cur[16]);
        ensureEditedHeader_(sh);
        ensureGenderHeader_(sh);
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
        ensureGenderHeader_(sh);
      }

      const record = [
        nextNo, v.group, v.name, v.duty, v.part, v.pos,
        v.birth, v.joined, v.phone, v.home, v.addr, v.family,
        v.email, photoUrl, v.status, now, v.gender
      ];
      sh.getRange(targetRow, 1, 1, MASTER_READ_COLUMNS).setValues([record]);
      try {
        sh.getRange(targetRow, 7, 1, 8).setNumberFormat('@');   // G~N 글자 서식
        sh.getRange(targetRow, 16).setNumberFormat('@');        // P 수정일
        sh.getRange(targetRow, 17).setNumberFormat('@');        // Q 성별
        sh.getRange(targetRow, 1).setNumberFormat('0');
      } catch (e) { /* 서식을 못 넣어도 저장에는 지장 없음 */ }

      invalidateMemberCaches_();   // 명단·통계·본인 정보 캐시 즉시 무효화

      const savedMember = {
        rowIndex: targetRow, no: nextNo, group: v.group, name: v.name, duty: v.duty, part: v.part,
        pos: v.pos, birth: v.birth, joined: v.joined, phone: v.phone, home: v.home, addr: v.addr,
        family: v.family, email: v.email, photo: photoUrl, status: v.status, updatedAt: now,
        gender: v.gender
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
      invalidateMemberCaches_();   // 명단·통계·본인 정보 캐시 즉시 무효화
      return {
        ok: true, deleted: true, rowIndex: idx,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}

/** 찬양_공지 탭이 없을 때(쓰지 않는 기능) 관리자 찬양 저장·삭제를 막는 안내 오류 */
function worshipAdminOff_() {
  return { ok: false, error: { code: 'FEATURE_OFF', detail: '찬양_공지 탭이 없어 찬양 관리는 사용하지 않아요.' } };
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
      if (!sh) return worshipAdminOff_();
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

      invalidateWorshipCaches_();   // 찬양 목록 캐시 즉시 무효화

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
      if (!sh) return worshipAdminOff_();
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
      invalidateWorshipCaches_();   // 찬양 목록 캐시 즉시 무효화
      return {
        ok: true, deleted: true, rowIndex: idx,
        members: adminMembersPayload_(ss), worships: adminWorshipsPayload_(ss)
      };
    }, ADMIN_LOCK_MS);
  } catch (err) {
    return { ok: false, error: describeError_(err) };
  }
}
