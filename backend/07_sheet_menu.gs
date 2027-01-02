/** 시트 상단 메뉴, 신규 단원 등록 (시트에서 직접 쓸 때) */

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
    .addItem('🧹 입력칸 초기화', 'clearForm')
    .addSeparator()
    .addItem('🎵 빈 찬양제목 채우기', 'fillEmptyWorshipTitles')
    .addToUi();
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
  if (filled) invalidateWorshipCaches_();   // 찬양 목록 캐시 즉시 무효화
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
  const group = mergedGroup_(values[0]);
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
  invalidateMemberCaches_();   // 명단·통계·본인 정보 캐시 즉시 무효화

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
