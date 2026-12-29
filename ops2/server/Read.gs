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
/* 속성 한 칸은 9KB까지라 나눠 담는다. 칸 수·전체 길이·내용 합을 함께 적어, 한 칸이라도 없거나 바뀌거나 섞이면 정상 기록으로 보지 않는다 */
function ops2Sum_(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0; } return h.toString(16); }
/* 돌려주는 값: 기록(없으면 빈 기록) 또는 null = 기록이 불완전함. null 이면 화면은 읽기 전용이 되고 저장도 거부한다 */
function ops2StateGet_() {
  try {
    var P = PropertiesService.getScriptProperties(), raw = P.getProperty('st_meta'), t = '';
    if (raw == null) return P.getProperty('st_0') == null && P.getProperty('st_n') == null ? {} : null;      // 목차만 사라졌으면 「기록 없음」이 아니라 불완전
    var m = JSON.parse(raw); if (!m || !(m.n >= 1 && m.n <= 100 && m.n % 1 === 0)) return null;
    for (var i = 0; i < m.n; i++) { var c = P.getProperty('st_' + i); if (c == null || c === '') return null; t += c; }
    if (t.length !== m.len || ops2Sum_(t) !== m.sum) return null;
    var o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch (e) { return null; }
}
function ops2StatePut_(store) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) return { error: 'bad_store' };
  var ok = {}, F = ['first', 'ack', 'again', 'lv', 'title', 'menu', 'owner', 'gone', 'res', 'ref'];
  Object.keys(store).slice(0, 1000).forEach(function (id) { var o = {}; F.forEach(function (f) { if (store[id] && store[id][f] != null) o[f] = String(store[id][f]).slice(0, 160); }); ok[String(id).slice(0, 200)] = o; });
  var t = JSON.stringify(ok), L = []; for (var i = 0; i < t.length; i += 2800) L.push(t.slice(i, i + 2800));   // 한글 3바이트 기준 9KB 이하
  if (L.length > 100) return { error: 'too_big' };
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (ops2StateGet_() === null) return { error: 'state_broken' };      // 불완전한 기록 위에 덮어쓰면 예전 기록을 영영 잃는다
    var v = { st_meta: JSON.stringify({ n: L.length, len: t.length, sum: ops2Sum_(t) }) }; L.forEach(function (x, i) { v['st_' + i] = x; }); PropertiesService.getScriptProperties().setProperties(v); if (ops2StateGet_() === null) return { error: 'state_broken' };
  } finally { lock.releaseLock(); }
  return { ok: true };
}
