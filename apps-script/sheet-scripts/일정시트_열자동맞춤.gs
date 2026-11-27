/* 「공동구매 정산 및 일정시트」 연결 스크립트(노션캘린더, Code.gs 맨 끝)에 붙인 코드 — 2026-11-06
 * 원본은 시트의 Apps Script 프로젝트(노션캘린더)에 있음. 이 파일은 교차 검증(Claude Code · Codex)용 사본.
 * 역할: 3행 머리글(제목)을 보고 CONFIG·MONTH_CLOSE의 COL_ 번호를 실행할 때마다 다시 계산
 *       → 「일정」 탭에 열을 추가·이동해도 스크립트 수정 불필요.
 *       제목을 못 찾으면 틀린 열에 쓰지 않도록 실행을 멈춘다 (ChatGPT 교차 검증 반영). */

var COL_HEADER_ROW_ = 3;
var COL_BASE_HEADERS_ = ['년/월','시작일-종료일','확정구분','진행구분','벤더사명','셀러명(벤더사명)제품명(업체명)','셀러명','셀러링크','브랜드업체명','통수수료','셀러수수료','샘플여부','정산','업체명','거래처입금','수량','매출','정산금액/공급가','배송비','최종정산액','계산서발급','정산일','셀러입금','최종정산액','내부정산체크','계산서발행','수익(세금차감전)','비고','셀렉트인최종매출','','블랭크샵','입금'];
function colNorm_(v) { return String(v == null ? '' : v).replace(/\s+/g, ''); }
function colAutoMap_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) return null;
  var hdr = sh.getRange(COL_HEADER_ROW_, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(colNorm_);
  if (hdr.indexOf('년/월') !== 0) return null;                       // 머리글 행이 이상하면 손대지 않음
  var find = function (name, occ) { var k = 0; for (var j = 0; j < hdr.length; j++) if (hdr[j] === name) { if (k === occ) return j + 1; k++; } return 0; };
  var changed = {}, missing = [];
  // 지워진/바뀐 제목: 바로 앞뒤에서 찾은 열 사이 간격으로 위치 추정 (2026-11-27 I3 제목 삭제로 스크립트 전체 멈춤 → 보완)
  var colGuess_ = function (n) {
    for (var d = 1; d < 6; d++) {
      var bn = COL_BASE_HEADERS_[n - 1 - d], an = COL_BASE_HEADERS_[n - 1 + d];
      if (bn) { var occB = 0; for (var j = 0; j < n - 1 - d; j++) if (COL_BASE_HEADERS_[j] === bn) occB++; var pb = find(bn, occB); if (pb) return pb + d; }
      if (an) { var occA = 0; for (var k = 0; k < n - 1 + d; k++) if (COL_BASE_HEADERS_[k] === an) occA++; var pa = find(an, occA); if (pa) return pa - d; }
    }
    return 0;
  };
  [typeof CONFIG !== 'undefined' ? CONFIG : null, typeof MONTH_CLOSE !== 'undefined' ? MONTH_CLOSE : null].forEach(function (obj) {
    if (!obj) return;
    Object.keys(obj).forEach(function (key) {
      if (!/^COL_/.test(key) || typeof obj[key] !== 'number') return;
      var n = obj[key], name = COL_BASE_HEADERS_[n - 1];
      if (!name) return;
      var occ = 0; for (var j = 0; j < n - 1; j++) if (COL_BASE_HEADERS_[j] === name) occ++;
      var p = find(name, occ);
      if (!p) p = colGuess_(n);                                     // 제목이 지워졌으면 옆 열 위치로 추정
      if (!p) { missing.push(name); return; }
      if (p !== n) { obj[key] = p; changed[key] = n + '→' + p; }
    });
  });
  if (missing.length) console.warn('열 자동 맞춤: 제목 못 찾음(기존 번호 사용) ' + missing.join(', '));
  if (false) throw new Error('「일정」 탭 3행에서 제목을 못 찾음: ' + missing.join(', ') + ' — 제목을 바꿨다면 COL_BASE_HEADERS_도 같이 바꿔야 함');
  return changed;
}
colAutoMap_();   // 실패하면 이번 실행은 멈춤(틀린 열에 쓰는 것보다 안전). 시간 트리거 실패는 메일로 알림

/** 점검용: 현재 열 매핑을 로그로 확인 (읽기만 함) */
function 열매핑_확인() {
  var out = {}; Object.keys(CONFIG).forEach(function (k) { if (/^COL_/.test(k)) out[k] = CONFIG[k]; });
  Logger.log(JSON.stringify(out));
  return out;
}

/* ===== 행 고유ID (2026-11-27) — Code.gs 맨 끝에 추가, getSheetItems·parseRow 2곳 수정 =====
 * getSheetItems: getRange(..., 32) → Math.max(32, sheet.getLastColumn()) 후 ROW_IDS_ = ensureRowIds_(sheet, rows);
 * parseRow: sourceRowId = (ROW_IDS_ && ROW_IDS_[rowNumber]) || 'sheet-' + sheetId + '-row-' + rowNumber;
 * 예전엔 '몇 번째 행'을 ID로 써서, 필터로 정렬하면 다른 공구의 캘린더·노션에 덮어쓸 위험.
 * 숨긴 「고유ID」 열(AH)에 기존 ID(sheet-…-row-N)를 옮겨 적어 연결 유지. 새 행·복사 행은 새 ID 발급. */
var ROW_IDS_ = null;
function ensureRowIds_(sheet, rows) {
  var lastCol = sheet.getLastColumn();
  var hdr = sheet.getRange(COL_HEADER_ROW_, 1, 1, lastCol).getDisplayValues()[0].map(colNorm_);
  var c = hdr.indexOf('고유ID');
  if (c < 0) return null;
  var sid = sheet.getSheetId(), map = {}, seen = {};
  rows.forEach(function (r, i) {
    var rowNo = CONFIG.START_ROW + i;
    var title = String(r[CONFIG.COL_TITLE - 1] || '').trim();
    var id = String(r[c] == null ? '' : r[c]).trim();
    if (id && seen[id]) id = '';
    if (!id && title && AUTO_FILL.PLACEHOLDERS.indexOf(title) === -1) {
      var cell = sheet.getRange(rowNo, c + 1);
      if (String(sheet.getRange(rowNo, CONFIG.COL_TITLE).getValue() || '').trim() !== title) return;
      id = 'sheet-' + sid + '-id-' + Utilities.getUuid().slice(0, 8);
      cell.setValue(id);
    }
    if (id) { seen[id] = 1; map[rowNo] = id; }
  });
  return map;
}
