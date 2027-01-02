/* OPS 2.0 단계판(실제 자료, 읽기 전용) — stage1.json 에 적힌 표와 열만 읽는다.
 * · 매출장부·통장·정산·원가는 이 묶음에 표 이름도 시트 연결 정보도 없어 화면이나 설정을 바꿔도 읽을 수 없다
 * · 시트에 쓰는 코드와 확인 표시를 저장하는 코드가 없다. 저장하는 값은 연결 스위치(LIVE) 하나뿐
 * · 브라우저에서 부를 수 있는 함수 4개: doGet, ops2Tables, ops2State, ops2Live */
function ops2On_() { return PropertiesService.getScriptProperties().getProperty('LIVE') === 'on'; }
function doGet() {
  if (!ops2Owner_()) return HtmlService.createHtmlOutput('<meta charset="utf-8"><p>접근할 수 없어요.</p>').setTitle('접근 불가');
  return HtmlService.createHtmlOutputFromFile('index').setTitle('SELECT-IN OPS 2.0').addMetaTag('viewport', 'width=device-width,initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
function ops2Tables(group) { ops2Need_(); if (!ops2On_()) return JSON.stringify({ off: true }); return JSON.stringify({ tables: ops2Tables_(String(group || '')) }); }
function ops2State() { ops2Need_(); return JSON.stringify({ store: {}, live: ops2On_(), build: typeof OPS2_BUILD === 'undefined' ? '' : OPS2_BUILD }); }
function ops2Live(on) { ops2Need_(); PropertiesService.getScriptProperties().setProperty('LIVE', on === true ? 'on' : 'off'); return JSON.stringify({ live: ops2On_() }); }
