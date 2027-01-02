// 화면에 필요한 생성 파일을 만든다: web/contract.js, web/gate.js, server/Contract.gs — 원본은 contract.json · server/Gate.gs 하나씩만 고친다.
// node ops2/tools/build.mjs [미리보기폴더] [tables.json] [books.json]  → 폴더를 주면 비공개 검증판용 묶음을 만든다(실데이터라 저장소 밖에 둘 것)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const d = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), r = f => fs.readFileSync(path.join(d, f), 'utf8'), w = (f, s) => fs.writeFileSync(path.join(d, f), s);
const c = JSON.stringify(JSON.parse(r('contract.json')), null, 1), H = '// 자동 생성 — contract.json / server/Gate.gs 를 고친 뒤 node ops2/tools/build.mjs\n';
w('web/contract.js', H + 'var OPS2_CONTRACT = ' + c + ';\n'); w('server/Contract.gs', H + 'var OPS2_CONTRACT = ' + c + ';\n'); w('web/gate.js', H + r('server/Gate.gs'));
// 배포에 나가는 파일은 이 목록뿐. 목록에 없는 파일이 web/에 있거나 실데이터로 보이는 내용이 있으면 만들지 않고 멈춘다
export const PUBLIC = ['_headers', 'app.js', 'contract.js', 'core.js', 'data.js', 'gate.js', 'index.html'];
export function checkPublic(dir) {
  const has = fs.readdirSync(dir), odd = has.filter(f => !PUBLIC.includes(f)), none = PUBLIC.filter(f => !has.includes(f));
  if (odd.length) throw new Error('배포 허용목록에 없는 파일: ' + odd.join(', ')); if (none.length) throw new Error('배포 파일 없음: ' + none.join(', '));
  for (const f of PUBLIC) { const p = path.join(dir, f), t = fs.readFileSync(p, 'utf8'); if (!fs.lstatSync(p).isFile()) throw new Error('일반 파일이 아님: ' + f);
    if (t.length > 200000) throw new Error('파일이 너무 큼(자료가 섞였을 수 있음): ' + f);
    if (/\b1[A-Za-z0-9_-]{43}\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.(com|net|kr)\b|\bncp_[a-z0-9]{4,}|"rows"\s*:\s*\[\s*\[|BEGIN [A-Z ]*PRIVATE KEY/.test(t)) throw new Error('실데이터·식별값으로 보이는 내용: ' + f); }
}
if (process.argv[2] === '--dist') {
  const o = path.join(d, 'dist'); checkPublic(path.join(d, 'web')); fs.rmSync(o, { recursive: true, force: true }); fs.mkdirSync(o); for (const f of PUBLIC) fs.copyFileSync(path.join(d, 'web', f), path.join(o, f)); checkPublic(o); console.log('배포 묶음 확인: ' + PUBLIC.length + '개 파일'); process.exit(0);
}
// 구글 로그인 웹앱 설치본: 붙여넣을 파일 3개(Code.gs, index.html, appsscript.json). node build.mjs --gas <저장소 밖 폴더> [비공개설정.json]
// 비공개 설정 = { OWNER, BOOK_SALES …, SKIP_SHOP_IDS }. 시트 ID와 이메일이 들어가므로 저장소 안에는 만들지 않는다
// 단계판 계약서: stage1.json 에 적힌 표와 열만 남긴다. 적히지 않은 표는 이름·시트 묶음 이름까지 빠진다
// base 가 있으면 그 단계에 더한다. money 표시가 있는 단계만 매출장부·통장·정산 열을 넣을 수 있다(그래도 적힌 열만)
export function stageContract(file = 'stage1.json') {
  const A = JSON.parse(r('contract.json')), own = JSON.parse(r(file)), up = own.base ? JSON.parse(r(own.base)) : { open: [], sources: {} }, G = { ...own, open: [...up.open, ...own.open], sources: { ...up.sources, ...own.sources } }, S = {};
  for (const k in G.sources) { const s = A.sources[k], g = G.sources[k]; if (!s || s.raw) throw new Error('모르는 표: ' + k); const odd = g.cols.filter(c => !s.cols.includes(c)); if (odd.length) throw new Error(k + ' 모르는 열: ' + odd.join(', ')); if (!own.money && /원가|정산|이익|입금예정/.test(g.cols.join())) throw new Error('단계판에 넣을 수 없는 열: ' + k); S[k] = { ...s, ...g }; if (!g.need) S[k].need = s.need; if (!own.money && (s.skip || s.mask)) throw new Error('단계판에 넣을 수 없는 표: ' + k); }
  const B = {}; for (const k in S) B[S[k].book] = A.books[S[k].book]; return { version: A.version, note: '단계판', stage: { name: G.stage, open: G.open, money: own.money ? 1 : 0 }, books: B, sources: S };
}
export function stageBundle(priv, commit, demo, file = 'stage1.json') {
  const K = stageContract(file), full = gasBundle(null, commit)['index.html'], all = r('web/contract.js'); if (full.split(all).length !== 2) throw new Error('계약서 자리를 찾지 못함');
  const need = demo ? ['OWNER'] : ['OWNER', ...Object.keys(K.books).map(b => 'BOOK_' + b), ...(Object.values(K.sources).some(s => s.skip) ? ['SKIP_SHOP_IDS'] : [])], P = {}; for (const k of need) { if (!priv || !priv[k]) throw new Error('비공개 설정 없음: ' + k); P[k] = priv[k]; } if (!/^[^@\s,]+@[^@\s,]+$/.test(P.OWNER)) throw new Error('대표 계정은 이메일 하나여야 함');
  const con = 'var OPS2_CONTRACT = ' + JSON.stringify(K, null, 1) + ';\n', read = r('server/Read.gs'), cut = read.indexOf('/* 속성 한 칸은'); if (cut < 0) throw new Error('읽기 코드 경계를 찾지 못함');
  const code = '// SELECT-IN OPS 2.0 ' + K.stage.name + (demo ? ' 시험판(합성자료)' : ' 읽기 전용 설치본') + ' · 커밋 ' + commit + '\nvar OPS2_BUILD = ' + JSON.stringify(commit + ' (' + K.stage.name + (demo ? ' 시험판' : '') + ')') + ';\nvar OPS2_PRIVATE = ' + JSON.stringify(P, null, 1) + ';\n' + con + (demo ? ['server/Gate.gs', 'gas/Demo.gs', 'gas/Owner.gs', 'gas/Test.gs'].map(r).join('\n') : [r('server/Gate.gs'), read.slice(0, cut), r('gas/Owner.gs'), r('gas/Stage.gs')].join('\n'));
  const bare = code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); if (/SpreadsheetApp|DriveApp|UrlFetchApp|ScriptApp|GmailApp|MailApp|getOAuthToken|ops2StatePut_|ops2Save\b.*Put_|\.(update|append|batchUpdate|clear|batchClear)\(/.test(bare) || (demo && /Sheets\b|PropertiesService/.test(bare))) throw new Error('단계판에 허용되지 않은 코드가 있음');
  return { 'Code.gs': code, 'index.html': full.replace(all, () => con), 'appsscript.json': r(demo ? 'gas/test.appsscript.json' : 'gas/appsscript.json') };
}
export function gasBundle(priv, commit) {
  const css = r('web/index.html'), js = PUBLIC.filter(f => /\.js$/.test(f)), page = css.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => { if (!js.includes(f)) throw new Error('모르는 스크립트: ' + f); const t = r('web/' + f); if (/<\/script|<!--/i.test(t)) throw new Error('화면에 넣을 수 없는 문자열: ' + f); return '<script>\n' + t + '\n</script>'; });
  if (/<script src=/.test(page)) throw new Error('합쳐지지 않은 스크립트가 있음');
  if (priv) { const need = ['OWNER', 'SKIP_SHOP_IDS', ...Object.keys(JSON.parse(r('contract.json')).books).map(k => 'BOOK_' + k)], k = Object.keys(priv), miss = need.filter(x => !priv[x]), odd = k.filter(x => !need.includes(x)); if (miss.length || odd.length) throw new Error('비공개 설정 확인: 없음 ' + miss.join(', ') + ' / 모름 ' + odd.join(', ')); if (!/^[^@\s,]+@[^@\s,]+$/.test(priv.OWNER)) throw new Error('대표 계정은 이메일 하나여야 함'); }
  const head = '// SELECT-IN OPS 2.0 설치본 · 커밋 ' + commit + '\nvar OPS2_BUILD = ' + JSON.stringify(commit) + ';\n' + (priv ? 'var OPS2_PRIVATE = ' + JSON.stringify(priv, null, 1) + ';\n' : '');
  return { 'Code.gs': head + ['server/Contract.gs', 'server/Gate.gs', 'server/Read.gs', 'gas/Owner.gs', 'gas/App.gs'].map(r).join('\n'), 'index.html': page, 'appsscript.json': r('gas/appsscript.json') };
}
// 1차 테스트판: 로그인·화면만. 시트 읽기 코드·시트 ID·시트 권한이 없고 합성자료만 보여준다. owner = 승인된 대표 이메일 하나
export function testBundle(owner, commit) {
  if (typeof owner !== 'string' || !/^[^@\s,]+@[^@\s,]+$/.test(owner)) throw new Error('대표 계정은 이메일 하나여야 함');
  const B = { 'Code.gs': '// SELECT-IN OPS 2.0 1차 테스트판(합성자료) · 커밋 ' + commit + '\nvar OPS2_BUILD = ' + JSON.stringify(commit + ' (테스트판)') + ';\nvar OPS2_PRIVATE = ' + JSON.stringify({ OWNER: owner }) + ';\n' + ['server/Contract.gs', 'server/Gate.gs', 'gas/Demo.gs', 'gas/Owner.gs', 'gas/Test.gs'].map(r).join('\n'), 'index.html': gasBundle(null, commit)['index.html'], 'appsscript.json': r('gas/test.appsscript.json') };
  const code = B['Code.gs'].replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); if (/Sheets\b|SpreadsheetApp|DriveApp|UrlFetchApp|PropertiesService|CacheService|ScriptApp|GmailApp|MailApp|getOAuthToken|BOOK_[A-Z0-9]+\s*[:=]|\b1[A-Za-z0-9_-]{43}\b/.test(code)) throw new Error('테스트판에 실제 자료로 이어지는 코드나 값이 있음');
  return B;
}
if (['--gas', '--gas-test', '--stage', '--stage-test', '--stage2', '--stage2-test'].includes(process.argv[2])) {
  const o = path.resolve(process.argv[3] || ''), g = a => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim(); if (!process.argv[3] || (o + path.sep).startsWith(path.resolve(d, '..') + path.sep)) throw new Error('설치본은 저장소 밖에 만드세요');
  if (process.argv[4] && g(['status', '--porcelain', '--', '.'])) throw new Error('커밋하지 않은 변경이 있어 실제 설치본을 만들지 않음');
  checkPublic(path.join(d, 'web')); const P = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : null, B = /^--stage/.test(process.argv[2]) ? stageBundle(P, g(['rev-parse', 'HEAD']), /-test$/.test(process.argv[2]), /^--stage2/.test(process.argv[2]) ? 'stage2.json' : 'stage1.json') : process.argv[2] === '--gas-test' ? testBundle(P && P.OWNER, g(['rev-parse', 'HEAD'])) : gasBundle(P, g(['rev-parse', 'HEAD'])); fs.mkdirSync(o, { recursive: true }); for (const f in B) fs.writeFileSync(path.join(o, f), B[f]); console.log('설치본 ' + Object.keys(B).length + '개 파일'); process.exit(0);
}
if (process.argv[2] === '--check') { checkPublic(process.argv[3]); process.exit(0); }
const [, , out, tables, books] = process.argv;
if (out && path.resolve(out).startsWith(path.resolve(d, '..') + path.sep)) throw new Error('미리보기 묶음은 저장소 밖에 만드세요');
if (out) { fs.mkdirSync(out, { recursive: true }); for (const f of ['index.html', 'app.js', 'core.js', 'data.js', 'gate.js', 'contract.js']) fs.copyFileSync(path.join(d, 'web', f), path.join(out, f)); if (tables) fs.copyFileSync(tables, path.join(out, 'tables.json')); if (books) fs.copyFileSync(books, path.join(out, 'books.json')); }
