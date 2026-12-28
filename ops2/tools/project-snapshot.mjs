// 시트 탭 원본 묶음({탭이름: values[][]})을 계약(contract.json)대로 잘라 화면용 표로 바꾼다. 결과 파일은 실데이터라 저장소에 올리지 않는다(.gitignore).
import fs from 'node:fs'; import { createRequire } from 'node:module';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export function gate() { const m = { exports: {} }; new Function('module', fs.readFileSync(path.join(dir, 'server/Gate.gs'), 'utf8'))(m); return m.exports; }
export const contract = JSON.parse(fs.readFileSync(path.join(dir, 'contract.json'), 'utf8'));
export function projectAll(snap, ctx = { skip: [] }) { const G = gate(), out = {}; for (const [k, s] of Object.entries(contract.sources)) { try { if (!snap[s.tab]) throw new Error('탭을 읽지 못함'); out[k] = G.project(s, snap[s.tab], ctx); } catch (e) { out[k] = { err: String(e.message || e) }; } out[k].tab = s.tab; } return out; }
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) { const [, , i, o, at, books] = process.argv; if (path.resolve(o).startsWith(path.resolve(dir, '..') + path.sep)) throw new Error('실데이터는 저장소 밖에 저장하세요'); const T = projectAll(JSON.parse(fs.readFileSync(i, 'utf8')), { skip: books ? JSON.parse(fs.readFileSync(books, 'utf8'))._skip : null }); fs.writeFileSync(o, JSON.stringify({ at, tables: T })); for (const [k, t] of Object.entries(T)) console.log(k, t.err || (t.rows || t.raw).length, t.missing?.length ? '빠진 열 ' + t.missing : ''); }
