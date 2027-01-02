// 릴리스 도구(Cloudflare 방식. 카드 등록이 승인되지 않아 보류 중). 저장소가 공개라 실행 기록도 공개된다 → 주소·이메일·프로젝트 이름·키를 절대 출력하지 않고 통과/실패만 남긴다.
//   node release.mjs preflight   배포 직전: 프로젝트·로그인 설정이 안전한지
//   node release.mjs deploy      배포(프로덕션 가지만) → 접근 시험 → 실패하면 직전 배포로 되돌리고, 되돌아갔는지까지 확인
// 환경값: CF_TOKEN CF_ACCOUNT CF_PROJECT CF_OWNERS(승인된 대표 이메일, 쉼표 구분) — 모두 GitHub Environment 비밀값, GITHUB_SHA
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const d = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SECRET = ['GATE_URL', 'GATE_KEY'], PLAIN = ['ACCESS_TEAM', 'ACCESS_AUD', 'OWNERS'];
const empty = v => v == null || v === false || v === '' || (typeof v === 'object' && !Object.keys(v).length), list = t => [...new Set(String(t || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean))].sort(), same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/* 허용목록: 여기 없는 설정이 켜져 있으면 뜻을 몰라도 배포하지 않는다 */
const CONF_OK = ['fail_open', 'env_vars', 'compatibility_date', 'compatibility_flags', 'always_use_latest_compatibility_date', 'build_image_major_version', 'usage_model', 'placement', 'limits'];
const APP_OK = ['id', 'uid', 'name', 'type', 'aud', 'created_at', 'updated_at', 'domain', 'domain_type', 'self_hosted_domains', 'destinations', 'policies', 'session_duration', 'allowed_idps', 'auto_redirect_to_identity', 'app_launcher_visible', 'app_launcher_logo_url', 'logo_url', 'enable_binding_cookie', 'http_only_cookie_attribute', 'same_site_cookie_attribute', 'custom_deny_message', 'custom_deny_url', 'custom_non_identity_deny_url', 'tags', 'scim_config', 'path_cookie_attribute'];
const POL_OK = ['id', 'uid', 'name', 'decision', 'include', 'exclude', 'require', 'precedence', 'created_at', 'updated_at', 'session_duration', 'reusable', 'app_count'];
/* 설정이 안전한지 판정(순수 함수). want = { owners: 승인된 대표 이메일, team: 로그인 팀 이름 }. 문제 목록을 돌려주고, 하나라도 있으면 배포하지 않는다 */
export function problems(project, apps, want = {}) {
  const P = []; if (!project) return ['프로젝트를 읽지 못함']; const c = project.deployment_configs || {}, host = String(project.subdomain || ''), need = [host, '*.' + host], own = list(want.owners), v = c.production?.env_vars || {};
  if (!own.length || own.some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) P.push('승인된 대표 계정이 정해지지 않음'); if (!want.team) P.push('로그인 팀 이름을 확인하지 못함');
  if (!/^[a-z0-9-]+\.pages\.dev$/.test(host)) P.push('무료 pages.dev 주소가 아님');
  if (!Array.isArray(project.domains) || project.domains.some(x => x !== host)) P.push('기본 주소 말고 다른 접속 도메인이 연결됨(또는 목록을 읽지 못함)');
  if (project.source) P.push('저장소 자동 배포가 켜져 있음(검증 안 된 커밋이 나갈 수 있음)'); if (project.production_branch !== 'production') P.push('프로덕션 가지 이름이 다름');
  for (const e of ['production', 'preview']) { if (c[e]?.fail_open !== false) P.push(e + ': 한도 소진 때 열리도록(fail open) 되어 있음'); for (const k in c[e] || {}) if (!CONF_OK.includes(k) && !empty(c[e][k])) P.push(e + ': 허용목록에 없는 설정 ' + k); if (!['', undefined, null, 'standard'].includes(c[e]?.usage_model)) P.push(e + ': 유료 사용 방식'); }
  for (const k of SECRET) if (!v[k]) P.push('프로덕션 값 없음: ' + k); else if (v[k].type !== 'secret_text') P.push('암호화되지 않음: ' + k);
  for (const k of PLAIN) if (!v[k]) P.push('프로덕션 값 없음: ' + k); else if (v[k].type !== 'plain_text' || !v[k].value) P.push('내용을 대조할 수 없음(일반 값으로 넣어야 함): ' + k);
  for (const k in v) if (!SECRET.includes(k) && !PLAIN.includes(k)) P.push('모르는 프로덕션 값이 있음'); if (Object.keys(c.preview?.env_vars || {}).length) P.push('preview에 값이 들어 있음(비워 둬야 함)');
  if (v.OWNERS?.value && !same(list(v.OWNERS.value), own)) P.push('화면이 허용하는 계정이 승인된 대표 계정과 다름'); if (v.ACCESS_TEAM?.value && v.ACCESS_TEAM.value !== want.team) P.push('로그인 팀 이름이 다름');
  if (!Array.isArray(apps)) return P.concat('로그인 앱 목록을 읽지 못함');
  const hosts = a => [...(a.destinations || []).map(x => x.uri || x.hostname || ''), ...(a.self_hosted_domains || []), a.domain].filter(Boolean).map(x => String(x).toLowerCase().replace(/^https?:\/\//, '').replace(/\/\*?$/, ''));
  const re = p => new RegExp('^' + p.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'), near = h => { const q = h.split('/')[0]; return q === host || q.endsWith('.' + host) || re(q).test(host) || re(q).test('x.' + host); };
  const mine = apps.filter(a => hosts(a).some(near));
  if (mine.length !== 1) P.push(mine.length ? '같은 주소에 걸린 로그인 앱이 여러 개' : '로그인 보호가 없음');
  for (const a of mine) {
    const H = [...new Set(hosts(a))]; if (!H.includes(need[0])) P.push('기본 주소에 로그인 보호가 없음'); if (!H.includes(need[1])) P.push('배포별 주소에 로그인 보호가 없음'); if (H.some(h => !need.includes(h))) P.push('로그인 앱에 다른 주소나 일부 경로가 섞여 있음'); if ((a.destinations || []).some(x => x.type && x.type !== 'public')) P.push('공개 주소가 아닌 대상이 섞여 있음');
    if (a.type !== 'self_hosted') P.push('로그인 앱 종류가 다름'); if (!a.aud || v.ACCESS_AUD?.value !== a.aud) P.push('화면이 확인하는 로그인 앱과 실제 로그인 앱이 다름');
    for (const k in a) if (!APP_OK.includes(k) && !empty(a[k])) P.push('로그인 앱에 허용목록에 없는 설정: ' + k); const hr = /^(\d+)h$/.exec(a.session_duration || ''); if (!(hr && +hr[1] <= 24) && !/^\d+m$/.test(a.session_duration || '')) P.push('로그인 유지 시간이 24시간을 넘거나 정해지지 않음');
    const all = []; if (!(a.policies || []).length) P.push('로그인 규칙이 없음');
    for (const p of a.policies || []) { if (p.decision !== 'allow') P.push('허용 규칙이 아닌 규칙이 있음'); for (const k in p) if (!POL_OK.includes(k) && !empty(p[k])) P.push('로그인 규칙에 허용목록에 없는 설정: ' + k); if (!(p.include || []).length) P.push('허용 대상이 비어 있음'); for (const x of p.include || []) { const k = Object.keys(x); if (k.length !== 1 || k[0] !== 'email' || typeof x.email?.email !== 'string') P.push('이메일을 하나씩 지정하지 않은 허용 규칙이 있음'); else all.push(x.email.email); } }
    if (!same(list(all.join(',')), own)) P.push('실제 로그인 허용 계정이 승인된 대표 계정과 다름');
  }
  return [...new Set(P)];
}
/* 로그인 없는 요청 하나의 판정: 반드시 우리 팀의 Cloudflare 로그인 화면으로 보내져야 한다 */
export const closed = (status, location, body, team) => { let u; try { u = new URL(location); } catch { return false; } return [301, 302, 303, 307].includes(status) && u.protocol === 'https:' && (team ? u.hostname === team + '.cloudflareaccess.com' : /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(u.hostname)) && !/SELECT-IN|OPS2_|"tables"|"store"/.test(body || ''); };
export const PATHS = ['/', '/index.html', '/app.js', '/core.js', '/data.js', '/contract.js', '/gate.js', '/tables.json', '/api/state', '/api/tables?g=core', '/api/tables?g=goods', '/_headers'];
/* 배포 절차. 바깥과 닿는 것(api·fetch·배포 명령·기다리기·기록)은 모두 밖에서 받아 가짜로 시험할 수 있다. 돌려주는 값: { ok, state } */
export function flow({ api, get, ship, wait, say, project: name, owners }) {
  const pj = '/pages/projects/' + name, read = async () => { const pr = await api(pj), all = []; for (let i = 1; i < 50; i++) { const L = await api('/access/apps?per_page=100&page=' + i); if (!Array.isArray(L)) throw new Error('목록'); all.push(...L); if (L.length < 100) break; } for (const a of all) if (!a.policies?.length) a.policies = await api('/access/apps/' + a.id + '/policies'); const org = await api('/access/organizations'); return { pr, all, team: String(org?.auth_domain || '').replace(/\.cloudflareaccess\.com$/, '') }; };
  const preflight = async () => { let S; try { S = await read(); } catch { say('배포 중단: 설정을 읽지 못함'); return null; } const P = problems(S.pr, S.all, { owners, team: S.team }); if (P.length) { say('배포 중단\n- ' + P.join('\n- ')); return null; } say('배포 전 설정 점검 통과'); return S; };
  const leaks = async (hosts, team) => { const bad = []; for (const [i, h] of hosts.entries()) for (const p of PATHS) for (const m of ['GET', 'POST']) { let ok = false, st = '응답 없음'; try { const r = await get('https://' + h + p, m); st = r.status; ok = closed(r.status, r.location, r.body, team); } catch {} if (!ok) bad.push((i ? '배포별 ' : '기본 ') + m + ' ' + p + ' ' + st); } return bad; };
  const live = async () => (await api(pj)).canonical_deployment || null;
  /* 되돌리기: 요청이 성공했다는 답만 믿지 않고 실제로 이전 배포가 서비스 중인지, 다시 닫혔는지까지 본다 */
  const back = async (before, S) => {
    if (!before) { say('되돌릴 이전 배포가 없음 → Cloudflare에서 프로젝트를 멈춰야 함'); return { ok: false, state: 'open' }; }
    for (let i = 0; i < 3; i++) { try { if ((await live())?.id === before.id) break; await api(pj + '/deployments/' + before.id + '/rollback', 'POST'); } catch {} await wait(5000); }
    let id = ''; try { id = (await live())?.id; } catch {} if (id !== before.id) { say('되돌리기 실패 → Cloudflare에서 직접 이전 배포로 돌려야 함'); return { ok: false, state: 'open' }; }
    const bad = await leaks([S.pr.subdomain, new URL(before.url).host], S.team); if (bad.length) { say('이전 배포로 돌아갔지만 접근 시험이 계속 실패 → Cloudflare에서 프로젝트를 멈춰야 함'); return { ok: false, state: 'open' }; }
    say('이전 배포로 되돌아갔고 접근 시험도 통과함'); return { ok: false, state: 'rolled_back' };
  };
  const deploy = async () => {
    const S = await preflight(); if (!S) return { ok: false, state: 'blocked' }; const before = S.pr.canonical_deployment || null; let done = false; try { done = await ship(); } catch {} 
    let now = null; try { now = await live(); } catch {} 
    if (!done || !now || now.id === before?.id) { say('배포 명령 실패(자세한 내용은 공개 기록에 남기지 않음)'); if (now && now.id === before?.id) return { ok: false, state: 'unchanged' }; if (!before && !now) return { ok: false, state: 'unchanged' }; return back(before, S); }
    await wait(15000); const S2 = await preflight(), bad = await leaks([S.pr.subdomain, new URL(now.url).host], S.team);      // 배포하는 사이 설정이 바뀌었을 수 있어 한 번 더 본다
    if (S2 && !bad.length) { say('배포 후 접근 시험 통과: 기본·배포별 주소의 모든 화면·API가 로그인 없이 열리지 않음'); return { ok: true, state: 'live' }; }
    say('배포 후 시험 실패 → 되돌림' + (bad.length ? '\n- ' + bad.slice(0, 20).join('\n- ') : '')); return back(before, S);
  };
  return { preflight, deploy };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const E = process.env; for (const k of ['CF_TOKEN', 'CF_ACCOUNT', 'CF_PROJECT', 'CF_OWNERS']) if (!E[k]) { console.error('배포 비밀값이 없어 중단'); process.exit(1); }
  const F = flow({ project: E.CF_PROJECT, owners: E.CF_OWNERS, say: t => console.log(t), wait: ms => new Promise(z => setTimeout(z, ms)),
    api: async (p, method = 'GET') => { const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + E.CF_ACCOUNT + p, { method, headers: { authorization: 'Bearer ' + E.CF_TOKEN, 'content-type': 'application/json' } }), j = await r.json().catch(() => ({})); if (!j.success) throw new Error('Cloudflare 응답 실패 ' + r.status); return j.result; },
    get: async (u, method) => { const r = await fetch(u, { method, redirect: 'manual', ...(method === 'POST' ? { body: '{}' } : {}) }); return { status: r.status, location: r.headers.get('location'), body: await r.text() }; },
    ship: async () => !spawnSync('npx', ['--no-install', 'wrangler', 'pages', 'deploy', path.join(d, 'dist'), '--project-name', E.CF_PROJECT, '--branch', 'production', '--commit-hash', E.GITHUB_SHA || '', '--commit-dirty=false'], { cwd: d, encoding: 'utf8', env: { PATH: E.PATH, HOME: E.HOME, CI: '1', WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_API_TOKEN: E.CF_TOKEN, CLOUDFLARE_ACCOUNT_ID: E.CF_ACCOUNT } }).status });
  const m = process.argv[2]; if (m === 'preflight') process.exit(await F.preflight() ? 0 : 1); if (m === 'deploy') process.exit((await F.deploy()).ok ? 0 : 1); console.error('preflight 또는 deploy'); process.exit(1);
}
