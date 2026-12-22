/** 내 정보 수정, 프로필 사진 저장 */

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

      // 명단·통계·본인 정보 캐시를 즉시 비웁니다. (다음 조회부터 시트에서 새로 읽음)
      invalidateMemberCaches_();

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
