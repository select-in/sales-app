// 화면에 필요한 생성 파일을 만든다: web/contract.js, web/gate.js, server/Contract.gs — 원본은 contract.json · server/Gate.gs 하나씩만 고친다.
// node ops2/tools/build.mjs [미리보기폴더] [tables.json] [books.json]  → 폴더를 주면 비공개 검증판용 묶음을 만든다(실데이터라 저장소 밖에 둘 것)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const d = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), r = f => fs.readFileSync(path.join(d, f), 'utf8'), w = (f, s) => fs.writeFileSync(path.join(d, f), s);
const c = JSON.stringify(JSON.parse(r('contract.json')), null, 1), H = '// 자동 생성 — contract.json / server/Gate.gs 를 고친 뒤 node ops2/tools/build.mjs\n';
w('web/contract.js', H + 'var OPS2_CONTRACT = ' + c + ';\n'); w('server/Contract.gs', H + 'var OPS2_CONTRACT = ' + c + ';\n'); w('web/gate.js', H + r('server/Gate.gs'));
const [, , out, tables, books] = process.argv;
if (out && path.resolve(out).startsWith(path.resolve(d, '..') + path.sep)) throw new Error('미리보기 묶음은 저장소 밖에 만드세요');
if (out) { fs.mkdirSync(out, { recursive: true }); for (const f of ['index.html', 'app.js', 'core.js', 'data.js', 'gate.js', 'contract.js']) fs.copyFileSync(path.join(d, 'web', f), path.join(out, f)); if (tables) fs.copyFileSync(tables, path.join(out, 'tables.json')); if (books) fs.copyFileSync(books, path.join(out, 'books.json')); }
