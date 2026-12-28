/* OPS 2.0 읽기 전용 자료 서버 — 기존 「셀렉트인 OPS」와 별개의 새 Apps Script 프로젝트로 둔다.
 * · 권한(appsscript.json)이 spreadsheets.readonly 하나라 코드가 잘못돼도 시트를 고칠 수 없다.
 * · 주소는 공개돼도 서명(HMAC) 없는 요청은 모두 거부한다. 키는 스크립트 속성 OPS2_KEY 와 Cloudflare 비밀값에만 둔다.
 * · 스크립트 속성: OPS2_KEY(32자 이상), BOOK_SALES, BOOK_OPSDB, BOOK_GONGU, BOOK_B2C, BOOK_IGMON, BOOK_ORDER(시트 ID)
 * · 확인 표시(알림을 봤다는 기록)만 스크립트 속성에 저장한다. 시트·외부 발송 기능 없음. */
var OPS2_SKEW = 120000;   // 서명 유효 시간 2분
function doGet() { return ops2Out_({ ok: true, service: 'ops2-readonly' }); }
function doPost(e) {
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!ops2Auth_(q)) return ops2Out_({ error: 'denied' });
    var p = JSON.parse(q.p);
    if (p.action === 'tables') return ops2Out_({ tables: ops2Tables_(String(p.group || '')) });
    if (p.action === 'state_get') return ops2Out_({ store: ops2StateGet_() });
    if (p.action === 'state_put') return ops2Out_(ops2StatePut_(p.store));
    return ops2Out_({ error: 'unknown_action' });
  } catch (x) { console.error(x); return ops2Out_({ error: 'server' }); }   // 내부 오류 내용은 밖으로 내보내지 않는다
}
function ops2Out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ops2Auth_(q) {
  var key = PropertiesService.getScriptProperties().getProperty('OPS2_KEY') || '';
  if (key.length < 32 || typeof q.p !== 'string' || typeof q.sig !== 'string' || !/^[\w-]{16,64}$/.test(String(q.nonce)) || !(Math.abs(Date.now() - Number(q.ts)) < OPS2_SKEW)) return false;
  var want = Utilities.computeHmacSha256Signature(q.ts + '.' + q.nonce + '.' + q.p, key, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var bad = want.length ^ q.sig.length; for (var i = 0; i < want.length; i++) bad |= want.charCodeAt(i) ^ (q.sig.charCodeAt(i) || 0);
  if (bad) return false;
  var c = CacheService.getScriptCache(), n = 'n_' + q.nonce; if (c.get(n)) return false; c.put(n, '1', 300);   // 같은 요청 재사용 거부
  return true;
}
function ops2Tables_(group) {
  var P = PropertiesService.getScriptProperties(), out = {}, S = OPS2_CONTRACT.sources;
  Object.keys(S).filter(function (k) { return S[k].group === group; }).forEach(function (k) {
    var s = S[k];
    try {
      var id = P.getProperty('BOOK_' + s.book); if (!id) throw new Error('시트 연결 정보 없음');
      var v = Sheets.Spreadsheets.Values.get(id, "'" + s.tab + "'!" + (s.raw || 'A1:AZ'), { valueRenderOption: 'FORMATTED_VALUE' }).values || [];
      out[k] = OPS2_GATE.project(s, v);
    } catch (x) { console.error(k, x); out[k] = { err: /머리글|시트 연결/.test(x.message) ? x.message : '시트를 읽지 못함' }; }
    out[k].tab = s.tab;
  });
  return out;
}
/* 속성 한 칸은 9KB까지라 나눠 담는다 */
function ops2StateGet_() {
  var P = PropertiesService.getScriptProperties(), n = Number(P.getProperty('st_n') || 0), t = '';
  for (var i = 0; i < n; i++) t += P.getProperty('st_' + i) || '';
  try { return t ? JSON.parse(t) : {}; } catch (e) { return {}; }
}
function ops2StatePut_(store) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) return { error: 'bad_store' };
  var ok = {}, F = ['first', 'ack', 'again', 'lv', 'title', 'menu', 'owner', 'gone'];
  Object.keys(store).slice(0, 1000).forEach(function (id) { var o = {}; F.forEach(function (f) { if (store[id] && store[id][f] != null) o[f] = String(store[id][f]).slice(0, 160); }); ok[String(id).slice(0, 200)] = o; });
  var t = JSON.stringify(ok), L = []; for (var i = 0; i < t.length; i += 2800) L.push(t.slice(i, i + 2800));   // 한글 3바이트 기준 9KB 이하
  if (L.length > 100) return { error: 'too_big' };
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var P = PropertiesService.getScriptProperties(), v = { st_n: String(L.length) }; L.forEach(function (x, i) { v['st_' + i] = x; }); P.setProperties(v); } finally { lock.releaseLock(); }
  return { ok: true };
}
