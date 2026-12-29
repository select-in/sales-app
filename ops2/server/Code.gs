/* OPS 2.0 읽기 전용 자료 서버 — 기존 「셀렉트인 OPS」와 별개의 새 Apps Script 프로젝트로 둔다.
 * · 권한(appsscript.json)이 spreadsheets.readonly 하나라 코드가 잘못돼도 시트를 고칠 수 없다.
 * · 주소는 공개돼도 서명(HMAC) 없는 요청은 모두 거부한다. 키는 스크립트 속성 OPS2_KEY 와 Cloudflare 비밀값에만 둔다.
 * · 스크립트 속성: OPS2_KEY(32자 이상), BOOK_SALES, BOOK_OPSDB, BOOK_GONGU, BOOK_B2C, BOOK_IGMON, BOOK_ORDER(시트 ID), SKIP_SHOP_IDS(이중 수집이라 뺄 쇼핑몰ID, 쉼표 구분. 없으면 none)
 * · 확인 표시(알림을 봤다는 기록)만 스크립트 속성에 저장한다. 시트·외부 발송 기능 없음. */
var OPS2_OLD = 60000, OPS2_AHEAD = 30000;   // 서명 유효: 과거 60초, 시계 오차로 미래 30초까지
function doGet() { return ops2Out_({ ok: true }); }
function doPost(e) {
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!ops2Auth_(q)) return ops2Out_({ error: 'denied' });
    var p = JSON.parse(q.p);
    if (p.action === 'tables') return ops2Out_({ tables: ops2Tables_(String(p.group || '')) });
    if (p.action === 'state_get') { var st = ops2StateGet_(); return ops2Out_(st ? { store: st } : { error: 'state_broken' }); }
    if (p.action === 'state_put') return ops2Out_(ops2StatePut_(p.store));
    return ops2Out_({ error: 'unknown_action' });
  } catch (x) { console.error(x); return ops2Out_({ error: 'server' }); }   // 내부 오류 내용은 밖으로 내보내지 않는다
}
function ops2Out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ops2Auth_(q) {
  var key = PropertiesService.getScriptProperties().getProperty('OPS2_KEY') || '', ts = Number(q && q.ts), age = Date.now() - ts;
  if (key.length < 32 || typeof q.p !== 'string' || typeof q.sig !== 'string' || !/^[\w-]{16,64}$/.test(String(q.nonce)) || !Number.isInteger(ts) || age > OPS2_OLD || age < -OPS2_AHEAD) return false;
  var want = Utilities.computeHmacSha256Signature('ops2.v1.' + ts + '.' + q.nonce + '.' + q.p, key, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var bad = want.length ^ q.sig.length; for (var i = 0; i < want.length; i++) bad |= want.charCodeAt(i) ^ (q.sig.charCodeAt(i) || 0);
  if (bad) return false;
  return ops2Once_(String(q.nonce), ts);
}
/* 같은 요청은 한 번만. 확인과 기록을 잠금 안에서 함께 해 동시에 온 두 요청 중 하나만 통과시킨다. 잠금·저장이 안 되면 거부한다 */
function ops2Once_(nonce, ts) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return false;
  try {
    // 캐시는 유효기간 전에도 비워질 수 있어 속성에 적는다. 서명이 살아 있는 동안은 반드시 남고, 끝난 것만 지운다
    var P = PropertiesService.getScriptProperties(), now = Date.now(), t = P.getProperty('nonces'), N = t ? JSON.parse(t) : {}, live = {}, n = 0;
    Object.keys(N).forEach(function (k) { if (N[k] >= now) { live[k] = N[k]; n++; } });
    if (live[nonce] || n >= 120) return false;                  // 칸(9KB)이 차면 오래된 것을 밀어내지 않고 새 요청을 거부한다
    live[nonce] = ts + OPS2_OLD + 5000;
    var v = JSON.stringify(live); P.setProperty('nonces', v);
    return P.getProperty('nonces') === v;
  } catch (e) { return false; } finally { lock.releaseLock(); }
}
