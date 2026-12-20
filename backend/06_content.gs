/** 연혁·규범 읽기 */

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
