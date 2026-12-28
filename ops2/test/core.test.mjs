// node --test ops2/test/core.test.mjs — 가짜 자료만 쓴다(실데이터 없음)
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { gate, contract } from '../tools/project-snapshot.mjs';
const SKIP = ['dup-account']; const C = createRequire(import.meta.url)('../web/core.js'), G = gate(), T0 = '2026-12-29';
const mk = (id, rows) => { const s = contract.sources[id]; return s.raw ? { raw: rows, n: rows.length } : G.project(s, [s.cols.map(c => c.replace(/#\d+$/, '')), ...rows.map(o => s.cols.map(c => o[c] ?? ''))], { skip: SKIP }); };
const led = o => ({ 날짜: '2026-12-10', 채널: '사방넷', 쇼핑몰: '가몰', 법인: '셀렉트인', 채널그룹: '사방넷', 주문건수: '1', 매출액: '100,000', 매입원가: '60,000', 수수료: '10,000', 정산예정액: '90,000', 이익: '30,000', '플랫폼(자동)': '가몰', ...o });
const base = (o = {}) => { const T = {}; for (const k of Object.keys(contract.sources)) T[k] = contract.sources[k].raw ? { raw: [], n: 0 } : { cols: [...contract.sources[k].cols, '_row'], rows: [], n: 0, missing: [], cellErr: 0 }; return Object.assign(T, o); };

test('머리글: 열이 옮겨져도 이름으로 찾고, 없거나 겹치면 오류', () => {
  const s = { need: ['가', '나'], cols: ['나', '가'] };
  assert.deepEqual(G.project(s, [['설명'], ['새열', '나', '가\n'], ['x', 1, 2]]).rows, [[1, 2, 3]]);
  assert.throws(() => G.project(s, [['가']]), /머리글 없음: 나/); assert.throws(() => G.project(s, [['가', '나', '가']]), /머리글 중복/);
});
test('통장 적요: 개인 이름은 가린다', () => { assert.equal(G.bankMemo('홍길동 홍길동'), '개인·기타'); assert.equal(G.bankMemo('KREAM 주식회사헥토파이낸셜'), 'KREAM'); });
test('원가 없는 매출은 이익에 넣지 않는다', () => {
  const p = C.pnl(C.ledger(base({ ledger: mk('ledger', [led(), led({ 매입원가: '', 정산예정액: '90,000', 이익: '90,000' })]) })));
  assert.equal(p.sales, 200000); assert.equal(p.profit, 30000); assert.equal(p.unknownSales, 100000); assert.equal(p.cover, .5); assert.equal(p.sheetProfit, 120000);
});
test("법인 '제외'와 이중 수집 계정은 뺀다", () => assert.equal(C.ledger(base({ ledger: mk('ledger', [led({ 법인: '제외' }), led({ 쇼핑몰ID: 'Dup-Account' }), led()]) })).length, 1));
const td = o => ({ 기준: '주문', 채널: '사방넷', 법인: '셀렉트인', 플랫폼: '가몰', 쇼핑몰ID: 'a1', 건수: '1', 매출: '5,000', 갱신시각: '23:50', 날짜: '2026-12-28', ...o });
const settle = (o) => ({ 키: 'k', 법인: '셀렉트인', 채널: '크림', 지급일: '2026-12-18', 정산금액: '1,000,000', 상태: '지급완료', ...o }), bank = o => ({ 법인: '셀렉트인', 일자: '2026-12-18', 입금: '1000000', 적요: 'KREAM 정산', ...o });
test('정산↔통장: 겐더샵은 추정하지 않는다', () => { const r = C.settlements(base({ settle: mk('settle', [settle({ 키: 'c', 법인: '겐더샵' })]), bank: mk('bank', [bank()]) }), T0).rows; assert.equal(r[0].cash, '권한 없음'); assert.equal(r[0].done, false); });
test('정산: 통장 자료 기간 밖은 「없음」이지 미입금이 아니다. 휴일이면 다음 영업일부터 늦음', () => {
  const T = base({ settle: mk('settle', [settle({ 지급일: '2026-12-25', 상태: '예정' })]), bank: mk('bank', [bank()]) });
  assert.equal(C.settlements(T, '2026-12-28').rows[0].late, false); const s = C.settlements(T, T0).rows[0]; assert.equal(s.late, true); assert.equal(s.cash, '통장자료 없음');
});
const kr = o => ({ 계정: '겐더샵', 주문번호: 'A1', 상태: '판매자 지급완료', 판매가: '50000', 주문일: '2026-11-30 1:00', 정산일: '2026-12-02 0:01', ...o });
test('크림 매출 누락: 정산일 기준, 취소 제외', () => { const T = base({ kream: mk('kream', [kr(), kr({ 주문번호: 'A2', 상태: '취소' }), kr({ 주문번호: 'A3', 상태: '정산 대기' })]) }), g = C.resellGap(T, [], ['2026-11', '2026-12']); assert.equal(g.length, 1); assert.equal(g[0].gap, 100000); assert.equal(g[0].ym, '2026-12'); });
const ev = o => ({ '년/월': '202612', '시작일-종료일': '1201-1204', 확정구분: '정산예정', '셀러명(벤더사명)제품명(업체명)': '가셀러/나상품', 셀러명: '가셀러', ...o });
test('공구 날짜: 해 넘김', () => { const g = C.gongu(base({ events: mk('events', [ev({ '시작일-종료일': '1229-0103', 정산일: '1/20' })]) }), T0)[0]; assert.deepEqual([g.a, g.b, g.pay, g.on], ['2026-12-29', '2027-01-03', '2027-01-20', true]); });
test('공구 정산서 기한 14일, 취소는 알리지 않는다', () => { const A = C.alerts(base({ events: mk('events', [ev(), ev({ 확정구분: '취소' }), ev({ '시작일-종료일': '1220-1227', '셀러명(벤더사명)제품명(업체명)': '다' })]) }), T0).map(a => a.id); assert.deepEqual(A.filter(x => /^gs/.test(x)).sort(), ['gsnew', 'gs|2026-12-01~가셀러/나상품'].sort()); });
test('알림: 다시 계산해도 중복 없음 · 확인≠해결 · 원본에서 사라져야 해결 · 원본을 못 읽으면 판단 보류', () => {
  const T = base({ events: mk('events', [ev(), ev()]) }), A = C.alerts(T, T0), id = 'gs|2026-12-01~가셀러/나상품'; assert.equal(A.filter(a => a.id === id).length, 1);
  let m = C.merge(A, {}, T0, T); m = C.merge(A, C.ack(m.store, id, true, 'now'), T0, T); const a = m.list.find(a => a.id === id); assert.equal(a.state, '확인함 · 미해결'); assert.equal(m.solved.length, 0);
  const broken = base({ events: { err: '실패', tab: '일정' } }), h = C.merge(C.alerts(broken, T0, m.store), m.store, T0, broken); assert.ok(h.held.some(x => x.id === id)); assert.equal(h.solved.length, 0);
  const done = base({ events: mk('events', [ev({ 확정구분: '진행완료', 매출: '1000' })]) }), d = C.merge(C.alerts(done, T0, m.store), m.store, T0, done); assert.ok(d.solved.some(x => x.id === id));
});
test('알림: 확인한 뒤 더 급해지면 다시 뜬다', () => { const a = { id: 'x', lv: '검토', amt: 0, title: 't', owner: '진금영' }, s = C.ack(C.merge([a], {}, T0).store, 'x', true, 'now'), m = C.merge([{ ...a, lv: '긴급' }], s, T0); assert.equal(m.list[0].ack, ''); assert.equal(m.list[0].again, true); });
test('담당 구분: 겐더샵 문제는 김승현, 셀렉트인은 진금영', () => { const T = base({ kream: mk('kream', [kr({ 판매가: '500000' }), kr({ 계정: '셀렉트인', 판매가: '500000' })]) }); assert.deepEqual(C.alerts(T, T0).filter(a => /^resell/.test(a.id)).map(a => a.owner).sort(), ['김승현', '진금영']); });
test('원본 실패는 0이 아니라 긴급 알림', () => assert.ok(C.alerts(base({ ledger: { err: '시트를 읽지 못함', tab: '일별입력' } }), T0).some(a => a.id === 'src|ledger' && a.lv === '긴급')));
test('미수금: 입금확인 Y는 제외, 분할 약속 합계 표시', () => {
  const T = base({ ledger: mk('ledger', [led({ 채널그룹: '도소매', 쇼핑몰: '(주)가나', 정산예정액: '300' }), led({ 채널그룹: '도소매', 쇼핑몰: '다라', '입금확인(Y)': 'Y' })]), settle: mk('settle', [settle({ 키: '1', 채널: '공동구매', 비고: '(주)가나 1차', 정산금액: '100', 상태: '예정' })]) }), r = C.receivables(C.ledger(T), C.settlements(T, T0), T0);
  assert.equal(r.length, 1); assert.equal(r[0].planSum, 100);
});
test('회전: 재고 연결이 없으면 남은 일수를 만들지 않는다', () => { const T = base({ raw: mk('raw', [{ 월: '2026-10', 주문일: '20261001', 수량: '3', 주문금액: '1', 품번: '9', 상태구분: '주문(완료)' }, { 월: '2026-10', 주문일: '20261010', 수량: '3', 주문금액: '1', 품번: '9', 상태구분: '회수(완료)' }]) }), v = C.turnover(T, C.goods(T)); assert.equal(v.rows[0].qty, 3); assert.equal(v.rows[0].days, null); });
test('빈 자료로도 화면 계산이 멈추지 않는다', () => { const T = base(); C.calendar(T, T0); C.checks(T, T0); C.monitor(T); C.overseas(T, T0); C.partners([], T0); C.sellers([], T0); C.alerts({}, T0); });
test('원본 실패 알림은 긴급 중에서도 맨 위', () => { const m = C.merge([{ id: 'a', lv: '긴급', amt: 9e9 }, { id: 'src|x', lv: '긴급', amt: 0 }], {}, T0); assert.equal(m.list[0].id, 'src|x'); });

/* ===== 교차 검증 회귀 테스트 (2026-12-29) — 항목 번호는 CHANGES.md 와 같다 ===== */
const L_ = T => C.ledger(T), V_ = (T, t = T0) => C.live(T, L_(T), t), run = (T, store = {}, t = T0) => C.merge(C.alerts(T, t, store), store, t, T), ids = m => m.list.map(a => a.id);
/* 날마다 두 법인이 팔린 장부 */
const daily = (from, n, o = {}) => Array.from({ length: n }, (_, i) => C.add(from, i)).flatMap(d => [led({ 날짜: d, ...o }), led({ 날짜: d, 법인: '겐더샵', ...o })]);
const headRow = (d, a, b) => ({ raw: [['오늘 현황'], ['오늘', d], ['구분', '건수', '매출', '', '사방넷', '스토어'], ['주문 매출', '', '', '', a, b]], n: 4 });

/* 2. 실시간 매출 중복·누락 */
test('[2] 장부에 한 법인·한 계정만 들어와도 나머지 실시간 매출은 빠지지 않는다', () => {
  const T = base({ ledger: mk('ledger', [led({ 날짜: '2026-12-28', 쇼핑몰ID: 'a1', 매출액: '5,000' })]), today: mk('today', [td(), td({ 쇼핑몰ID: 'a2', 매출: '700' }), td({ 법인: '겐더샵', 매출: '30' })]) }), v = V_(T);
  assert.deepEqual(v.rows.map(r => r.amt).sort((a, b) => a - b), [30, 700]); assert.equal(v.differ.length, 0);
});
test('[2] 같은 계정이 실시간에 두 번 있으면 늦게 갱신된 것 하나만 (9:05 < 10:00)', () => { const v = V_(base({ today: mk('today', [td({ 매출: '900', 갱신시각: '10:00' }), td({ 매출: '500', 갱신시각: '9:05' })]) })); assert.equal(v.rows.length, 1); assert.equal(v.rows[0].amt, 900); assert.equal(v.dup, 1); });
test('[2] 장부와 실시간 금액이 다르면 장부를 쓰고 차이를 남긴다. 계정 대소문자·작은따옴표는 같은 계정', () => { const T = base({ ledger: mk('ledger', [led({ 날짜: '2026-12-28', 쇼핑몰ID: "'A1", 매출액: '4,000' })]), today: mk('today', [td()]) }), v = V_(T); assert.equal(v.rows.length, 0); assert.deepEqual([v.differ[0].live, v.differ[0].book], [5000, 4000]); });
test('[2] 자정 뒤에는 윗줄의 「오늘」이 아니라 행의 날짜를 쓴다. 미래 날짜는 버린다', () => { const v = V_(base({ today: mk('today', [td(), td({ 쇼핑몰ID: 'a3', 날짜: '2026-12-30' })]) })); assert.equal(v.date, '2026-12-28'); assert.equal(v.rows.length, 1); });
test('[2] 이중 수집 계정은 장부·실시간 모두 빼고, 제외 설정이 없으면 0이 아니라 실패', () => {
  assert.equal(V_(base({ today: mk('today', [td({ 쇼핑몰ID: 'DUP-account' }), td()]) })).rows.length, 1); const s = contract.sources.ledger;
  for (const ctx of [undefined, {}, { skip: null }]) assert.throws(() => G.project(s, [s.cols, s.cols.map(() => 'x')], ctx), /제외 계정 설정 없음/); assert.ok(!JSON.stringify(contract).includes('ncp_'));
});
test('[2] 전날 실시간이 지워지고 장부에 아직 없으면 「빠진 날」로 잡는다', () => {
  const T = base({ ledger: mk('ledger', daily('2026-12-01', 27)), today: mk('today', [td({ 채널: '셀렉트인하우스' })]) }), h = C.holes(T, L_(T), V_(T), T0); assert.deepEqual(h.map(x => [x.d, x.grp, x.corp, x.sure]), [['2026-12-28', '사방넷', '전체', true]]);
  assert.ok(ids(run(T)).includes('hole|2026-12-28|사방넷|전체'));
});
test('[2] 한 법인 행만 빠진 날도 잡되, 원래 매일 안 팔리는 채널은 잡지 않는다', () => {
  const T = base({ ledger: mk('ledger', [...daily('2026-12-01', 27), led({ 날짜: '2026-12-28' })]) }), h = C.holes(T, L_(T), V_(T), T0); assert.deepEqual(h.map(x => [x.d, x.corp, x.sure]), [['2026-12-28', '겐더샵', false]]);
  const U = base({ ledger: mk('ledger', [led({ 날짜: '2026-12-20' })]) }); assert.equal(C.holes(U, L_(U), V_(U), T0).length, 0);
});

/* 3. 원가·정산액 미등록 */
test('[3] 빈칸·0원 원가·수식 오류·글자는 0이 아니라 미등록', () => {
  const l = L_(base({ ledger: mk('ledger', [led({ 매입원가: '0' }), led({ 매입원가: '#REF!' }), led({ 정산예정액: '' }), led({ 정산예정액: '미정' }), led({ 매출액: '' })]) }));
  assert.deepEqual([l[0].cost, l[1].cost, l[2].settle, l[3].settle, l[4].amt], [null, null, null, null, null]); assert.equal(C.pnl(l).profit, null); assert.equal(C.pnl(l).noSettle, 2); assert.equal(C.pnl(l).noAmt, 1);
});
test('[3] 정산액이 전부 비면 합계도 0원이 아니라 없음', () => { const p = C.pnl(L_(base({ ledger: mk('ledger', [led({ 정산예정액: '' })]) }))); assert.equal(p.settle, null); assert.equal(p.profit, null); assert.equal(p.sales, 100000); });
test('[3] 주문 일부만 원가가 있으면 이익을 계산하지 않는다', () => { const p = C.pnl(L_(base({ ledger: mk('ledger', [led({ 비고: '원가 2/5건' }), led({ 비고: '원가 5/5건' })]) }))); assert.equal(p.profit, 30000); assert.equal(p.partSales, 100000); assert.equal(p.cover, .5); });
test('[3] 정산 금액이 빈 건은 0원으로 숨기지 않고 알린다', () => { const T = base({ settle: mk('settle', [settle({ 정산금액: '' })]), bank: mk('bank', [bank()]) }), s = C.settlements(T, T0).rows[0]; assert.equal(s.amt, null); assert.equal(s.cash, '금액 미등록'); assert.match(run(T).list.find(a => a.id === 'st|k').title, /비어/); });
test('[3] 미수금: 금액이 비어 있어도 목록에서 빠지지 않는다', () => { const T = base({ ledger: mk('ledger', [led({ 채널그룹: '도소매', 쇼핑몰: '가나', 정산예정액: '' })]) }), r = C.receivables(L_(T), C.settlements(T, T0), T0); assert.equal(r.length, 1); assert.equal(r[0].amt, null); });

/* 4. 통장 자동 매칭 */
const pair = (S, B, t = T0) => C.settlements(base({ settle: mk('settle', S.map((o, i) => settle({ 키: 's' + i, ...o }))), bank: mk('bank', [...B.map((o, i) => bank({ ID: 'b' + i, ...o })), bank({ ID: 'end', 일자: '2026-12-28', 입금: '1', 적요: '기타' })]) }), t).rows;
test('[4] 이름·금액이 맞고 후보가 하나뿐일 때만 입금 확인', () => { const r = pair([{}], [{}])[0]; assert.equal(r.cash, '입금 확인'); assert.equal(r.bank, 1000000); });
test('[4] 같은 금액 정산 둘에 입금 하나: 아무 쪽도 확정하지 않는다', () => assert.deepEqual(pair([{}, {}], [{}]).map(x => x.cash), ['확인 필요', '확인 필요']));
test('[4] 입금자 이름이 다르면 금액이 같아도 확정하지 않는다', () => { const r = pair([{}], [{ 적요: '홍길동' }])[0]; assert.equal(r.cash, '확인 필요'); assert.ok(!r.bank); });
test('[4] 이체 수수료만큼 적으면 차이를 남기고 확인, 더 많거나 차이가 크면 확인하지 않는다', () => { assert.equal(pair([{}], [{ 입금: '999500' }])[0].cash, '입금 확인 (수수료 차이)'); assert.equal(pair([{}], [{ 입금: '1000500' }])[0].cash, '입금 미확인'); assert.equal(pair([{}], [{ 입금: '998999' }])[0].cash, '입금 미확인'); });
test('[4] 정확히 맞는 짝을 먼저 정하고 남은 입금으로 수수료 차이를 본다', () => { const r = pair([{}, { 정산금액: '1,000,400' }], [{}, { 입금: '1000000', 일자: '2026-12-21', 적요: '개인' }]); assert.equal(r[0].cash, '입금 확인'); assert.notEqual(r[1].bank, 1000000); });
test('[4] 같은 통장 행이 두 번 올라와도 한 번만 센다. 다른 법인 통장은 쓰지 않는다', () => { const T = base({ settle: mk('settle', [settle()]), bank: mk('bank', [bank({ ID: 'x' }), bank({ ID: 'x' }), bank({ ID: 'y', 법인: '겐더샵' })]) }); assert.equal(C.settlements(T, T0).rows[0].cash, '입금 확인'); });
test('[4] 지급일에서 너무 떨어진 입금은 연결하지 않는다', () => assert.equal(pair([{ 지급일: '2026-12-10' }], [{ 일자: '2026-12-28' }, { 일자: '2026-12-05', 입금: '5' }])[0].cash, '입금 미확인'));

/* 5. 지급완료 뒤 실입금 미확인 */
test('[5] 플랫폼 지급완료인데 통장에 없으면 긴급 알림, 완료 금액에 넣지 않는다', () => { const T = base({ settle: mk('settle', [settle()]), bank: mk('bank', [bank({ 일자: '2026-12-10', 입금: '5' }), bank({ 일자: '2026-12-28', 입금: '1' })]) }), a = run(T).list.find(x => x.id === 'st|k'); assert.equal(a.lv, '긴급'); assert.match(a.title, /지급완료인데 통장에 없어요/); assert.equal(C.settlements(T, T0).rows[0].done, false); });
test('[5] 통장 자료가 없는 기간은 「미입금」이라 하지 않고 확인 전으로 묶어 알린다. 겐더샵은 따로', () => { const T = base({ settle: mk('settle', [settle(), settle({ 키: 'g', 법인: '겐더샵' })]), bank: mk('bank', [bank({ 일자: '2026-12-17', 입금: '5' })]) }), I = ids(run(T)); assert.ok(I.includes('nobank|셀렉트인') && I.includes('nobank|겐더샵') && !I.includes('st|k')); });
test('[5] 예정 → 지남 → 지급완료 미입금 → 입금 확인까지 알림 번호가 하나이고, 입금이 확인돼야 해결', () => {
  const mkT = (st, B) => base({ settle: mk('settle', [settle({ 상태: st })]), bank: mk('bank', [...B, bank({ ID: 'e', 일자: '2026-12-28', 입금: '1', 적요: '기타' }), bank({ ID: 'f', 일자: '2026-12-10', 입금: '1', 적요: '기타' })]) });
  const a = run(mkT('예정', [])), b = run(mkT('지급완료', []), a.store); assert.equal(b.list.filter(x => /^st\|/.test(x.id)).length, 1); assert.equal(b.solved.length, 0);
  const c = run(mkT('지급완료', [bank({ ID: 'z' })]), b.store); assert.ok(c.solved.some(x => x.id === 'st|k'));
});

/* 6. 미래 정산예정액 누락 */
const fut = o => led({ 날짜: '2026-12-20', '플랫폼(자동)': '퀸잇', 쇼핑몰: '퀸잇', 입금예정일: '2027-01-15', 정산예정액: '1,000', ...o });
test('[6] 옛 정산 한 줄이 있다고 그 채널의 앞으로 들어올 돈을 통째로 빼지 않는다', () => {
  const T = base({ ledger: mk('ledger', [fut(), fut({ 날짜: '2026-11-10', 정산예정액: '77' })]), settle: mk('settle', [settle({ 채널: '퀸잇', 대상시작: '2026-11-01', 대상종료: '2026-11-30' })]) }), e = C.estFuture(T, L_(T), C.settlements(T, T0), T0); assert.equal(e.amt, 1000); assert.equal(e.rows.length, 1);
});
test('[6] 정산액·입금예정일이 빈 매출은 0원으로 묻지 않고 따로 알린다', () => { const T = base({ ledger: mk('ledger', [fut(), fut({ 정산예정액: '' }), fut({ 입금예정일: '' })]) }), e = C.estFuture(T, L_(T), C.settlements(T, T0), T0); assert.equal(e.amt, 1000); assert.equal(e.hole.length, 2); assert.equal(run(T).list.find(a => a.id === 'nosettle|셀렉트인').amt, 200000); });
test('[6] 오늘이 입금예정일이면 앞으로 들어올 돈에 포함, 지난 것은 따로', () => { const T = base({ ledger: mk('ledger', [fut({ 입금예정일: T0 }), fut({ 입금예정일: '2026-12-28' })]) }), e = C.estFuture(T, L_(T), C.settlements(T, T0), T0); assert.deepEqual([e.amt, e.pastAmt], [1000, 1000]); });
test('[6] 정산일정에 아직 없는 포이즌 거래도 앞으로 들어올 돈에 들어간다', () => { const T = base({ poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '100', 정산액: '90', 주문일: '2026-12-27' }]) }); assert.equal(C.estFuture(T, [], C.settlements(T, T0), T0).amt, 90); });

/* 7. 알림 자동 해결 */
const gapT = o => base({ ledger: mk('ledger', daily('2026-10-01', 80)), kream: mk('kream', [kr({ 계정: '셀렉트인', 판매가: '500000' })]), ...o });
test('[7] 달이 두 번 바뀌어도 고치지 않은 지난달 누락은 해결되지 않는다', () => { const a = run(gapT()); assert.ok(ids(a).includes('resell|2026-12|셀렉트인')); const b = run(gapT(), a.store, '2027-02-03'); assert.ok(ids(b).includes('resell|2026-12|셀렉트인')); assert.equal(b.solved.length, 0); });
test('[7] 장부에 금액이 실제로 들어오면 그때 해결', () => { const a = run(gapT()), T = gapT(); T.ledger = mk('ledger', [...daily('2026-10-01', 80), led({ 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '500,000' })]); assert.ok(run(T, a.store).solved.some(x => x.id === 'resell|2026-12|셀렉트인')); });
test('[7] 판매 원본 행이 사라져서 차이가 없어진 것은 해결이 아니라 보류', () => { const a = run(gapT()), b = run(gapT({ kream: mk('kream', [kr({ 계정: '셀렉트인', 상태: '취소' })]) }), a.store); assert.ok(b.held.some(x => x.id === 'resell|2026-12|셀렉트인')); assert.equal(b.solved.length, 0); });
test('[7] 정산·공구 행이 통째로 지워지면 보류', () => {
  const S = base({ settle: mk('settle', [settle({ 상태: '예정' })]) }), a = run(S), b = run(base({ settle: mk('settle', [settle({ 키: '다른것', 지급일: '2027-01-20', 상태: '예정' })]) }), a.store); assert.ok(b.held.some(x => x.id === 'st|k'));
  const E = run(base({ events: mk('events', [ev()]) })), F = run(base({ events: mk('events', [ev({ '셀러명(벤더사명)제품명(업체명)': '다른 공구' })]) }), E.store); assert.ok(F.held.some(x => /^gs\|/.test(x.id))); assert.equal(F.solved.length, 0);
});
test('[7] 취소된 공구는 「해결」이 아니라 조건 변경', () => { const E = run(base({ events: mk('events', [ev()]) })), F = run(base({ events: mk('events', [ev({ 확정구분: '취소' })]) }), E.store); assert.ok(F.over.some(x => /^gs\|/.test(x.id))); assert.equal(F.solved.length, 0); });
test('[7] 원본 행이 절반 아래로 줄면 해결 판단을 멈추고, 확인하면 새 기준으로 삼는다. 다음에 또 줄면 다시 알린다', () => {
  const big = n => base({ events: mk('events', [ev(), ...Array.from({ length: n }, (_, i) => ev({ 확정구분: '취소', '셀러명(벤더사명)제품명(업체명)': 'x' + i }))]) }), a = run(big(60));
  const cutT = base({ events: mk('events', [ev({ 확정구분: '진행완료', 매출: '1' }), ...Array.from({ length: 24 }, (_, i) => ev({ 확정구분: '취소', '셀러명(벤더사명)제품명(업체명)': 'y' + i }))]) }), b = run(cutT, a.store);
  assert.ok(ids(b).includes('shrink|events')); assert.equal(b.solved.length, 0); const c = run(cutT, C.ack(b.store, 'shrink|events', true, 'now')); assert.ok(!ids(c).includes('shrink|events')); assert.equal(c.store['#n|events'].title, '25'); assert.equal(c.solved.filter(x => /^shrink/.test(x.id)).length, 0);
  assert.ok(ids(run(base({ events: mk('events', [ev()]) }), c.store)).includes('shrink|events'));
});
test('[7] 해결됐던 문제가 다시 생기면 예전 「확인」이 남지 않고 새로 뜬다', () => {
  const T = base({ events: mk('events', [ev()]) }), ok = base({ events: mk('events', [ev({ 매출: '1000' })]) }), a = run(T), id = ids(a).find(x => /^gs\|/.test(x)), b = run(ok, C.ack(a.store, id, true, 'now')); assert.ok(b.solved.some(x => x.id === id));
  const c = run(T, b.store).list.find(x => x.id === id); assert.equal(c.ack, ''); assert.equal(c.again, true); assert.equal(c.first, T0);
});
test('[7] 자료 없이 부르면 아무것도 해결 처리하지 않는다. 모르는 종류도 보류', () => { const a = run(gapT()); assert.equal(C.merge([], a.store, T0).solved.length, 0); const m = C.merge([], { '새종류|x': { first: T0, title: 't' } }, T0, base()); assert.equal(m.held.length, 1); });
test('[7] 예전 번호의 확인 표시를 새 번호로 옮긴다', () => { const m = run(base({ settle: mk('settle', [settle({ 상태: '예정' })]) }), { 'late|k': { first: '2026-12-20', ack: 'now', lv: '긴급', title: 't' } }), a = m.list.find(x => x.id === 'st|k'); assert.equal(a.ack, 'now'); assert.equal(m.store['late|k'], undefined); });

/* 8. 실패 · 지연 · 실제 0원 */
test('[8] 오늘 수집: 수집됨 / 수집 전 / 실패 / 확인 불가를 가른다', () => {
  const f = o => C.feeds(base(o), T0).map(x => x.st); assert.deepEqual(f({ todayHead: headRow(T0, '09:10 갱신', '미갱신') }), ['수집됨', '수집 전']); assert.deepEqual(f({ todayHead: headRow('2026-12-28', '18:00', '18:00') }), ['수집 전', '수집 전']);
  assert.deepEqual(f({ today: { err: 'x' } }), ['수집 실패', '수집 실패']); assert.deepEqual(f({}), ['확인 불가', '확인 불가']);
});
test('[8] 계정별: 수집을 마친 0원만 「실제 0원」', () => {
  const s = o => ({ 쇼핑몰: '가몰', 로그인ID: 'a1', 마지막주문수집: '2026-12-28 09:00', 동기화: '2026-12-28 10:00', 주문수집결과: '1', ...o }), st = (o, t) => C.accounts(base({ sbn: mk('sbn', [s(o)]) }), [], { rows: [] }, '2026-12-27', t)[0].st;
  assert.equal(st({}), '실제 0원'); assert.equal(st({ 마지막주문수집: '2026-12-25 09:00' }), '갱신 지연'); assert.equal(st({ 메시지: '비밀번호 오류' }), '수집 실패'); assert.equal(st({ 마지막주문수집: '' }), '수집 기록 없음'); assert.equal(st({ 동기화: '2026-12-25 1:00' }), '확인 불가'); assert.equal(st({ 마지막주문수집: '2026-12-27 09:00' }, T0), '일부 시간만 수집');
});
test('[8] 매일 채워지는 표가 0행이면 0원이 아니라 실패', () => { for (const id of ['ledger', 'settle', 'config', 'sbn', 'kream', 'poizon', 'events', 'products', 'bank']) assert.throws(() => mk(id, []), /비어 있음/, id); });
test('[8] 수식 오류 칸은 세어서 알린다', () => { const T = base({ ledger: mk('ledger', [led({ 매출액: '#N/A' })]) }); assert.equal(T.ledger.cellErr, 1); assert.ok(ids(run(T)).includes('cell|ledger')); });
test('[8] 동기화 기록이 아예 없으면 정상으로 넘기지 않는다', () => assert.ok(ids(run(base({ config: mk('config', [{ 키: 'x', 값: '1' }]) }))).includes('sync|krm_synced_셀렉트인')));
