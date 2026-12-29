// ops.select-in.com/api/* — 로그인 검사 뒤 서명해서 읽기 전용 자료 서버로 전달한다. 검사는 lib/auth.js.
import { J, SAFE, guard, sign } from '../../lib/auth.js';
const GROUPS = ['core', 'goods', 'gongu', 'source'];
/* 자료 묶음은 몇 MB라 풀었다 다시 묶으면 무료 요금제의 CPU 한도(요청당 10ms)를 넘는다. 첫 조각만 보고 정상 자료면 그대로 흘려보낸다.
 * 정해진 시작 모양이 아니면(오류, 구글 로그인·안내 화면 등) 내용을 전달하지 않는다 */
export async function relay(r) {
  if (!r.ok || !r.body) { await r.body?.cancel(); return J({ error: '자료 서버 응답 없음' }, 502); }
  const rd = r.body.getReader(), got = []; let head = '';
  while (head.length < 12) { const x = await rd.read(); if (x.done) break; got.push(x.value); head += new TextDecoder().decode(x.value.slice(0, 64)); }
  if (!/^\{"(tables|store|ok)":/.test(head)) { await rd.cancel(); return J({ error: '자료 서버 거부' }, 502); }
  rd.releaseLock(); const { readable, writable } = new TransformStream();
  const run = async () => { const w = writable.getWriter(); try { for (const c of got) await w.write(c); w.releaseLock(); await r.body.pipeTo(writable); } catch (e) { await writable.abort?.(e).catch(() => {}); } };
  run(); return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', ...SAFE } });
}
export async function onRequest({ request, env }) {
  const no = await guard(request, env); if (no) return no;                 // 미들웨어가 빠져도 여기서 한 번 더 막는다
  const u = new URL(request.url), path = u.pathname.replace(/^\/api\//, ''); let payload;
  if (path === 'tables' && request.method === 'GET') { const g = u.searchParams.get('g'); if (!GROUPS.includes(g)) return J({ error: '없는 자료' }, 400); payload = { action: 'tables', group: g }; }
  else if (path === 'state' && request.method === 'GET') payload = { action: 'state_get' };
  else if (path === 'state' && request.method === 'POST') {
    if (request.headers.get('origin') !== u.origin || request.headers.get('x-ops2') !== '1') return J({ error: '허용되지 않은 요청' }, 403);
    const t = await request.text(); if (t.length > 250000) return J({ error: '너무 큼' }, 413);
    try { payload = { action: 'state_put', store: JSON.parse(t).store }; } catch { return J({ error: '형식 오류' }, 400); }
  } else return J({ error: '없는 주소' }, 404);
  try { return await relay(await fetch(env.GATE_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await sign(env, payload)), signal: AbortSignal.timeout(90000) })); } catch { return J({ error: '자료 서버 응답 없음' }, 502); }
}
