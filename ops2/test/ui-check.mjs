// 화면 점검: 모든 메뉴 × 5개 폭에서 가로 넘침 · 금액 줄바꿈/잘림 · 스크립트 오류 · 「그리지 못했어요」를 찾는다.
// node ops2/test/ui-check.mjs <미리보기폴더> [스크린샷폴더]   (폴더는 build.mjs로 만든 것. 저장소의 sample로도 가능)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chromium } from 'playwright';
const [, , dir, shots] = process.argv, W = [1366, 1280, 768, 390, 375], V = ['home', 'sales-ch', 'sales-settle', 'sales-resell', 'sales-check', 'goods-sell', 'goods-stock', 'goods-cost', 'gongu-cal', 'gongu-settle', 'gongu-crm', 'gongu-lead', 'b2b-part', 'b2b-ar', 'b2b-doc', 'source-order', 'source-market', 'source-cand', 'source-vendor', 'work-jin', 'work-kim', 'work-staff', 'work-ai', 'system-src', 'system-api', 'system-ver'];
const srv = http.createServer((q, s) => { const f = path.join(dir, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }[path.extname(f)] || 'text/plain'); s.end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r)); const base = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: process.env.OPS_CHROMIUM_EXECUTABLE || undefined }); let bad = 0, n = 0; if (shots) fs.mkdirSync(shots, { recursive: true });
for (const w of W) {
  const c = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 }), p = await c.newPage(), err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && err.push(m.text()));
  await p.goto(base); await p.waitForFunction(() => document.querySelector('#view .kpi'), null, { timeout: 20000 });
  for (const v of V) for (const corp of ['전체', '겐더샵']) {
    await p.evaluate(h => { location.hash = h; }, v); await p.click(`[data-corp="${corp}"]`); await p.waitForTimeout(40); n++;
    const r = await p.evaluate(() => { const D = document.documentElement, out = []; if (D.scrollWidth > D.clientWidth + 1) out.push('가로 넘침 ' + D.scrollWidth); if (/그리지 못했어요/.test(document.body.innerText)) out.push('그리기 실패'); if (/undefined|NaN|\[object/.test(document.querySelector('#view').innerText)) out.push('빈 값 노출: ' + document.querySelector('#view').innerText.match(/.{0,30}(undefined|NaN|\[object).{0,10}/)[0]); for (const e of document.querySelectorAll('.kpi b')) if (e.scrollWidth > e.clientWidth + 1) out.push('금액 잘림 ' + e.textContent); for (const e of document.querySelectorAll('.card,.kpi>*,.al')) { const x = e.getBoundingClientRect(); if (x.width && x.right > D.clientWidth + 1) out.push('화면 밖 ' + e.className); } return [...new Set(out)].slice(0, 4); });
    if (r.length || err.length) { bad++; console.log('실패', w, v, corp, r.join(' | '), err.splice(0).join(' | ')); }
    if (shots && corp === '전체' && (w === 1366 || w === 390)) await p.screenshot({ path: path.join(shots, v + '-' + w + '.png'), fullPage: true });
  }
  await c.close();
}
await b.close(); srv.close(); console.log(`화면 ${n}개 점검, 실패 ${bad}개`); process.exit(bad ? 1 : 0);
