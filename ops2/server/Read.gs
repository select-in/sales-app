/* 시트 읽기와 확인 표시 저장. 두 배포 방식(server/Code.gs = Cloudflare 뒤 자료 서버, gas/App.gs = 구글 로그인 웹앱)이 함께 쓴다.
 * 연결 정보(시트 ID, 제외 계정)는 저장소에 없다. 비공개 설치본에만 있는 OPS2_PRIVATE 또는 스크립트 속성에서 읽는다 */
function ops2Conf_(k) { var v = typeof OPS2_PRIVATE === 'undefined' ? null : OPS2_PRIVATE[k]; return v == null ? PropertiesService.getScriptProperties().getProperty(k) : String(v); }
function ops2Tables_(group) {
  var out = {}, S = OPS2_CONTRACT.sources, sk = ops2Conf_('SKIP_SHOP_IDS');
  var ctx = { skip: sk ? (sk.trim() === 'none' ? [] : sk.split(',').map(function (x) { return x.trim(); }).filter(String)) : null };
  Object.keys(S).filter(function (k) { return S[k].group === group; }).forEach(function (k) {
    var s = S[k];
    try {
      var id = ops2Conf_('BOOK_' + s.book); if (!id) throw new Error('시트 연결 정보 없음');
      var v = Sheets.Spreadsheets.Values.get(id, "'" + s.tab + "'!" + (s.raw || s.range || 'A1:AZ'), { valueRenderOption: 'FORMATTED_VALUE' }).values || [];
      out[k] = OPS2_GATE.project(s, v, ctx);
    } catch (x) { console.error(k, x); out[k] = { err: /머리글|시트 연결|설정 없음|비어 있음/.test(x.message) ? x.message : '시트를 읽지 못함' }; }
    out[k].tab = s.tab;
  });
  return out;
}
/* 속성 한 칸은 9KB까지라 나눠 담는다 */
function ops2StateGet_() {
  var P = PropertiesService.getScriptProperties(), n = Number(P.getProperty('st_n') || 0), t = '';
  for (var i = 0; i < n; i++) t += P.getProperty('st_' + i) || '';
  try { return t ? JSON.parse(t) : {}; } catch (e) { return null; }   // 깨졌으면 빈 기록으로 속이지 않는다(그대로 저장되면 예전 기록이 사라짐)
}
function ops2StatePut_(store) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) return { error: 'bad_store' };
  var ok = {}, F = ['first', 'ack', 'again', 'lv', 'title', 'menu', 'owner', 'gone', 'res', 'ref'];
  Object.keys(store).slice(0, 1000).forEach(function (id) { var o = {}; F.forEach(function (f) { if (store[id] && store[id][f] != null) o[f] = String(store[id][f]).slice(0, 160); }); ok[String(id).slice(0, 200)] = o; });
  var t = JSON.stringify(ok), L = []; for (var i = 0; i < t.length; i += 2800) L.push(t.slice(i, i + 2800));   // 한글 3바이트 기준 9KB 이하
  if (L.length > 100) return { error: 'too_big' };
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var P = PropertiesService.getScriptProperties(), v = { st_n: String(L.length) }; L.forEach(function (x, i) { v['st_' + i] = x; }); P.setProperties(v); } finally { lock.releaseLock(); }
  return { ok: true };
}
