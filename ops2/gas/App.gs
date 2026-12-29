/* OPS 2.0 구글 로그인 웹앱 — 기존 OPS와 별개의 새 Apps Script 프로젝트. 카드·외부 서버·새 키가 필요 없다.
 * 잠금 두 겹:
 *  ① appsscript.json 의 access = MYSELF: 배포한 구글 계정으로 로그인한 사람만 구글이 들여보낸다
 *  ② ops2Owner_(): 들어온 계정 = 배포한 계정 = 승인된 대표 계정일 때만 화면과 자료를 준다. 배포 창에서 「모든 사용자」로 잘못 골라도 남의 이메일은 빈칸이거나 달라서 거부된다
 * 브라우저에서 부를 수 있는 함수는 이름 끝에 _ 가 없는 것뿐: doGet, ops2Tables, ops2State, ops2Save, ops2Live */
function ops2Mail_(u) { try { return String(u.getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; } }
function ops2Owner_() {
  var ok = String(ops2Conf_('OWNER') || '').trim().toLowerCase(), me = ops2Mail_(Session.getActiveUser()), run = ops2Mail_(Session.getEffectiveUser());
  return /^[^@\s,]+@[^@\s,]+$/.test(ok) && me === ok && run === ok;
}
function ops2Need_() { if (!ops2Owner_()) throw new Error('denied'); }
/* 자료 연결 스위치. 설치 직후는 꺼짐: 접근 시험이 끝나기 전에는 시트를 읽지 않는다. 문제가 생기면 화면에서 바로 끈다 */
function ops2On_() { return PropertiesService.getScriptProperties().getProperty('LIVE') === 'on'; }
function doGet() {
  if (!ops2Owner_()) return HtmlService.createHtmlOutput('<meta charset="utf-8"><p>접근할 수 없어요.</p>').setTitle('접근 불가');
  return HtmlService.createHtmlOutputFromFile('index').setTitle('SELECT-IN OPS 2.0').addMetaTag('viewport', 'width=device-width,initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
function ops2Tables(group) { ops2Need_(); if (!ops2On_()) return JSON.stringify({ off: true }); return JSON.stringify({ tables: ops2Tables_(String(group || '')) }); }
function ops2State() { ops2Need_(); var s = ops2StateGet_(); return JSON.stringify({ store: s, broken: !s, live: ops2On_(), build: typeof OPS2_BUILD === 'undefined' ? '' : OPS2_BUILD }); }
function ops2Save(json) { ops2Need_(); return JSON.stringify(ops2StatePut_(JSON.parse(String(json)))); }
function ops2Live(on) { ops2Need_(); PropertiesService.getScriptProperties().setProperty('LIVE', on === true ? 'on' : 'off'); return JSON.stringify({ live: ops2On_() }); }
