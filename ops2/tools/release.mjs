// 릴리스 도구. 저장소가 공개라 실행 기록도 공개된다 → 주소·이메일·프로젝트 이름·키를 절대 출력하지 않고 통과/실패만 남긴다.
//   node release.mjs preflight   배포 직전: 프로젝트·로그인 설정이 안전한지
//   node release.mjs deploy      배포(프로덕션 가지만) → 접근 시험 → 실패하면 직전 배포로 되돌림
// 환경값: CF_TOKEN CF_ACCOUNT CF_PROJECT (GitHub Environment 비밀값), GITHUB_SHA
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const d = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), E = process.env, NEED = ['ACCESS_TEAM', 'ACCESS_AUD', 'OWNERS', 'GATE_URL', 'GATE_KEY'];
/* 설정이 안전한지 판정(순수 함수). 문제 목록을 돌려준다. 하나라도 있으면 배포하지 않는다 */
export function problems(project, apps, now = Date.now()) {
  const P = [], c = project?.deployment_configs || {}, host = project?.subdomain || '', want = [host, '*.' + host];
  if (!project) return ['프로젝트를 읽지 못함']; if (!/\.pages\.dev$/.test(host)) P.push('무료 pages.dev 주소가 아님');
  if (project.source) P.push('저장소 자동 배포가 켜져 있음(검증 안 된 커밋이 나갈 수 있음)'); if (project.production_branch !== 'production') P.push('프로덕션 가지 이름이 다름');
  for (const k of ['production', 'preview']) if (c[k]?.fail_open !== false) P.push(k + ': 한도 소진 때 열리도록(fail open) 되어 있음');
  const v = c.production?.env_vars || {}; for (const k of NEED) if (!v[k]) P.push('프로덕션 비밀값 없음: ' + k); else if (v[k].type !== 'secret_text') P.push('비밀값이 암호화되지 않음: ' + k);
  if (Object.keys(c.preview?.env_vars || {}).length) P.push('preview에 값이 들어 있음(비워 둬야 함)');
  for (const k of ['kv_namespaces', 'd1_databases', 'r2_buckets', 'durable_object_namespaces', 'ai_bindings', 'queue_producers']) for (const e of ['production', 'preview']) if (Object.keys(c[e]?.[k] || {}).length) P.push('쓰지 않는 자원이 연결됨: ' + k);
  const hosts = a => [...(a.destinations || []).map(x => x.uri), ...(a.self_hosted_domains || []), a.domain].filter(Boolean).map(x => x.replace(/\/$/, ''));
  for (const h of want) { const A = (apps || []).filter(a => hosts(a).includes(h)); if (!A.length) { P.push((h === host ? '기본 주소' : '배포별 주소') + '에 로그인 보호가 없음'); continue; }
    for (const a of A) { if (!(a.policies || []).length) P.push('로그인 규칙이 없음'); for (const p of a.policies || []) { if (p.decision !== 'allow') P.push('허용 규칙이 아닌 규칙이 있음: ' + p.decision); const inc = p.include || []; if (!inc.length || inc.some(x => !x.email?.email)) P.push('이메일을 지정하지 않은 허용 규칙이 있음'); if (inc.length > 3) P.push('허용 계정이 너무 많음'); } } }
  for (const a of apps || []) if (hosts(a).some(h => h.startsWith(host + '/') || h.startsWith('*.' + host + '/'))) P.push('일부 경로만 다르게 다루는 로그인 앱이 있음');
  return [...new Set(P)];
}
/* 로그인 없는 요청 하나의 판정: 반드시 Cloudflare 로그인 화면으로 보내져야 한다 */
export const closed = (status, location, body) => [301, 302, 303, 307].includes(status) && /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\//.test(location || '') && !/SELECT-IN|OPS2_|"tables"|"store"/.test(body || '');
const api = async (p, o = {}) => { const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + E.CF_ACCOUNT + p, { ...o, headers: { authorization: 'Bearer ' + E.CF_TOKEN, 'content-type': 'application/json' } }), j = await r.json().catch(() => ({})); if (!j.success) throw new Error('Cloudflare 응답 실패 ' + r.status); return j.result; };
const PATHS = ['/', '/index.html', '/app.js', '/core.js', '/data.js', '/contract.js', '/gate.js', '/tables.json', '/api/state', '/api/tables?g=core', '/api/tables?g=goods', '/_headers'];
async function open_(hosts) { const bad = []; for (const h of hosts) for (const p of PATHS) for (const m of ['GET', 'POST']) { const r = await fetch('https://' + h + p, { method: m, redirect: 'manual', ...(m === 'POST' ? { body: '{}' } : {}) }).catch(() => null); if (!r || !closed(r.status, r.headers.get('location'), await r.text())) bad.push((h === hosts[0] ? '기본 ' : '배포별 ') + m + ' ' + p + ' ' + (r ? r.status : '응답 없음')); } return bad; }
async function preflight() { const pr = await api('/pages/projects/' + E.CF_PROJECT), apps = await api('/access/apps?per_page=100'); for (const a of apps) if (!a.policies?.length) a.policies = await api('/access/apps/' + a.id + '/policies').catch(() => []); const P = problems(pr, apps); if (P.length) { console.error('배포 중단\n- ' + P.join('\n- ')); process.exit(1); } console.log('배포 전 설정 점검 통과'); return pr; }
async function deploy() {
  const pr = await preflight(), before = pr.canonical_deployment?.id || '';
  const r = spawnSync('npx', ['--no-install', 'wrangler', 'pages', 'deploy', path.join(d, 'dist'), '--project-name', E.CF_PROJECT, '--branch', 'production', '--commit-hash', E.GITHUB_SHA || '', '--commit-dirty=false'], { cwd: d, encoding: 'utf8', env: { PATH: E.PATH, HOME: E.HOME, CI: '1', WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_API_TOKEN: E.CF_TOKEN, CLOUDFLARE_ACCOUNT_ID: E.CF_ACCOUNT } });
  if (r.status) { console.error('배포 명령 실패(자세한 내용은 공개 기록에 남기지 않음)'); process.exit(1); }
  const now = (await api('/pages/projects/' + E.CF_PROJECT)).canonical_deployment; await new Promise(z => setTimeout(z, 15000));
  const bad = await open_([pr.subdomain, new URL(now.url).host]); if (!bad.length) { console.log('배포 후 접근 시험 통과: 기본·배포별 주소의 모든 화면·API가 로그인 없이 열리지 않음'); return; }
  console.error('접근 시험 실패 → 되돌림\n- ' + bad.slice(0, 20).join('\n- ')); if (before && before !== now.id) await api('/pages/projects/' + E.CF_PROJECT + '/deployments/' + before + '/rollback', { method: 'POST' }); else console.error('되돌릴 이전 배포가 없음: Cloudflare에서 프로젝트를 멈춰야 함'); process.exit(1);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { for (const k of ['CF_TOKEN', 'CF_ACCOUNT', 'CF_PROJECT']) if (!E[k]) { console.error('배포 비밀값이 없어 중단'); process.exit(1); } await ({ preflight, deploy }[process.argv[2]] || (() => { throw new Error('preflight 또는 deploy'); }))(); }
