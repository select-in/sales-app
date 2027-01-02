// node --test ops2/test/auth.test.mjs — 로그인·서명·쓰기 거부. Cloudflare·Google은 흉내 낸다(실제 배포 검증 아님)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const d = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = fs.mkdtempSync('/tmp/ops2-'); fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}'); for (const k of ['functions', 'lib']) fs.cpSync(path.join(d, k), path.join(tmp, k), { recursive: true });
const load = f => import(pathToFileURL(path.join(tmp, f)).href), F = await load('functions/api/[[path]].js'), W = await load('functions/_middleware.js'), A_ = await load('lib/auth.js'), KEY = 'k'.repeat(40), env = { ACCESS_TEAM: 'team', ACCESS_AUD: 'aud1', OWNERS: 'owner@example.com', GATE_URL: 'https://gate.test/exec', GATE_KEY: KEY };
const rsa = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), A = rsa(), B = rsa(), b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (o = {}, k = A, h = {}) => { const s = b({ alg: 'RS256', kid: 'a', ...h }) + '.' + b({ iss: 'https://team.cloudflareaccess.com', aud: ['aud1'], email: 'owner@example.com', exp: Date.now() / 1000 + 600, ...o }); return s + '.' + crypto.sign('RSA-SHA256', Buffer.from(s), k.privateKey).toString('base64url'); };

/* Apps Script 흉내 */
const props = { OPS2_KEY: KEY, BOOK_SALES: 'S', SKIP_SHOP_IDS: 'none' }, cache = {}, calls = [], lock = { held: false, fail: false, lose: false }; let certHits = 0;
const g = { console: { error() {} }, ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { if (!lock.lose) props[k] = v; }, setProperties: o => Object.assign(props, o) }) }, CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; } }) }, LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { if (lock.fail || lock.held) return false; return lock.held = true; }, releaseLock() { lock.held = false; } }) }, Utilities: { Charset: { UTF_8: 1 }, computeHmacSha256Signature: (m, k) => [...crypto.createHmac('sha256', k).update(m).digest()].map(x => x > 127 ? x - 256 : x) }, Sheets: { Spreadsheets: { Values: { get: (id, r) => { calls.push(r); throw new Error('내부 비밀 경로'); } } } } };
vm.createContext(g); for (const f of ['Gate.gs', 'Contract.gs', 'Read.gs', 'Code.gs']) vm.runInContext(fs.readFileSync(path.join(d, 'server', f), 'utf8'), g);
const gatePost = o => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(o) } }).t);
globalThis.fetch = async (u, o) => String(u).endsWith('/certs') ? (certHits++, Response.json({ keys: [{ kid: 'a', ...A.publicKey.export({ format: 'jwk' }) }] })) : Response.json(gatePost(JSON.parse(o.body)));
const call = (p, t, o = {}, e = env) => F.onRequest({ env: e, request: new Request('https://ops.test/api/' + p, { ...o, headers: { ...(t ? { 'cf-access-jwt-assertion': t } : {}), ...o.headers } }) });

test('로그인 없음·위조·만료·다른 앱·다른 발급자 → 401', async () => { for (const t of [null, 'a.b.c', jwt({}, B), jwt({ exp: 1 }), jwt({ aud: ['x'] }), jwt({ iss: 'https://evil.test' }), jwt({}, A, { alg: 'none' }), jwt({ email: '' })]) assert.equal((await call('tables?g=core', t)).status, 401); });
test('로그인했지만 대표 목록에 없으면 403', async () => assert.equal((await call('tables?g=core', jwt({ email: 'staff@example.com' }))).status, 403));
test('설정이 빠지면 열리지 않고 전부 거부(503)', async () => { for (const k of Object.keys(env)) assert.equal((await call('tables?g=core', jwt(), {}, { ...env, [k]: '' })).status, 503); });
test('대표는 읽을 수 있고 캐시에 남지 않는다. 내부 오류 문구는 새지 않는다', async () => { const r = await call('tables?g=core', jwt()); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /no-store/); const t = await r.text(); assert.ok(!t.includes('내부 비밀 경로')); assert.ok(JSON.parse(t).tables.ledger.err); });
test('없는 묶음·주소·쓰기 방식 거부', async () => { assert.equal((await call('tables?g=직원', jwt())).status, 400); assert.equal((await call('users', jwt())).status, 404); assert.equal((await call('tables?g=core', jwt(), { method: 'POST', body: '{}' })).status, 404); assert.equal((await call('state', jwt(), { method: 'DELETE' })).status, 404); });
test('확인 표시 저장: 다른 사이트에서 온 요청 거부, 정상 저장·복원, 정해진 칸만', async () => {
  const body = JSON.stringify({ store: { 'gs|가': { ack: 'x', title: '한글'.repeat(3000), evil: 1 } } }); assert.equal((await call('state', jwt(), { method: 'POST', body, headers: { origin: 'https://evil.test', 'x-ops2': '1' } })).status, 403);
  assert.equal((await call('state', jwt(), { method: 'POST', body, headers: { origin: 'https://ops.test', 'x-ops2': '1' } })).status, 200); const s = (await (await call('state', jwt())).json()).store; assert.equal(s['gs|가'].ack, 'x'); assert.equal(s['gs|가'].evil, undefined); assert.equal(s['gs|가'].title.length, 160);
});
test('자료 서버: 서명 없음·틀림·오래됨·재사용·짧은 키 거부', async () => {
  const q = await A_.sign(env, { action: 'state_get' }); assert.equal(gatePost({ p: '{"action":"tables"}' }).error, 'denied'); assert.equal(gatePost({ ...q, sig: '0'.repeat(64) }).error, 'denied'); assert.equal(gatePost({ ...q, p: '{"action":"state_put"}' }).error, 'denied'); assert.equal(gatePost({ ...q, ts: q.ts - 6e5 }).error, 'denied');
  assert.ok(gatePost(q).store); assert.equal(gatePost(q).error, 'denied'); const k = props.OPS2_KEY; props.OPS2_KEY = ''; assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'denied'); props.OPS2_KEY = k;
});
/* ===== 교차 검증 회귀 테스트 [1] 로그인·서명·실데이터 ===== */
test('[1] 화면 파일도 로그인 없이는 열리지 않는다', async () => {
  const go = (p, t) => W.onRequest({ env, request: new Request('https://ops.test' + p, { headers: t ? { 'cf-access-jwt-assertion': t } : {} }), next: () => new Response('파일') });
  for (const p of ['/', '/index.html', '/tables.json', '/core.js']) assert.equal((await go(p)).status, 401, p); assert.equal((await go('/', jwt({ email: 'staff@example.com' }))).status, 403); assert.equal(await (await go('/', jwt())).text(), '파일');
});
test('[1] 아직 유효하지 않은 증명·미래 발급·다른 종류·만료 시각 없음 → 거부', async () => { const n = Date.now() / 1000; for (const o of [{ nbf: n + 600 }, { iat: n + 600 }, { type: 'org' }, { exp: undefined }, { exp: '9999999999' }, { email: ['owner@example.com'] }]) assert.equal((await call('tables?g=core', jwt(o))).status, 401, JSON.stringify(o)); assert.equal((await call('state', jwt({ iat: n, nbf: n, type: 'app' }))).status, 200); });
test('[1] 모르는 키 번호로 인증 서버를 반복 호출하게 만들 수 없다', async () => { A_.resetCerts(); certHits = 0; for (let i = 0; i < 8; i++) assert.equal((await call('state', jwt({}, B, { kid: 'x' + i }))).status, 401); assert.equal(certHits, 1); assert.equal((await call('state', jwt())).status, 200); });
test('[1] 같은 서명이 동시에 여러 번 와도 한 번만 통과', async () => { const q = await A_.sign(env, { action: 'state_get' }), r = await Promise.all(Array.from({ length: 5 }, async () => gatePost(q))); assert.equal(r.filter(x => x.store).length, 1); });
test('[1] 잠금을 못 얻거나 기록 저장이 안 되면 통과시키지 않는다', async () => {
  lock.fail = true; assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'denied'); lock.fail = false;
  lock.lose = true; assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'denied'); lock.lose = false; assert.ok(gatePost(await A_.sign(env, { action: 'state_get' })).store);
});
test('[1] 60초 지난 서명·먼 미래 서명은 제대로 서명돼 있어도 거부, 용도 표시가 다른 서명도 거부', () => {
  const mkq = (ts, pre = 'ops2.v1.') => { const p = '{"action":"state_get"}', nonce = crypto.randomUUID(); return { ts, nonce, p, sig: crypto.createHmac('sha256', KEY).update(`${pre}${ts}.${nonce}.${p}`).digest('hex') }; }, n = Date.now();
  assert.ok(gatePost(mkq(n)).store); for (const q of [mkq(n - 61000), mkq(n + 31500), mkq(n, ''), mkq(n + .5)]) assert.equal(gatePost(q).error, 'denied');
});
test('[1] 저장된 확인 기록이 깨졌으면 빈 기록으로 돌려주지 않는다', async () => { const o = props.st_0; props.st_0 = '{깨짐'; assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'state_broken'); assert.equal((await call('state', jwt())).status, 502); props.st_0 = o; });
test('[1] 이중 수집 제외 설정이 없으면 매출을 내보내지 않고 오류로 알린다', async () => { const k = props.SKIP_SHOP_IDS, old = g.Sheets; delete props.SKIP_SHOP_IDS; g.Sheets = { Spreadsheets: { Values: { get: () => ({ values: [['x']] }) } } }; const t = await (await call('tables?g=core', jwt())).json(); assert.match(t.tables.ledger.err, /설정 없음/); props.SKIP_SHOP_IDS = k; g.Sheets = old; });
test('[1] 실데이터 묶음은 저장소 안에 만들 수 없고, 배포판은 저장본을 읽지 않는다', () => {
  const x = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' }); fs.writeFileSync(path.join(tmp, 'snap.json'), '{}');
  const a = x(path.join(d, 'tools/project-snapshot.mjs'), path.join(tmp, 'snap.json'), path.join(d, 'web/tables.json')), b = x(path.join(d, 'tools/build.mjs'), path.join(d, 'web/preview')); assert.notEqual(a.status, 0); assert.match(a.stderr, /저장소 밖/); assert.notEqual(b.status, 0); assert.match(b.stderr, /저장소 밖/);
  assert.ok(!fs.existsSync(path.join(d, 'web/tables.json'))); assert.match(fs.readFileSync(path.join(d, 'web/data.js'), 'utf8'), /mode === 'snapshot' \? json\('tables\.json'\)/);
});
test('[1] 사용한 서명 기록은 캐시가 비워져도 남고, 유효기간이 끝난 것만 지운다. 칸이 차면 새 요청을 거부', async () => {
  const q = await A_.sign(env, { action: 'state_get' }); assert.ok(gatePost(q).store); for (const k in cache) delete cache[k]; assert.equal(gatePost(q).error, 'denied');
  const n = Date.now(); props.nonces = JSON.stringify({ old: n - 1, live: n + 9e4 }); assert.ok(gatePost(await A_.sign(env, { action: 'state_get' })).store); const N = JSON.parse(props.nonces); assert.ok(!N.old && N.live);
  assert.ok(Object.values(N).every(x => x <= Date.now() + 96000)); props.nonces = JSON.stringify(Object.fromEntries(Array.from({ length: 120 }, (_, i) => ['n' + i, n + 9e4]))); assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'denied'); props.nonces = '{깨짐'; assert.equal(gatePost(await A_.sign(env, { action: 'state_get' })).error, 'denied'); delete props.nonces;
});
test('[1] 배포 묶음은 허용목록 파일만. 자료 파일이 섞이거나 안에 실데이터가 있으면 빌드가 멈춘다', () => {
  const chk = (n, f) => { const o = path.join(tmp, 'pub' + n); fs.cpSync(path.join(d, 'web'), o, { recursive: true }); f(o); return spawnSync(process.execPath, [path.join(d, 'tools/build.mjs'), '--check', o], { encoding: 'utf8' }); };
  assert.equal(chk(0, () => {}).status, 0); assert.match(chk(1, o => fs.writeFileSync(path.join(o, 'tables.json'), '{}')).stderr, /허용목록에 없는 파일/); assert.match(chk(2, o => fs.appendFileSync(path.join(o, 'data.js'), '\nvar T={"rows":[["2026-01-01",1]]}')).stderr, /실데이터/); assert.match(chk(3, o => fs.appendFileSync(path.join(o, 'app.js'), '\n// 가짜' + '@' + 'example.com'.replace(/^/, 'a@'))).stderr, /실데이터/); assert.match(chk(4, o => fs.rmSync(path.join(o, 'gate.js'))).stderr, /배포 파일 없음/);
});
test('권한은 시트 읽기 하나뿐이고, 코드에 시트 쓰기·메일·외부 발송이 없다', () => { assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'server/appsscript.json'))).oauthScopes, ['https://www.googleapis.com/auth/spreadsheets.readonly']); const c = fs.readFileSync(path.join(d, 'server/Code.gs'), 'utf8') + fs.readFileSync(path.join(d, 'server/Gate.gs'), 'utf8') + fs.readFileSync(path.join(d, 'server/Read.gs'), 'utf8') + fs.readFileSync(path.join(d, 'gas/App.gs'), 'utf8'); assert.ok(!/setValue|appendRow|\.update\(|batchUpdate|MailApp|GmailApp|UrlFetchApp|SpreadsheetApp/.test(c)); });
test('저장소에 시트 ID·이메일·키·판매계정·실데이터 파일이 없다', () => { const bad = []; const walk = p => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, f.name); if (f.isDirectory()) walk(q); else { const t = fs.readFileSync(q, 'utf8'); if (/\b1[A-Za-z0-9_-]{43}\b|sk-an[t]-|[a-z0-9._]+@(gmail|naver|select-in|hanmail)\.com|\bncp_[a-z0-9]{4,}/.test(t) || /^(tables|books|snap.*)\.json$|\.(xlsx|csv|pdf|png)$/.test(f.name)) bad.push(f.name); } } }; walk(d); assert.deepEqual(bad, []); });
