/* OPS 2.0 1차 테스트판 — 로그인과 화면만 확인한다. 실제 자료를 읽는 코드가 이 파일 묶음에 아예 없다.
 * · 시트 읽기 코드(server/Read.gs)·시트 ID·시트 권한 없음. 스위치도 없어 화면이나 설정으로 실제 자료를 켤 수 없다
 * · 쓰는 구글 기능은 로그인 이메일 확인(Session)과 화면 내보내기(HtmlService) 둘뿐. 아무것도 저장하지 않는다
 * · 브라우저에서 부를 수 있는 함수 4개: doGet, ops2Tables, ops2State, ops2Save */
function ops2Conf_(k) { return typeof OPS2_PRIVATE !== 'undefined' && k === 'OWNER' ? OPS2_PRIVATE.OWNER : null; }
function doGet() {
  if (!ops2Owner_()) return HtmlService.createHtmlOutput('<meta charset="utf-8"><p>접근할 수 없어요.</p>').setTitle('접근 불가');
  return HtmlService.createHtmlOutputFromFile('index').setTitle('SELECT-IN OPS 2.0 테스트판').addMetaTag('viewport', 'width=device-width,initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
function ops2Tables(group) { ops2Need_(); return JSON.stringify({ tables: ops2DemoTables_(String(group || ''), new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)), demo: true }); }
function ops2State() { ops2Need_(); return JSON.stringify({ store: {}, demo: true, live: false, build: typeof OPS2_BUILD === 'undefined' ? '' : OPS2_BUILD }); }
function ops2Save() { ops2Need_(); return JSON.stringify({ ok: true, demo: true }); }
