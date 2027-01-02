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
const settle = (o) => ({ 키: 'k', 법인: '셀렉트인', 채널: '크림', 지급일: '2026-12-18', 정산금액: '1,000,000', 상태: '지급완료', ...o }), bank = o => ({ 법인: '셀렉트인', 통장: '가상통장', 일자: '2026-12-18', 입금: '1000000', 적요: 'KREAM 정산', ...o });
test('정산↔통장: 겐더샵은 추정하지 않는다', () => { const r = C.settlements(base({ settle: mk('settle', [settle({ 키: 'c', 법인: '겐더샵' })]), bank: mk('bank', [bank()]) }), T0).rows; assert.equal(r[0].cash, '권한 없음'); assert.equal(r[0].done, false); });
test('정산: 통장 자료 기간 밖은 「없음」이지 미입금이 아니다. 휴일이면 다음 영업일부터 늦음', () => {
  const T = base({ settle: mk('settle', [settle({ 지급일: '2026-12-25', 상태: '예정' })]), bank: mk('bank', [bank()]) });
  assert.equal(C.settlements(T, '2026-12-28').rows[0].late, false); const s = C.settlements(T, T0).rows[0]; assert.equal(s.late, true); assert.equal(s.cash, '통장자료 없음');
});
const cfg = (d = '2026-12-28', range = '2026-10-01~2026-12-31') => mk('config', [GEN, SEL].flatMap(c => [{ 키: 'krm_synced_' + c, 값: d + ' 18:00' }, { 키: 'pzn_synced_' + c, 값: d + ' 18:00' }, ...(range ? [{ 키: 'krm_range_' + c, 값: '정산일 ' + range }, { 키: 'pzn_range_' + c, 값: '거래성공일 ' + range }] : [])])), GEN = '겐더샵', SEL = '셀렉트인';
const L_ = T => C.ledger(T), DAY = base({ ledger: mk('ledger', [led({ 날짜: '2026-12-28' }), led({ 날짜: '2026-12-28', 법인: '겐더샵', 쇼핑몰ID: 'g1', 매출액: '1' })]) });
const kr = o => ({ 계정: '겐더샵', 주문번호: 'A1', 상태: '판매자 지급완료', 판매가: '50000', 주문일: '2026-11-30 1:00', 정산일: '2026-12-02 0:01', ...o });
test('크림 매출 누락: 정산일 기준, 취소 제외', () => { const T = base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', [kr(), kr({ 주문번호: 'A2', 상태: '취소' }), kr({ 주문번호: 'A3', 상태: '정산 대기' })]) }), g = C.resellGap(T, L_(DAY), ['2026-11', '2026-12']); assert.equal(g.length, 2); assert.equal(g[0].gap, 0); assert.equal(g[1].gap, 100000); assert.equal(g[1].st, '장부 누락'); });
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
test('담당 구분: 겐더샵 문제는 김승현, 셀렉트인은 진금영', () => { const T = base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', [kr({ 판매가: '500000' }), kr({ 계정: '셀렉트인', 판매가: '500000' })]) }); assert.deepEqual(C.alerts(T, T0).filter(a => /^resell/.test(a.id)).map(a => a.owner).sort(), ['김승현', '진금영']); });
test('원본 실패는 0이 아니라 긴급 알림', () => assert.ok(C.alerts(base({ ledger: { err: '시트를 읽지 못함', tab: '일별입력' } }), T0).some(a => a.id === 'src|ledger' && a.lv === '긴급')));
test('미수금: 입금확인 Y는 제외, 분할 약속 합계 표시', () => {
  const T = base({ ledger: mk('ledger', [led({ 채널그룹: '도소매', 쇼핑몰: '(주)가나', 정산예정액: '300' }), led({ 채널그룹: '도소매', 쇼핑몰: '다라', '입금확인(Y)': 'Y' })]), settle: mk('settle', [settle({ 키: '1', 채널: '공동구매', 비고: '(주)가나 1차', 정산금액: '100', 상태: '예정' })]) }), r = C.receivables(C.ledger(T), C.settlements(T, T0), T0);
  assert.equal(r.length, 1); assert.equal(r[0].planSum, 100);
});
test('회전: 재고 연결이 없으면 남은 일수를 만들지 않는다', () => { const T = base({ raw: mk('raw', [{ 월: '2026-10', 주문일: '20261001', 수량: '3', 주문금액: '1', 품번: '9', 상태구분: '주문(완료)' }, { 월: '2026-10', 주문일: '20261010', 수량: '3', 주문금액: '1', 품번: '9', 상태구분: '회수(완료)' }]) }), v = C.turnover(T, C.goods(T)); assert.equal(v.rows[0].qty, 3); assert.equal(v.rows[0].days, null); });
test('빈 자료로도 화면 계산이 멈추지 않는다', () => { const T = base(); C.calendar(T, T0); C.checks(T, T0); C.monitor(T); C.overseas(T, T0); C.partners([], T0); C.sellers([], T0); C.alerts({}, T0); });
test('원본 실패 알림은 긴급 중에서도 맨 위', () => { const m = C.merge([{ id: 'a', lv: '긴급', amt: 9e9 }, { id: 'src|x', lv: '긴급', amt: 0 }], {}, T0); assert.equal(m.list[0].id, 'src|x'); });

/* ===== 교차 검증 회귀 테스트 (2026-12-29) — 항목 번호는 CHANGES.md 와 같다 ===== */
const V_ = (T, t = T0) => C.live(T, L_(T), t), run = (T, store = {}, t = T0) => C.merge(C.alerts(T, t, store), store, t, T), ids = m => m.list.map(a => a.id);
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
test('[4] 이름·금액·날짜가 맞고 하나뿐이어도 「후보」까지만. 거래번호는 연결 근거가 아니다', () => { const r = pair([{}], [{}])[0]; assert.equal(r.cash, '입금 후보'); assert.equal(r.done, false); assert.equal(r.bank, undefined); assert.equal(r.cand[0].id, 'b0'); });
test('[4] 같은 금액 정산 둘에 입금 하나: 아무 쪽도 확정하지 않는다', () => assert.deepEqual(pair([{}, {}], [{}]).map(x => x.cash), ['확인 필요', '확인 필요']));
test('[4] 입금자 이름이 다르면 금액이 같아도 확정하지 않는다', () => { const r = pair([{}], [{ 적요: '홍길동' }])[0]; assert.equal(r.cash, '확인 필요'); assert.ok(!r.bank); });
test('[4] 금액이 조금이라도 다르면 수수료로 보여도 자동 확정하지 않고 후보만 남긴다', () => { const r = pair([{}], [{ 입금: '999500' }])[0]; assert.equal(r.cash, '확인 필요'); assert.equal(r.done, false); assert.equal(r.cand[0].id, 'b0'); assert.match(r.maybe, /차이 500원/); for (const x of ['1000500', '998999']) assert.equal(pair([{}], [{ 입금: x }])[0].cash, '입금 미확인'); });
test('[4] 거래번호가 없거나 같은 번호에 내용이 다르면 강한 후보로도 보지 않는다', () => { assert.equal(pair([{}], [{ ID: '' }])[0].cash, '확인 필요'); assert.equal(pair([{}], [{ ID: 'z' }, { ID: 'z', 입금: '7' }])[0].cash, '확인 필요'); });
test('[4] 똑같은 정산 줄은 한 번만 세고, 번호는 같은데 내용이 다르거나 대상기간이 겹치면 확인 필요', () => {
  const B = mk('bank', [bank({ ID: 'a' }), bank({ ID: 'e', 일자: '2026-12-28', 입금: '1', 적요: '기타' })]), f = S => C.settlements(base({ settle: mk('settle', S), bank: B }), T0);
  const a = f([settle(), settle()]); assert.equal(a.rows.length, 1); assert.equal(a.dup, 1); assert.equal(a.rows[0].cash, '입금 후보'); const b = f([settle(), settle({ 정산금액: '5' })]).rows; assert.deepEqual(b.map(x => x.cash), ['확인 필요', '확인 필요']); assert.notEqual(b[0].key, b[1].key);
  assert.equal(f([settle({ 대상시작: '2026-12-01', 대상종료: '2026-12-10' }), settle({ 키: 'm', 정산금액: '9', 대상시작: '2026-12-08', 대상종료: '2026-12-14' })]).rows[0].cash, '확인 필요');
});
test('[4] 같은 통장 행이 두 번 올라와도 후보는 하나. 다른 법인 통장은 후보가 아니다', () => { const T = base({ settle: mk('settle', [settle()]), bank: mk('bank', [bank({ ID: 'x' }), bank({ ID: 'x' }), bank({ ID: 'y', 법인: '겐더샵' })]) }), c = C.settlements(T, T0).rows[0]; assert.equal(c.cash, '입금 후보'); assert.deepEqual(c.cand.map(x => x.id), ['x']); });
test('[4] 지급일에서 너무 떨어진 입금은 연결하지 않는다', () => assert.equal(pair([{ 지급일: '2026-12-10' }], [{ 일자: '2026-12-28' }, { 일자: '2026-12-05', 입금: '5' }])[0].cash, '입금 미확인'));

/* 5. 지급완료 뒤 실입금 미확인 */
test('[5] 플랫폼 지급완료인데 통장에 없으면 긴급 알림, 완료 금액에 넣지 않는다', () => { const T = base({ settle: mk('settle', [settle()]), bank: mk('bank', [bank({ 일자: '2026-12-10', 입금: '5' }), bank({ 일자: '2026-12-28', 입금: '1' })]) }), a = run(T).list.find(x => x.id === 'st|k'); assert.equal(a.lv, '긴급'); assert.match(a.title, /지급완료인데 통장에 없어요/); assert.equal(C.settlements(T, T0).rows[0].done, false); });
test('[5] 통장 자료가 없는 기간은 「미입금」이라 하지 않고 확인 전으로 묶어 알린다. 겐더샵은 따로', () => { const T = base({ settle: mk('settle', [settle(), settle({ 키: 'g', 법인: '겐더샵' })]), bank: mk('bank', [bank({ 일자: '2026-12-17', 입금: '5' })]) }), I = ids(run(T)); assert.ok(I.includes('nobank|셀렉트인') && I.includes('nobank|겐더샵') && !I.includes('st|k')); });
test('[5] 예정 → 지남 → 지급완료 미입금 → 입금 확인까지 알림 번호가 하나이고, 입금이 확인돼야 해결', () => {
  const mkT = (st, B) => base({ settle: mk('settle', [settle({ 상태: st, 비고: st === '지급완료' ? '하나은행 12/18 입금 확인' : '' })]), bank: mk('bank', [...B, bank({ ID: 'e', 일자: '2026-12-28', 입금: '1', 적요: '기타' }), bank({ ID: 'f', 일자: '2026-12-10', 입금: '1', 적요: '기타' })]) });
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
test('[6] 정산일정에 아직 없는 포이즌 거래도 앞으로 들어올 돈에 들어간다', () => { const T = base({ poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '100', 정산액: '90', 주문일: '2026-12-26', 거래성공일: '2026-12-27' }]) }), N = { ...T, poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '100', 정산액: '90', 주문일: '2026-12-27' }]) }; T.config = N.config = cfg(); assert.equal(C.estFuture(T, [], C.settlements(T, T0), T0).amt, 90); const e = C.estFuture(N, [], C.settlements(N, T0), T0); assert.equal(e.amt, 0); assert.equal(e.checkAmt, 90); });

/* 7. 알림 자동 해결 */
const gapT = o => base({ config: cfg(), ledger: mk('ledger', daily('2026-10-01', 89)), kream: mk('kream', [kr({ 계정: '셀렉트인', 판매가: '500000' })]), ...o });
test('[7] 달이 두 번 바뀌어도 고치지 않은 지난달 누락은 해결되지 않는다', () => { const a = run(gapT()); assert.ok(ids(a).includes('resell|2026-12|셀렉트인')); const b = run(gapT(), a.store, '2027-02-03'); assert.ok(ids(b).includes('resell|2026-12|셀렉트인')); assert.equal(b.solved.length, 0); });
test('[7] 장부에 금액이 실제로 들어오면 그때 해결', () => { const a = run(gapT()), T = gapT(); T.ledger = mk('ledger', [...daily('2026-10-01', 89), led({ 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '500,000' })]); assert.ok(run(T, a.store).solved.some(x => x.id === 'resell|2026-12|셀렉트인')); });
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

/* ===== 독립 검토 2차: 부분 반영 · 검산 · 비교 근거 · 계산서별 잔액 · 긴급 표시 ===== */
test('[2] 장부가 실시간보다 건수가 적으면 「일부만 들어옴」으로 알리고, 다 들어온 것을 확인해야 해결', () => {
  const mkT = (n, live = [td({ 건수: '5' })]) => base({ ledger: mk('ledger', n ? [led({ 날짜: '2026-12-28', 쇼핑몰ID: 'a1', 주문건수: String(n), 매출액: '5,000' })] : [led({ 날짜: '2026-12-27' })]), today: mk('today', live) }), a = run(mkT(2)), id = 'bookpart|2026-12-28|사방넷|셀렉트인|가몰|a1';
  assert.ok(ids(a).includes(id)); assert.equal(V_(mkT(2)).rows.length, 0); const b = run(mkT(2, []), a.store); assert.ok(b.held.some(x => x.id === id)); assert.equal(b.solved.length, 0); assert.ok(run(mkT(5, []), b.store).solved.some(x => x.id === id)); assert.ok(!ids(run(mkT(5))).includes(id));
});
test('[2] 장부에 같은 날·계정·금액이 두 줄이면 지우지 않고 알린다', () => { const T = base({ ledger: mk('ledger', [led({ 쇼핑몰ID: 'a1' }), led({ 쇼핑몰ID: 'a1' }), led({ 쇼핑몰ID: 'a2' })]) }); assert.equal(V_(T).twice.length, 1); assert.equal(C.pnl(L_(T)).sales, 300000); assert.ok(ids(run(T)).some(x => /^booktwice/.test(x))); });
test('[2] 크림·포이즌은 법인+주문번호로 겹침을 없애고 나중 줄을 쓴다. 번호 없는 줄과 다른 법인은 합치지 않는다', () => { const R = C.resell(base({ kream: mk('kream', [kr({ 상태: '정산 대기' }), kr(), kr({ 계정: '셀렉트인' }), kr({ 주문번호: '' }), kr({ 주문번호: '' })]) })).kream; assert.equal(R.length, 4); assert.equal(R[0].st, '판매자 지급완료'); });
test('[3] 실제 0원은 0원, 매출액이 전부 비면 합계도 없음', () => { const p = o => C.pnl(L_(base({ ledger: mk('ledger', [led(o)]) }))); assert.equal(p({ 매출액: '0' }).sales, 0); assert.equal(p({ 매출액: '' }).sales, null); assert.equal(L_(base({ ledger: mk('ledger', [led({ 주문건수: '' })]) }))[0].cnt, null); });
test('[3] 검산: 원본이 비었거나 오류면 「일치」가 아니라 확인 불가', () => {
  const dash = (v = '100,000') => ({ raw: [['월초', '2026-12-01'], ['기준일(확정)', '2026-12-27'], ['월누적 매출', v], ['월누적 이익', '30,000']], n: 4 }), one = mk('ledger', [led()]), st = o => C.checks(base(o), T0).map(c => c.st);
  assert.deepEqual(st({ dash: dash(), ledger: one }), ['일치', '일치', '일치']); for (const o of [{}, { ledger: one }, { dash: dash() }, { dash: dash(''), ledger: { err: 'x' } }, { dash: { err: 'x' }, ledger: { err: 'x' } }]) { const c = C.checks(base(o), T0); assert.ok(c.length >= 3); assert.equal(c[0].st, '확인 불가'); assert.equal(c[0].ok, false); }
  assert.equal(st({ dash: dash(''), ledger: one })[0], '확인 불가'); assert.equal(st({ dash: dash(), ledger: mk('ledger', [led(), led({ 매출액: '' })]) })[0], '확인 불가'); assert.equal(st({ closing: { err: 'x' }, ledger: one }).length, 4);
  const c = C.checks(base({ ledger: mk('ledger', [led(), led({ 이익: '' })]) }), T0).at(-1); assert.equal(c.a, 1); assert.match(c.note, /계산 못 한 행 1개/); assert.equal(C.checks(base({ ledger: mk('ledger', [led({ 이익: '' })]) }), T0).at(-1).st, '확인 불가');
});
const G_ = (o, L = L_(DAY), ym = '2026-12') => C.resellGap(base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', [kr()]), ...o }), L, [ym]).find(g => g.pf === '크림' && g.corp === '겐더샵');
test('[4b] 크림 비교: 동기화 기록·원본·기간 근거가 없으면 누락도 일치도 아니다', () => {
  assert.equal(G_().st, '장부 누락'); assert.equal(G_({ config: mk('config', [{ 키: 'x', 값: '1' }]) }).st, '확인 불가'); assert.equal(G_({ kream: { err: 'x' } }).gap, null); assert.equal(G_({ ledger: { err: 'x' } }).gap, null);
  assert.equal(G_({ config: cfg('2026-11-20') }).st, '확인 불가'); assert.equal(G_({ config: cfg('2026-12-28', '') }).st, '확인 불가'); assert.equal(G_({ kream: mk('kream', [kr(), kr({ 주문번호: 'B', 판매가: '' })]) }).st, '확인 불가');
});
test('[4b] 크림 비교: 양쪽을 마지막 동기화 전날까지만 자른다', () => { const L = L_(base({ ledger: mk('ledger', [led({ 날짜: '2026-12-02', 법인: '겐더샵', 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '50,000' }), led({ 날짜: '2026-12-27', 법인: '겐더샵', 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '70,000' })]) })), g = G_({ config: cfg('2026-12-20') }, L); assert.equal(g.asOf, '2026-12-19'); assert.equal(g.gap, 0); assert.equal(g.st, '일치'); assert.equal(G_({}, L).st, '장부 초과'); });
test('[4b] 포이즌: 거래성공일이 없으면 비교 보류이고 누락 알림을 내지 않는다. 거래성공일이 모이면 그 날짜로 비교', () => {
  const pz = o => ({ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '900,000', 정산액: '1', 주문일: '2026-11-28', ...o }), f = R => base({ config: cfg(), ledger: DAY.ledger, poizon: mk('poizon', R) }), T = f([pz()]), g = C.resellGap(T, L_(T), ['2026-11'])[0];
  assert.equal(g.st, '비교 보류'); assert.equal(g.gap, null); assert.equal(g.ops, 900000); const I = ids(run(T)); assert.ok(I.includes('basis|포이즌|셀렉트인')); assert.ok(!I.some(x => /^resell/.test(x)));
  const U = f([pz({ 거래성공일: '2026-12-03' })]), h = C.resellGap(U, L_(U), ['2026-11', '2026-12']).filter(x => x.pf === '포이즌'); assert.equal(h.find(x => x.ym === '2026-12').gap, 900000); assert.equal(h.find(x => x.ym === '2026-11').gap, 0); assert.equal(h.find(x => x.ym === '2026-11').ops, 900000); assert.equal(h.find(x => x.ym === '2026-12').ops, 0);
});
test('[4b] 포이즌 거래성공일 열이 아직 없다고 「머리글이 바뀜」 알림을 내지 않는다', () => { const s = contract.sources.poizon, cols = s.cols.filter(c => c !== '거래성공일'); assert.deepEqual(G.project(s, [cols, cols.map(() => 'x')]).missing, []); });
/* 미수금 */
const inv = o => led({ 채널그룹: '도소매', 쇼핑몰: '(주)가나상사', '플랫폼(자동)': '도소매', 날짜: '2026-11-30', 정산예정액: '300', 입금예정일: '2026-12-30', ...o }), part = o => settle({ 채널: '공동구매', 비고: '(주)가나상사 · 하나은행 12/10 입금 확인', 대상시작: '2026-11-30', 대상종료: '2026-11-30', 지급일: '2026-12-10', 정산금액: '100', ...o }), dep = o => bank({ 일자: '2026-12-10', 입금: '100', 적요: '(주)가나상사', ...o });
const ar = (I, S = [], B = []) => { const T = base({ ledger: mk('ledger', I), settle: S.length ? mk('settle', S) : base().settle, bank: mk('bank', [dep({ ID: 'first', 일자: '2026-12-01', 입금: '1', 적요: '기타' }), ...B, dep({ ID: 'last', 일자: '2026-12-28', 입금: '1', 적요: '기타' })]) }); return C.receivables(L_(T), C.settlements(T, T0), T0); };
test('[6] 분할입금: 통장에서 확인된 것만 그 계산서 잔액에서 뺀다', () => {
  const r = ar([inv()], [part({ 키: '1' }), part({ 키: '2', 지급일: '2027-01-15', 정산금액: '200', 상태: '예정' })], [dep({ ID: 'd1' })])[0]; assert.deepEqual([r.amt, r.got, r.bal, r.planSum], [300, 100, 200, 200]);
  const q = ar([inv()], [part({ 키: '1' })])[0]; assert.deepEqual([q.got, q.said, q.bal], [0, 100, 300]); assert.match(q.why, /통장 확인 전/);
});
test('[6] 같은 거래처 계산서 두 장: 발행일이 맞는 쪽에서만 빼고, 어느 것인지 모르면 빼지 않는다', () => {
  const two = [inv(), inv({ 날짜: '2026-12-05', 정산예정액: '500' })]; assert.deepEqual(ar(two, [part()], [dep({ ID: 'd1' })]).map(x => x.bal), [200, 500]);
  const r = ar(two, [part({ 대상시작: '', 대상종료: '' })], [dep({ ID: 'd1' })]); assert.deepEqual(r.map(x => x.bal), [300, 500]); assert.match(r[0].why, /여러 장/);
});
test('[6] 일정에 없는 입금은 연결 전으로 보여주고, 더 들어온 돈·다 들어온 계산서도 표시한다', () => { assert.match(ar([inv()], [], [dep({ ID: 'd1' })])[0].why, /연결 못 한 입금/); assert.match(ar([inv({ 정산예정액: '100' })], [part()], [dep({ ID: 'd1' })])[0].why, /모두 확인/); assert.match(ar([inv({ 정산예정액: '50' })], [part()], [dep({ ID: 'd1' })])[0].why, /발행액보다 많음/); });
/* 알림 */
test('[7] 준비 안 된 공구가 시작돼도(기간 경과) 해결로 넘어가지 않는다', () => { const T = base({ events: mk('events', [ev({ '시작일-종료일': '1230-0105' })]) }), a = run(T), id = ids(a).find(x => /^gp\|/.test(x)); assert.ok(id); const b = run(T, a.store, '2026-12-31'); assert.ok(b.held.some(x => x.id === id)); assert.equal(b.solved.length, 0); });
test('[7] 갱신이 멈춘 자료로는 해결하지 않는다: 포이즌 발송 대기', () => { const P = s => ({ config: cfg('2026-12-29'), poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: s, 탭: s === '발송 대기' ? 'WAIT_SHIPPING' : 'X', 판매가: '1' }]) }), a = run(base(P('발송 대기'))); assert.ok(ids(a).includes('ship|셀렉트인')); assert.ok(run(base(P('판매자 발송 완료')), a.store).held.some(x => x.id === 'ship|셀렉트인')); assert.ok(run(base({ ...P('판매자 발송 완료'), config: cfg('2026-12-30') }), a.store, '2026-12-30').solved.some(x => x.id === 'ship|셀렉트인')); });
test('[7] 보류 항목은 긴급도를 간직한다(HOME에서 긴급 보류를 따로 보여주기 위해)', () => { const a = run(gapT()), b = run(gapT({ kream: { err: 'x', tab: '크림' } }), a.store); assert.equal(b.held.find(x => /^resell/.test(x.id)).lv, '긴급'); });
test('[7] HOME: 긴급은 확인했어도, 보류여도, 개수가 많아도 접힌 칸으로 숨기지 않는다', () => {
  const a = (id, lv, ack = '') => ({ id, lv, ack }), b = C.board([a('1', '긴급'), a('2', '긴급'), a('3', '긴급'), a('4', '검토'), a('5', '긴급', 'now'), a('6', '검토', 'now')], [a('7', '긴급'), a('8', '검토')], 2), I = x => x.map(y => y.id).join();
  assert.deepEqual([I(b.show), I(b.fold), I(b.hot), I(b.rest), I(b.heldHot), I(b.heldRest)], ['1,2,3', '4', '5', '6', '7', '8']);
});

/* ===== 독립 검토 3차 ===== */
const RE = o => led({ 법인: '겐더샵', 채널그룹: '리셀', '플랫폼(자동)': '크림', 날짜: '2026-12-02', 매출액: '50,000', ...o }), withBook = R => { const T = base({ config: cfg(), kream: mk('kream', [kr()]), ledger: mk('ledger', [led({ 날짜: '2026-12-28' }), ...R]) }); return { T, g: C.resellGap(T, L_(T), ['2026-12']).find(g => g.pf === '크림' && g.corp === '겐더샵') }; };
test('[3차-1] 장부 매출액이 빈칸·수식 오류면 차이를 계산하지 않고, 누락 알림도 내지 않는다', () => {
  for (const v of ['', '#REF!', '미정']) { const { T, g } = withBook([RE({ 매출액: v })]); assert.equal(g.st, '확인 불가', v); assert.deepEqual([g.gap, g.book], [null, null]); assert.match(g.why, /매출액이 빈/); const I = ids(run(T)); assert.ok(!I.some(x => x.startsWith('resell|'))); assert.ok(I.includes('resellna|2026-12|겐더샵')); }
  assert.equal(withBook([RE(), RE({ 날짜: '2026-12-05', 매출액: '' })]).g.gap, null); assert.equal(withBook([RE({ 매출액: '0' })]).g.gap, 50000); assert.equal(withBook([RE()]).g.st, '일치');
});
test('[3차-1] 날짜·법인을 모르는 장부 행이 있거나 장부가 그 달까지 안 적혔으면 확인 불가. 다른 법인의 빈칸은 영향 없음', () => {
  assert.equal(withBook([RE({ 날짜: '' })]).g.gap, null); assert.equal(withBook([RE({ 법인: '' })]).g.gap, null); assert.equal(withBook([RE(), RE({ 법인: '셀렉트인', 매출액: '' })]).g.st, '일치');
  assert.equal(G_({}, L_(base({ ledger: mk('ledger', [led({ 날짜: '2026-11-30' })]) }))).st, '확인 불가'); assert.equal(G_({}, []).st, '확인 불가');
});
/* 지급내역으로 원본이 다 모였는지 증명 */
const kp = (sd, pd, pay, n) => kr({ 주문번호: n, 정산일: sd, 지급예정일: pd, 정산액: String(pay) }), ps = (d, amt, o) => settle({ 키: 'p' + d, 법인: '겐더샵', 지급일: d, 정산금액: String(amt), ...o }), K3 = [kp('2026-11-28', '2026-12-04', 10, 'a'), kp('2026-12-03', '2026-12-11', 20, 'b'), kp('2026-12-10', '2026-12-18', 30, 'c')], P3 = [ps('2026-12-04', 10), ps('2026-12-11', 20), ps('2026-12-18', 30)];
const GP = (K, P) => G_({ config: cfg('2026-12-28', ''), kream: mk('kream', K), settle: mk('settle', P) });
test('[3차-1] 첫 판매일이 월초라는 것만으로는 부족하고, 지급내역과 원 단위로 이어질 때만 비교하며 근거를 남긴다', () => {
  assert.equal(GP([kp('2026-12-01', '2026-12-11', 20, 'b')], [ps('2027-02-01', 1)]).gap, null); const g = GP(K3, P3); assert.equal(g.st, '장부 누락'); assert.equal(g.asOf, '2026-12-10'); assert.match(g.basis[0], /원 단위로 일치/); assert.equal(g.basis.length, 4); assert.equal(g.gap, 100000);
});
test('[3차-1] 주문이 하나라도 빠졌거나 지급내역이 비면 그 앞까지만 인정', () => {
  assert.equal(GP(K3, [P3[0], P3[1], ps('2026-12-18', 99)]).asOf, '2026-12-03'); assert.equal(GP(K3, [P3[0], ps('2026-12-11', ''), P3[2]]).gap, null); assert.equal(GP(K3, [P3[1], P3[2]]).gap, null); assert.equal(GP([K3[0], K3[2]], P3).gap, null);
  assert.equal(GP([K3[0], kp('2026-12-03', '2026-12-11', 25, 'b'), kp('2026-12-10', '2026-12-18', 25, 'c')], P3).asOf, '2026-12-10'); assert.equal(GP([...K3, kp('2026-12-05', '', 5, 'z')], P3).gap, null);
});
test('[3차-2] 카카오 정산에 지그재그 입금은 금액·날짜·법인·거래번호가 같아도 확인되지 않는다', () => {
  for (const [ch, memo] of [['카카오', '지그재그정산'], ['카카오톡스토어', '지그재그정산'], ['지그재그', '카카오톡스토어정산'], ['지마켓', '옥션'], ['쿠팡', '쿠팡풀필먼트서'], ['에이블리', '퀸잇정산'], ['카카오', '카카오정산']]) { const r = pair([{ 채널: ch }], [{ 적요: memo }])[0]; assert.equal(r.done, false, ch + memo); assert.equal(r.cash, '확인 필요', ch + memo); assert.ok(!r.strong); assert.equal(r.cand.length, 1); }
  assert.equal(C.channel('카카오'), ''); assert.equal(C.channel('카카오스타일 (지그재그, 포스티)'), '지그재그'); assert.equal(C.channel('쿠팡 로켓그로스'), '쿠팡 로켓그로스'); assert.equal(pair([{ 채널: '지그재그' }], [{ 적요: '카카오스타일정산' }])[0].cash, '입금 후보');
});
test('[3차-2] 연결 근거: 통장 매칭 칸의 정산 키, 정산일정 비고의 입금 확인 날짜', () => {
  assert.deepEqual((x => [x.cash, x.how, x.bankId])(pair([{}], [{ 매칭: 's0' }])[0]), ['입금 확인', '통장내역 매칭 칸', 'b0']); assert.equal(pair([{}], [{ 매칭: 's0', 입금: '900000' }])[0].cash, '확인 필요'); assert.notEqual(pair([{}], [{ 매칭: '다른것' }])[0].cash, '입금 확인');
  assert.equal(pair([{ 비고: '하나은행 12/18 입금 확인' }], [{}])[0].how, '정산일정 비고'); assert.equal(pair([{ 비고: '하나은행 12/17 입금 확인' }], [{}])[0].cash, '입금 후보'); assert.equal(pair([{ 비고: '12/18 입금 확인', 상태: '예정' }], [{}])[0].cash, '입금 후보'); assert.notEqual(pair([{ 비고: '12/18 입금 확인', 채널: '카카오' }], [{ 적요: '지그재그정산' }])[0].cash, '입금 확인');
});
const mt = (S, B) => base({ settle: mk('settle', S), bank: mk('bank', [...B, bank({ ID: 'e', 일자: '2026-12-28', 입금: '1', 적요: '기타' })]) });
test('[3차-2] 직접 고르기: 고르면 확인, 취소하면 후보로, 통장이나 정산이 바뀌면 자동으로 풀림', () => {
  const S = [settle()], B = [bank({ ID: 'b1', 입금: '999500' })], T = mt(S, B), a = run(T), s = C.settlements(T, T0, a.store).rows[0]; assert.ok(ids(a).includes('bankpick')); const st = C.link(a.store, s, 'b1', T0), f = (X, st) => C.settlements(X, T0, st).rows[0];
  assert.deepEqual((x => [x.cash, x.how, x.bank])(f(T, st)), ['입금 확인', '직접 확인', 999500]); const m = run(T, st); assert.ok(!ids(m).includes('bankpick')); assert.ok(m.store['#m|k']); assert.equal(f(T, C.link(st, s, '', T0)).cash, '확인 필요');
  for (const X of [mt(S, [bank({ ID: 'b1', 입금: '999000' })]), mt([settle({ 정산금액: '1,000,001' })], B), mt(S, [])]) { assert.equal(f(X, st).done, false); assert.match(f(X, st).maybe, /다시 골라야/); }
  assert.deepEqual(C.link({}, s, '없는번호', T0), {}); const two = mt([settle(), settle({ 키: 'k2' })], [bank({ ID: 'b1' })]), R = C.settlements(two, T0).rows, both = C.link(C.link({}, R[0], 'b1', T0), R[1], 'b1', T0); assert.equal(C.settlements(two, T0, both).rows.filter(x => x.done).length, 0); assert.ok(C.settlements(two, T0, both).rows.every(x => /다른 정산에도/.test(x.maybe)));
});
/* estFuture */
const eq = (S, L = [fut({ 날짜: '2026-12-20', 주문건수: '1' })]) => { const T = base({ ledger: mk('ledger', L), settle: S.length ? mk('settle', S) : base().settle }); return { T, L: L_(T), e: C.estFuture(T, L_(T), C.settlements(T, T0), T0) }; }, qs = o => settle({ 키: 'q', 채널: '퀸잇', 지급일: '2027-01-15', 상태: '예정', 정산금액: '900', 대상시작: '2026-12-16', 대상종료: '2026-12-31', ...o }), N = e => ['covered', 'rows', 'check', 'hole', 'past', 'old'].map(k => e[k].length).join();
test('[3차-3] 금액 미등록 정산이 기간을 덮어도 매출이 사라지지 않고 확인 필요로 남는다', () => {
  const { T, e } = eq([qs({ 정산금액: '' })]); assert.equal(N(e), '0,0,1,0,0,0'); assert.equal(e.amt, 0); assert.equal(e.checkAmt, 1000); assert.match(e.check[0].why, /금액이 없음/); assert.ok(ids(run(T)).includes('estcheck|셀렉트인'));
});
test('[3차-3] 법인 불명·상태 불명·번호 충돌·기간 겹침도 확인 필요. 정상 정산은 덮고(중복 없음), 없으면 합계에 한 번만', () => {
  for (const S of [[qs({ 법인: '' })], [qs({ 상태: '' })], [qs({ 상태: '???' })], [qs(), qs({ 정산금액: '5' })], [qs(), qs({ 키: 'q2', 대상시작: '2026-12-10', 대상종료: '2026-12-20' })], [qs(), qs({ 키: 'q3', 정산금액: '' })]]) { const { e } = eq(S); assert.equal(N(e), '0,0,1,0,0,0', JSON.stringify(S)); assert.equal(e.amt, 0); }
  assert.equal(N(eq([qs()]).e), '1,0,0,0,0,0'); assert.equal(N(eq([]).e), '0,1,0,0,0,0'); assert.equal(N(eq([qs({ 법인: '겐더샵' })]).e), '0,1,0,0,0,0'); assert.equal(N(eq([qs({ 대상종료: '2026-12-19' })]).e), '0,1,0,0,0,0');
});
test('[3차-3] 모든 매출 행은 여섯 칸 가운데 정확히 하나에만 들어간다', () => {
  const L = [fut(), fut({ 정산예정액: '' }), fut({ 입금예정일: '2026-12-20' }), fut({ 날짜: '2026-08-01', 입금예정일: '2026-08-10' }), fut({ 날짜: '2026-08-01', 정산예정액: '' }), fut({ '플랫폼(자동)': '에이블리' }), fut({ 법인: '겐더샵' })]; for (const S of [[], [qs()], [qs({ 정산금액: '' })], [qs({ 법인: '' })]]) { const { e } = eq(S, L), all = ['covered', 'rows', 'check', 'hole', 'past', 'old'].flatMap(k => e[k]).map(r => r.row); assert.equal(all.length, L.length); assert.equal(new Set(all).size, L.length); }
});
test('[3차-3] 크림 대기·포이즌도 금액 없는 정산 줄 때문에 사라지지 않는다. 거래성공일이 없어 모르는 거래는 확인 필요', () => {
  const f = (S, o) => { const T = base({ settle: S.length ? mk('settle', S) : base().settle, ...o }); return C.estFuture(T, [], C.settlements(T, T0), T0); }, K = { kream: mk('kream', [kr({ 상태: '정산 대기', 정산액: '70', 지급예정일: '2027-01-04' })]) }, ks = o => ps('2027-01-04', 70, { 상태: '예상', ...o });
  assert.equal(f([], K).amt, 70); assert.equal(N(f([ks()], K)), '1,0,0,0,0,0'); assert.equal(N(f([ks({ 정산금액: '' })], K)), '0,0,1,0,0,0'); assert.equal(N(f([ps('2026-12-28', 5, { 상태: '예정' })], K)), '0,1,0,0,0,0');
  const P = d => ({ config: cfg(), poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '100', 정산액: '90', ...d }]) }), z = o => settle({ 키: 'z', 채널: '포이즌', 대상시작: '2026-12-14', 대상종료: '2026-12-20', ...o }); assert.equal(N(f([z()], P({ 주문일: '2026-12-18' }))), '0,0,1,0,0,0'); assert.equal(N(f([z()], P({ 주문일: '2026-12-18', 거래성공일: '2026-12-19' }))), '1,0,0,0,0,0'); assert.equal(N(f([z()], P({ 주문일: '2026-12-18', 거래성공일: '2026-12-22' }))), '0,1,0,0,0,0'); assert.equal(N(f([z({ 정산금액: '' })], P({ 주문일: '2026-12-18' }))), '0,0,1,0,0,0');
});

/* ===== 연간 매출 ===== */
const inYr = (d, o) => led({ 날짜: d, 쇼핑몰ID: 'a1', ...o }), YR = (R, o = {}, y = 2026, t = T0) => { const T = base({ ledger: mk('ledger', R), ...o }); return C.yearly(T, L_(T), y, t); };
/* 하루도 빠짐없이 두 법인이 파는 한 해 */
const fullYear = (y, end, amt = '1,000') => Array.from({ length: C.diff(end, y + '-01-01') + 1 }, (_, i) => C.add(y + '-01-01', i)).flatMap(d => [inYr(d, { 매출액: amt }), inYr(d, { 법인: '겐더샵', 매출액: amt })]);
test('[연간] 월 합 = 누계 = 채널 합 = 날짜 기준 합 = 법인 합. 원 단위로 같다', () => {
  const Y = YR([inYr('2026-01-05', { 매출액: '1,001' }), inYr('2026-02-05', { 법인: '겐더샵', 매출액: '2,003' }), inYr('2026-03-01', { 채널그룹: '도소매', '플랫폼(자동)': '도소매', 매출액: '777' }), inYr('2026-12-01', { 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '50' }), inYr('2026-12-02', { 법인: '', 매출액: '9' })]), s = f => C.sum(f, x => x);
  assert.equal(Y.ytd.all.amt, 3840); assert.equal(s(Y.months.map(m => m.all.known)), 3840); assert.equal(Y.ytd.sel.amt + Y.ytd.gen.amt + Y.ytd.etc.amt, 3840); assert.equal(s(Y.ch.map(c => c.amt)), 3840); assert.equal(s(Y.basis.map(b => b.all.amt)), 3840); assert.equal(s(Y.ch.flatMap(c => c.m.map(v => v ? v.amt : 0))), 3840); assert.equal(Y.ytd.etc.n, 1);
});
test('[연간] 원장 마지막 날 뒤는 「수집 전」, 그 앞에 행이 없으면 「기록 없음」. 둘 다 0원이 아니다. 진짜 0원은 0원', () => {
  const Y = YR([inYr('2026-01-05'), inYr('2026-03-10', { 매출액: '0' })]); assert.deepEqual(Y.months.map(m => m.st).slice(0, 5), ['일부 빠짐', '기록 없음', '부분', '수집 전', '수집 전']); assert.equal(Y.months[1].all.amt, null); assert.equal(Y.months[5].all.amt, null); assert.equal(Y.months[2].all.amt, 0); assert.equal(Y.months[2].to, '2026-03-10'); assert.equal(Y.months[0].gen.amt, null); assert.equal(Y.last, '2026-03-10');
  const N = YR([inYr('2026-01-05')], {}, 2025); assert.equal(N.ytd.all.amt, null); assert.ok(N.months.every(m => m.st === '기록 없음')); const E = C.yearly(base({ ledger: { err: 'x' } }), [], 2026, T0); assert.equal(E.bad, true); assert.equal(E.ytd.all.amt, null); assert.ok(E.months.every(m => m.all.amt == null)); assert.equal(YR([inYr('2026-12-30')]).last, '');
});
test('[연간] 빈 금액이 하나라도 있으면 그 달과 누계를 확정하지 않는다', () => { const Y = YR([inYr('2026-01-05', { 매출액: '10' }), inYr('2026-01-06', { 매출액: '' }), inYr('2026-02-01', { 법인: '겐더샵', 매출액: '5' })]); assert.deepEqual([Y.months[0].sel.amt, Y.months[0].sel.known, Y.ytd.sel.amt, Y.ytd.gen.amt, Y.ytd.all.amt, Y.ytd.all.known], [null, 10, null, 5, null, 15]); });
test('[연간] 수정 세금계산서 음수는 순액에 반영하고 따로 센다. 같은 날 여러 장은 중복이 아니고, 승인번호가 같으면 중복 의심', () => {
  const v = (no, amt, o) => inYr('2026-02-13', { 채널그룹: '도소매', '플랫폼(자동)': '도소매', 쇼핑몰ID: '', 쇼핑몰: '가나', 매출액: amt, 비고: '국세청 매출세금계산서 20260213-10260213-' + no + ' / 공급가', ...o }), Y = YR([v('111', '500'), v('222', '500'), v('333', '-700')]);
  assert.equal(Y.months[1].sel.amt, 300); assert.deepEqual([Y.ytd.sel.neg, Y.ytd.sel.negN], [-700, 1]); assert.equal(Y.dup.length, 0); const D = YR([v('111', '500'), v('111', '500')]); assert.equal(D.dup.length, 1); assert.equal(D.dup[0].amt, 500); assert.equal(D.ytd.sel.amt, 1000);
});
test('[연간] 사방넷 등은 날짜·법인·채널·계정·금액·건수가 모두 같을 때만 중복 의심. 계정이나 법인이 다르면 아니다', () => { assert.equal(YR([inYr('2026-01-05'), inYr('2026-01-05')]).dup.length, 1); assert.equal(YR([inYr('2026-01-05'), inYr('2026-01-05', { 쇼핑몰ID: 'a2' }), inYr('2026-01-05', { 법인: '겐더샵' }), inYr('2026-01-05', { 매출액: '7' })]).dup.length, 0); });
test('[연간] 월마감·크림·포이즌 원본·보관 탭을 넣어도 합계는 원장 그대로', () => {
  const R = [inYr('2026-07-05', { 매출액: '100' }), inYr('2026-12-28', { 매출액: '1' })], a = YR(R), b = YR(R, { config: cfg(), closing: mk('closing', [{ 월: '2026-07', 셀렉트인: '900', 겐더샵: '1', 합계: '901', 쇼핑몰: '{"가몰":901}', 기록: '2026-08-01 10:00' }]), kream: mk('kream', [kr({ 계정: '셀렉트인', 판매가: '500000' })]), poizon: mk('poizon', [{ 계정: '겐더샵', 주문번호: 'p', 상태: '거래 성공', 판매가: '900', 주문일: '2026-07-01' }]), pzOld: mk('pzOld', [{ 날짜: '46210', 법인: '겐더샵', 매출액: '300' }]) });
  assert.equal(a.ytd.all.amt, 101); assert.equal(b.ytd.all.amt, 101); assert.deepEqual(b.months.map(m => m.all.amt), a.months.map(m => m.all.amt)); assert.equal(b.months[11].fix.sel, 500000); assert.equal(b.months[11].sel.amt, 1); assert.deepEqual(b.old, [{ ym: '2026-07', old: 300, book: null }]);
});
test('[연간] 서식이 풀린 날짜 숫자도 읽고, 엉뚱한 숫자는 날짜로 보지 않는다', () => { assert.equal(C.sdate('46023'), '2026-01-01'); assert.equal(C.sdate('46,295'), '2026-09-30'); assert.equal(C.sdate('2026-3-4'), '2026-03-04'); for (const x of ['', '608000', '12', '미정']) assert.equal(C.sdate(x), ''); });
const tail = ['셀렉트인', '겐더샵'].map(c => inYr('2026-12-28', { 법인: c, 매출액: '1' })), cl = (o, R, x = {}) => YR([...R, ...tail], { closing: mk('closing', [{ 월: '2026-07', 기록: '2026-08-05 10:00 자동', ...o }]), ...x }).closing[0], jul = o => inYr('2026-07-10', o), PZ = { 법인: '겐더샵', 채널그룹: '리셀', '플랫폼(자동)': '포이즌', 쇼핑몰ID: '' };
test('[연간] 월마감 차이: 근거 있는 원인과 확인 불가로 나누고, 둘의 합은 항상 전체 차이', () => {
  const R = [jul({ 매출액: '100' }), jul({ '플랫폼(자동)': '쿠팡 로켓그로스', 매출액: '40', 비고: '월합계 (사방넷 미수집분)' }), jul({ 채널그룹: '도소매', '플랫폼(자동)': '도소매', 매출액: '30', 비고: '20260731-10260806-1' }), jul({ 채널그룹: '도소매', '플랫폼(자동)': '도소매', 매출액: '20', 비고: '20260731-10260805-2' }), jul({ ...PZ, 매출액: '70' })], c = cl({ 셀렉트인: '93', 겐더샵: '80', 합계: '173', 쇼핑몰: '{"가몰":93,"포이즌":80}' }, R, { pzOld: mk('pzOld', [{ 날짜: '46210', 법인: '겐더샵', 매출액: '80' }]) });
  assert.deepEqual(c.gen, { close: 80, book: 70, diff: -10, fix: -10, unk: 0, miss: [] }); assert.deepEqual(c.sel, { close: 93, book: 190, diff: 97, fix: 70, unk: 27, miss: [] }); assert.deepEqual(c.why.map(w => [w.mall, w.amt]), [['포이즌', -10], ['쿠팡 로켓그로스', 40], ['도소매', 30]]); assert.deepEqual(c.malls, [{ mall: '가몰', amt: 7 }, { mall: '도소매', amt: 20 }]); assert.equal(C.sum(c.malls, m => m.amt), c.sel.unk + c.gen.unk);
});
test('[연간] 월마감: 보관 탭 값이 마감값과 다르면 포이즌 차이를 확인된 원인으로 보지 않는다. 마감값이 비면 확인 불가', () => { const R = [jul({ ...PZ, 매출액: '70' })], o = { 겐더샵: '80', 셀렉트인: '', 합계: '80', 쇼핑몰: '{"포이즌":80}' }, c = cl(o, R, { pzOld: mk('pzOld', [{ 날짜: '46210', 법인: '겐더샵', 매출액: '81' }]) }); assert.equal(c.gen.fix, 0); assert.equal(c.gen.unk, -10); assert.equal(c.sel.diff, null); assert.equal(cl({ ...o, 쇼핑몰: '깨짐' }, R).noMall, true); });
test('[연간] 날짜 기준 구분: 주문·결제일 / 세금계산서 작성일 / 정산일 / 신고 월합계 / 기준 미기재', () => { const f = o => YR([inYr('2026-05-01', o)]).basis[0].name; assert.equal(f({}), '주문·결제일'); assert.equal(f({ 채널그룹: '공동구매' }), '세금계산서 작성일'); assert.equal(f({ 채널그룹: '리셀', '플랫폼(자동)': '크림' }), '정산일(구매확정)'); assert.equal(f({ ...PZ, 비고: '기준(주문일)' }), '주문·결제일'); assert.equal(f({ ...PZ }), '기준 미기재'); assert.equal(f({ 비고: '2026-05 월합계' }), '신고 월합계'); });
test('[연간] 전년 비교: 전년 자료가 없거나 하루라도 빠지면 확인 불가, 다 있으면 같은 날짜까지만 비교', () => {
  const A = fullYear(2026, '2026-02-10'), B = fullYear(2025, '2025-12-31', '500'), y = R => YR(R, {}, 2026, '2026-02-11'); assert.equal(y(A).prev.all, null); assert.equal(y(A).hasPrev, false); const Y = y([...B, ...A]); assert.equal(Y.months[0].prev.sel, 31 * 500); assert.equal(Y.months[1].prev.sel, 10 * 500); assert.equal(Y.prev.all, 41 * 1000); assert.equal(Y.months[5].prev.all, null);
  assert.equal(y([...B.filter(r => r.날짜 !== '2025-01-15'), ...A]).prev.all, null); assert.equal(y([...B.filter(r => r.날짜 !== '2025-01-15'), ...A]).months[1].prev.sel, 5000);
});
test('[연간] 꾸준하던 채널이 끊기면 그 달에 빠진 채널로 표시. 원래 뜸한 채널은 표시하지 않는다', () => { const K = m => inYr('2026-0' + m + '-02', { 채널그룹: '리셀', '플랫폼(자동)': '크림' }), D = [1, 2, 3, 4, 5, 6].map(m => inYr('2026-0' + m + '-03')), Y = YR([...D, K(1), K(2), K(3), K(4)]), k = Y.ch.find(c => c.pf === '크림'); assert.equal(k.stop, 5); assert.deepEqual(Y.months.map(m => m.miss.join()).slice(0, 7), ['', '', '', '크림(4/2 뒤)', '크림', '크림', '']); assert.equal(k.m[4], null); assert.equal(YR([...D, K(1), K(4)]).ch.find(c => c.pf === '크림').stop, 0); });
test('[연간] 크림: 근거 없는 차이는 확인 불가 칸에만. 원본이 없는 달은 0원으로 쓰지 않는다. 포이즌은 보류라 어느 칸에도 넣지 않는다', () => {
  const R = [inYr('2026-11-05'), inYr('2026-12-28')], Y = YR(R, { config: cfg('2026-12-28', ''), kream: mk('kream', [kr({ 계정: '셀렉트인', 판매가: '500' })]), poizon: mk('poizon', [{ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '900', 주문일: '2026-12-01' }]) }); assert.deepEqual([Y.months[11].fix.sel, Y.months[11].unk.sel], [0, 500]); const n = Y.resell.find(g => g.ym === '2026-11' && g.pf === '크림' && g.corp === '셀렉트인'); assert.equal(n.src, null); assert.equal(n.gap, null); assert.equal(Y.resell.find(g => g.ym === '2026-12' && g.pf === '포이즌').gap, null);
});

/* ===== OPS2-QA-20261229-04 ===== */
const kd = o => kr({ 계정: '셀렉트인', 상태: '정산 대기', ...o }), GG = (K, o = {}, ym = '2026-12') => C.resellGap(base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', K), ...o }), L_(DAY), [ym]).find(g => g.pf === '크림' && g.corp === '셀렉트인');
test('[QA4-1] 정산일이 비었거나 없는 날짜면 그 달을 확정하지 않는다: 차이 null, 건수·금액·주문일 범위 표시', () => {
  for (const d of ['', '미정', '#REF!', '2026-02-31', '2026-13-01']) { const g = GG([kd({ 주문번호: 'a', 정산일: '2026-12-02' }), kd({ 주문번호: 'b', 정산일: d, 지급예정일: '', 주문일: '2026-12-10 1:00', 판매가: '70' })]); assert.equal(g.gap, null, d); assert.equal(g.st, '확인 불가', d); assert.deepEqual([g.undated.n, g.undated.amt, g.undated.from, g.undated.hit], [1, 70, '2026-12-10', '2026-12-10']); assert.match(g.why, /12\/10부터 확정할 수 없음/); assert.deepEqual([g.sure.to, g.sure.gap], ['2026-12-09', 50000]); }
});
test('[QA4-1] 장부와 금액이 같아도 날짜 없는 판매가 있으면 일치가 아니다. 주문일도 없으면 모든 달이 확인 불가', () => {
  const L = L_(base({ ledger: mk('ledger', [led({ 날짜: '2026-12-02', 채널그룹: '리셀', '플랫폼(자동)': '크림', 매출액: '100,000' }), led({ 날짜: '2026-12-28' })]) })), T = o => base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', [kd({ 정산일: '2026-12-02' }), kd({ 주문번호: 'b', 정산일: '', 지급예정일: '', ...o })]) }), f = (o, ym) => C.resellGap(T(o), L, [ym]).find(g => g.pf === '크림' && g.corp === '셀렉트인');
  assert.equal(f({ 주문일: '' }, '2026-12').gap, null); assert.equal(f({ 주문일: '' }, '2026-12').sure, undefined); assert.equal(f({ 주문일: '' }, '2026-11').gap, null); assert.equal(f({ 주문일: '2026-12-01' }, '2026-12').sure, undefined);
});
test('[QA4-1] 영향은 주문일~지급예정일 사이 달까지만. 앞 달과 다른 법인은 그대로 비교하고, 취소 행은 상관없다', () => {
  const u = o => [kd({ 주문번호: 'x', 정산일: '2026-11-03' }), kd({ 주문번호: 'b', 정산일: '', 주문일: '2026-12-10', 지급예정일: '', ...o })]; assert.notEqual(GG(u(), {}, '2026-11').gap, null); assert.equal(GG(u({ 계정: '겐더샵' })).undated, undefined); assert.equal(GG(u({ 상태: '취소' })).undated, undefined); assert.equal(GG(u({ 주문일: '2026-10-01', 지급예정일: '2026-11-20' })).undated, undefined); assert.equal(GG(u({ 주문일: '2026-10-01', 지급예정일: '2026-11-20' }), {}, '2026-11').gap, null); assert.equal(GG(u({ 계정: '', 정산일: '2026-12-05' })).gap, null);
});
test('[QA4-1] 연간: 확인된 구간만 보정으로, 나머지와 날짜 없는 판매는 확인 불가로. 원장 합계는 그대로', () => {
  const T = base({ ledger: DAY.ledger, config: cfg(), kream: mk('kream', [kd({ 주문번호: 'a', 정산일: '2026-12-02' }), kd({ 주문번호: 'c', 정산일: '2026-12-15', 판매가: '30' }), kd({ 주문번호: 'b', 정산일: '', 지급예정일: '', 주문일: '2026-12-10', 판매가: '70' })]) }), Y = C.yearly(T, L_(T), 2026, T0), m = Y.months[11]; assert.deepEqual([m.fix.sel, m.fix.to, m.unk.sel, m.unk.lost, m.unk.lostAmt], [50000, '2026-12-09', 30, 1, 70]); assert.equal(m.sel.amt, 100000); assert.ok(ids(run(T)).includes('resellna|2026-12|셀렉트인'));
});
const pz4 = o => ({ 계정: '셀렉트인', 주문번호: 'p', 상태: '거래 성공', 판매가: '900', 정산액: '800', 주문일: '2026-12-18', ...o }), zs = settle({ 키: 'z', 채널: '포이즌', 대상시작: '2026-12-14', 대상종료: '2026-12-20' }), E4 = (p, c) => { const T = base({ config: c, settle: mk('settle', [zs]), poizon: mk('poizon', [pz4(p)]) }); return C.estFuture(T, [], C.settlements(T, T0), T0); };
test('[QA4-2] 포이즌: 거래성공일과 수집 기간 기록이 둘 다 있어야 정산 포함·미포함을 말한다. 주문일로 짐작하지 않는다', () => {
  const none = cfg('2026-12-28', ''), ok = { 거래성공일: '2026-12-19' }; assert.equal(N(E4({}, cfg())), '0,0,1,0,0,0'); assert.equal(N(E4({ 주문일: '2026-12-25' }, cfg())), '0,0,1,0,0,0'); assert.equal(E4({ 주문일: '2026-12-25' }, cfg()).amt, 0); assert.equal(N(E4(ok, none)), '0,0,1,0,0,0'); assert.equal(N(E4({ 거래성공일: '2026-12-25' }, none)), '0,0,1,0,0,0'); assert.equal(N(E4(ok, cfg('2026-12-28', '2026-12-20~2026-12-31'))), '0,0,1,0,0,0'); assert.equal(N(E4(ok, cfg())), '1,0,0,0,0,0'); assert.equal(N(E4({ 거래성공일: '2026-12-22' }, cfg())), '0,1,0,0,0,0'); assert.equal(N(E4({ 거래성공일: '2026-02-30' }, cfg())), '0,0,1,0,0,0');
});
test('[QA4-2] 포이즌 대사: 성공일이 하나라도 비거나 수집 기간 기록이 없으면 확정하지 않는다. 주문일 금액은 운영 지표로만', () => {
  const f = (P, c) => { const T = base({ ledger: DAY.ledger, config: c, poizon: mk('poizon', P) }); return C.resellGap(T, L_(T), ['2026-12']).find(g => g.pf === '포이즌'); }, a = pz4({ 거래성공일: '2026-12-03', 주문일: '2026-11-28' }); assert.equal(f([a], cfg()).gap, 900); assert.equal(f([a], cfg()).ops, 0); assert.equal(f([a], cfg('2026-12-28', '')).gap, null); const g = f([a, pz4({ 주문번호: 'q' })], cfg()); assert.equal(g.st, '비교 보류'); assert.equal(g.gap, null); assert.equal(g.ops, 900); assert.equal(f([a, pz4({ 주문번호: 'q', 주문일: '' })], cfg()).ops, null);
});
const Y4 = (R, t = '2026-04-01') => YR(R, {}, 2026, t), cur4 = fullYear(2026, '2026-03-31'), old4 = fullYear(2025, '2025-12-31', '500');
test('[QA4-3] 전년도 중간 달이 통째로 없거나 일부 날만 있으면 그 달과 누계 비교는 확인 불가', () => {
  assert.equal(Y4([...old4, ...cur4]).prev.all, 90 * 1000); for (const cut of [r => r.날짜.startsWith('2025-02'), r => r.날짜 >= '2025-02-11' && r.날짜 <= '2025-02-28', r => r.날짜 === '2025-02-14']) { const Y = Y4([...old4.filter(r => !cut(r)), ...cur4]); assert.equal(Y.months[1].prev.all, null); assert.equal(Y.prev.all, null); assert.equal(Y.prev.sel, null); assert.notEqual(Y.months[0].prev.all, null); assert.match(Y.prevWhy.all, /^2월: 전년/); }
});
test('[QA4-3] 전년도에 한 법인만 비거나, 꾸준하던 채널이 끊긴 달이 있거나, 올해 달이 비어도 확인 불가', () => {
  const one = Y4([...old4.filter(r => !(r.법인 === '겐더샵' && r.날짜.startsWith('2025-02'))), ...cur4]); assert.equal(one.prev.all, null); assert.equal(one.prev.gen, null); assert.equal(one.prev.sel, 90 * 500);
  const ex = m => inYr('2025-0' + m + '-10', { 채널그룹: '리셀', '플랫폼(자동)': '크림', 쇼핑몰ID: '' }), ch = Y4([...old4, ...[1, 3, 4, 5].map(ex), ...cur4]); assert.equal(ch.months[1].prev.sel, null); assert.match(ch.months[1].prevWhy.sel, /크림 기록이 끊긴 달/); assert.equal(ch.prev.sel, null);
  assert.equal(Y4([...old4, ...cur4.filter(r => !r.날짜.startsWith('2026-02'))]).prev.all, null); assert.equal(Y4([...old4, ...cur4, inYr('')]).prev.all, null);
});
test('[QA4-4] 법인마다 자기 마지막 날로 표시한다. 늦은 법인의 날짜를 빌리지 않고, 법인이 다르면 전년 합계 비교도 하지 않는다', () => {
  const R = cur4.filter(r => r.법인 !== '겐더샵' || r.날짜 <= '2026-03-20'), Y = Y4([...old4, ...R]); assert.deepEqual([Y.cover.sel.last, Y.cover.gen.last, Y.cover.gen.lag, Y.even], ['2026-03-31', '2026-03-20', 11, false]); assert.deepEqual([Y.months[2].sel.st, Y.months[2].gen.st, Y.months[2].gen.to], ['전체', '부분', '2026-03-20']); assert.equal(Y.months[2].prev.gen, 20 * 500); assert.equal(Y.months[2].prev.all, null); assert.match(Y.months[2].prevWhy.all, /마지막 날짜가 다름/);
  const Z = Y4(cur4.filter(r => r.법인 !== '겐더샵' || r.날짜 < '2026-02-01')); assert.equal(Z.months[1].gen.st, '기록 없음'); assert.equal(Z.months[1].gen.amt, null); assert.equal(Z.cover.gen.last, '2026-01-31');
});
test('[QA4-4] 행이 없는 날 수, 채널·계정별 첫날·마지막 날·빈 달·끊긴 기간을 따로 센다', () => {
  const a2 = d => inYr(d, { 쇼핑몰ID: 'a2' }), Y = Y4([...cur4.filter(r => !(r.법인 === '겐더샵' && r.날짜 === '2026-02-05')), a2('2026-01-10'), a2('2026-03-02')]), c = Y.ch.find(x => x.id === 'a2'); assert.equal(Y.cover.gen.blank, 1); assert.equal(Y.cover.sel.blank, 0); assert.deepEqual([Y.months[1].gen.st, Y.months[1].gen.blank], ['빈 날 있음', 1]); assert.deepEqual([c.first, c.last, c.holes, c.lag], ['2026-01-10', '2026-03-02', [2], 29]); assert.equal(c.m[1], null);
});
test('[QA4-5] 날짜 없는 원장 행은 건수·금액·행 번호로 드러나고, 그 법인과 전체 누계는 불완전', () => {
  const Y = Y4([...cur4, inYr('', { 매출액: '777' }), inYr('2026-02-30', { 매출액: '' })]); assert.deepEqual([Y.lost.n, Y.lost.amt, Y.lost.noAmt, Y.lost.rows.length], [2, 777, 1, 2]); assert.deepEqual([Y.ytd.sel.amt, Y.ytd.sel.whole, Y.ytd.sel.known, Y.ytd.sel.lost], [null, false, 90000, 2]); assert.equal(Y.ytd.gen.amt, 90000); assert.equal(Y.ytd.all.amt, null); assert.equal(Y4([...cur4, inYr('', { 법인: '' })]).ytd.gen.amt, null); assert.equal(Y4(cur4).ytd.all.whole, true);
  const T = base({ ledger: mk('ledger', [led(), led({ 날짜: '' })]) }), a = run(T); assert.equal(a.list.find(x => x.id === 'nodate|ledger').lv, '긴급'); assert.equal(run(base({ ledger: mk('ledger', [led()]) }), a.store).solved.length, 0);
});
test('[QA4-5] 오늘보다 뒤 날짜 행도 조용히 빼지 않는다. 법인이 「제외」이거나 내용이 없는 행은 세지 않는다', () => { const Y = Y4([...cur4, inYr('2026-06-01', { 매출액: '9' })]); assert.deepEqual([Y.ahead.n, Y.ahead.amt, Y.ytd.sel.amt], [1, 9, null]); assert.equal(Y4([...cur4, inYr('', { 법인: '제외' })]).lost.n, 0); });
test('[QA4-6] 연간 손익: 원가 확인분만 이익으로, 나머지는 원가 없음·일부만·정산액 없음으로 나눠 합이 매출과 같다', () => {
  const Y = YR([led({ 날짜: '2026-01-05' }), led({ 날짜: '2026-01-05', 매입원가: '' }), led({ 날짜: '2026-02-05', 비고: '원가 1/3건' }), led({ 날짜: '2026-02-05', 정산예정액: '' }), led({ 날짜: '2026-02-06', 법인: '겐더샵', 매입원가: '' })]), p = Y.pl.sel.ytd; assert.equal(p.known + p.noCost + p.part + p.noSettle, p.sales); assert.deepEqual([p.known, p.noCost, p.part, p.noSettle, p.profit, p.cover], [100000, 100000, 100000, 100000, 30000, .25]); assert.equal(Y.pl.gen.ytd.profit, null); assert.equal(Y.pl.sel.m[1].profit, null); assert.equal(Y.pl.sel.m[5].sales, null);
});
test('[QA4-7] 정산 예정·확정·실입금은 지급월·법인별로 따로. 자료 없는 달은 넣지 않고, 겐더샵 실입금은 추정하지 않는다', () => {
  const T = base({ ledger: DAY.ledger, settle: mk('settle', [settle({ 비고: '하나은행 12/18 입금 확인' }), settle({ 키: 'b', 채널: '퀸잇', 정산금액: '50', 지급일: '2026-12-20' }), settle({ 키: 'c', 지급일: '2026-12-31', 상태: '예정', 정산금액: '7' }), settle({ 키: 'd', 지급일: '', 상태: '지급일 미정', 정산금액: '3' }), settle({ 키: 'g', 법인: '겐더샵' })]), bank: mk('bank', [bank({ ID: 'q' })]) }), Y = C.yearly(T, L_(T), 2026, T0, C.settlements(T, T0)); assert.equal(Y.cash.length, 1); assert.deepEqual([Y.cash[0].sel.plan, Y.cash[0].sel.fixed, Y.cash[0].sel.cash, Y.cash[0].sel.wait], [7, 1000050, 1000000, 1]); assert.equal(Y.cash[0].gen.cash, null); assert.deepEqual(Y.cashNoDate, [{ corp: '셀렉트인', ch: '크림', amt: 3 }]);
});
test('[QA4-8] 크림 기준별: 정산일·지급예정일과 대기·완료를 나누고, 기준 차이는 걸친 주문으로 정확히 설명된다', () => {
  const k = (n, st, sd, pd, v, o) => kr({ 계정: '셀렉트인', 주문번호: n, 상태: st, 정산일: sd, 지급예정일: pd, 판매가: String(v), ...o }), T = base({ kream: mk('kream', [k('1', '판매자 지급완료', '2026-11-28', '2026-12-04', 10), k('2', '판매자 지급완료', '2026-12-02', '2026-12-11', 20), k('3', '정산 대기', '2026-12-23', '2027-01-04', 40), k('4', '정산 대기', '', '', 80, { 주문일: '2026-12-20' }), k('5', '취소', '2026-12-02', '2026-12-11', 999)]) }), b = C.kreamBasis(T, '2026-12', '셀렉트인');
  assert.deepEqual([b.sd.done.amt, b.sd.wait.amt, b.sd.all.amt], [20, 40, 60]); assert.deepEqual([b.pd.done.amt, b.pd.wait.amt, b.pd.all.amt], [30, 0, 30]); assert.equal(b.sd.all.amt - b.pd.all.amt, b.onlySd.all.amt - b.onlyPd.all.amt); assert.deepEqual([b.undated.n, b.undated.amt, b.undated.from], [1, 80, '2026-12-20']);
});
test('[QA4-9] 실제 읽기 기록: 원본마다 행 수나 실패를 남기고, 알림으로 취급하지 않는다', () => { const m = run(base({ ledger: mk('ledger', [led()]), bank: { err: 'x' } })); assert.equal(m.store['#v|ledger'].title, '1행'); assert.equal(m.store['#v|bank'].title, '실패'); assert.equal(run(base(), m.store).held.filter(x => x.id[0] === '#').length, 0); });
/* ChatGPT 독립 검증 QA-08~11에서 지적된 경우 */
const lk = (r, d = '2026-12-20', b = 1000, a = 1000) => ({ ref: r, title: [d, b, a].join('|'), menu: '가상통장', owner: '크림' }), se = (k, o = {}) => settle({ 키: k, 지급일: '2026-12-20', 정산금액: '1000', 상태: '지급완료', 비고: '', ...o }), bb = (id, o = {}) => bank({ ID: id, 일자: '2026-12-20', 입금: '1000', ...o }), cs = (S, B, l = {}) => C.settlements(mt(S, B), T0, l).rows.map(x => x.cash).join();
test('[QA-08/10] 한 입금이 정산 둘에, 또는 한 정산에 입금 둘이 연결되면 먼저 읽힌 쪽을 고르지 않는다', () => {
  assert.equal(cs([se('A'), se('B', { 지급일: '2026-12-21' })], [bb('b1')], { '#m|A': lk('b1'), '#m|B': lk('b1') }), '확인 필요,확인 필요'); assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A' }), bb('b2')], { '#m|A': lk('b2') }), '확인 필요'); assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A' }), bb('b2', { 매칭: 'A' })]), '확인 필요'); assert.equal(cs([se('A'), se('B')], [bb('b1', { 매칭: 'A' })], { '#m|B': lk('b1') }), '확인 필요,확인 필요');
  assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A', 입금: '5' }), bb('b2')], { '#m|A': lk('b2') }), '확인 필요'); assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A' })], { '#m|A': lk('b1') }), '입금 확인'); assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A' })]), '입금 확인'); });
test('[QA-10] 기준일 뒤 날짜의 입금은 어떤 근거로도 확정하지 않는다. 기준일 당일은 인정', () => { const F = { 지급일: '2026-12-30' }, D = { 일자: '2026-12-30' }; assert.equal(cs([se('A', F)], [bb('b1', { ...D, 매칭: 'A' })]), '확인 필요'); assert.equal(cs([se('A', F)], [bb('b1', D)], { '#m|A': lk('b1', '2026-12-30') }), '확인 필요'); assert.equal(cs([se('A', { ...F, 비고: '12/30 입금 확인' })], [bb('b1', D)]), '지급 전'); const r = C.settlements(mt([se('A', F)], []), T0, {}).rows[0]; assert.deepEqual([r.paid, r.future, /아직 안 왔는데/.test(r.maybe)], [false, true, true]); assert.equal(cs([se('A', { 지급일: T0 })], [bb('b1', { 일자: T0, 매칭: 'A' })]), '입금 확인'); });
test('[QA-09] 원장이 그 달을 다 담지 못하면 금액이 같아도 일치로 확정하지 않는다. 0원으로 적힌 행은 실제 0원', () => {
  const J = { 셀렉트인: '100', 겐더샵: '0', 합계: '100', 쇼핑몰: '{"가몰":100}' }, G = jul({ 법인: '겐더샵', 매출액: '0' }), A = jul({ 매출액: '100' }), d = (R, k = 'sel') => { const c = cl(J, R)[k]; return [c.diff, c.unk, c.miss.length]; };
  assert.deepEqual(d([A, G]), [0, 0, 0]); assert.deepEqual(d([A, G], 'gen'), [0, 0, 0]); assert.deepEqual(d([A], 'gen'), [null, null, 1]); assert.deepEqual(d([A, G, inYr('', { 매출액: '50' })]), [null, null, 1]); assert.deepEqual(d([A, G, jul({ 법인: '', 매출액: '50' })]), [null, null, 1]); assert.deepEqual(d([A, G, jul({ 매출액: '' })]), [null, null, 1]); assert.deepEqual(d([A, G, jul({ 매출액: '' })], 'gen'), [0, 0, 0]);
  const c = YR([A, G], { closing: mk('closing', [{ 월: '2026-07', 기록: '2026-08-05 10:00', ...J }]) }).closing[0]; assert.equal(c.sel.diff, null); assert.match(c.sel.miss[0], /7\/10까지만/); });
test('[QA-11] 판매계정은 몰+ID로 가르고, 법인이 엇갈리면 정하지 않는다. 금액이 비면 0원이 아니라 미등록', () => {
  const R = (o = {}) => led({ 날짜: '2026-12-28', '플랫폼(자동)': '가몰', 쇼핑몰: '가몰', 쇼핑몰ID: 'a1', 법인: '셀렉트인', 매출액: '100', ...o }), f = (...X) => { const T = base({ ledger: mk('ledger', X), sbn: mk('sbn', [{ 쇼핑몰: '가몰', 로그인ID: 'a1', 마지막주문수집: '2026-12-28 09:00', 동기화: '2026-12-28 10:00', 주문수집결과: '1' }]) }), a = C.accounts(T, L_(T), { rows: [] }, '2026-12-28', T0)[0]; return [a.corp, a.amt, a.st]; }, N = { '플랫폼(자동)': '나몰', 쇼핑몰: '나몰' };
  assert.deepEqual(f(R(), R({ ...N, 법인: '겐더샵' })), ['셀렉트인', 100, '매출 있음']); assert.deepEqual(f(R(), R({ 날짜: '2026-12-27', 법인: '겐더샵' })), ['확인필요', 100, '매출 있음']); assert.equal(f(R({ ...N }), R({ ...N, 법인: '겐더샵' }))[0], '확인필요'); assert.equal(f(R({ ...N, 법인: '겐더샵' }))[0], '확인필요'); assert.deepEqual(f(R({ 매출액: '' })), ['셀렉트인', null, '금액 미등록']); assert.deepEqual(f(R(), R({ 매출액: '' })), ['셀렉트인', null, '금액 미등록']); assert.deepEqual(f(R({ 매출액: '0' })), ['셀렉트인', 0, '실제 0원']); });
test('[QA-20261230] 입금 연결: 매칭 칸이 없는 번호·다른 번호를 가리키거나, 비고 날짜와 다르거나, 남의 연결에 쓰인 입금이면 확정하지 않는다', () => {
  assert.equal(cs([se('A')], [bb('b1', { 매칭: 'Z' })], { '#m|A': lk('b1') }), '확인 필요'); assert.equal(cs([se('A'), se('B')], [bb('b1', { 매칭: 'A' }), bb('b1', { 매칭: 'B' })]), '확인 필요,확인 필요'); assert.ok(!cs([se('A', { 정산금액: '5000' }), se('C', { 비고: '12/20 입금 확인' })], [bb('b1')], { '#m|A': lk('b1') }).includes('입금 확인'));
  assert.equal(cs([se('A', { 비고: '12/18 입금 확인' })], [bb('b1', { 매칭: 'A' })]), '확인 필요'); assert.equal(cs([se('A', { 비고: '12/20 입금 확인' })], [bb('b1', { 매칭: 'A' })]), '입금 확인'); assert.equal(cs([se('A', { 비고: '12/20 입금 확인' })], [bb('b1')]), '입금 확인'); assert.equal(cs([se('A')], [bb('b1', { 매칭: 'A' }), bb('b1', { 매칭: 'A' })]), '입금 확인'); });
test('[QA-20261230-03] 통장이 다르면 거래번호가 같아도 다른 거래. 같은 통장의 같은 번호는 한 건', () => {
  const R = (...X) => C.settlements(mt([se('S1')], X), T0, {}).bank.rows.filter(b => b.id.includes('TEST')), a = o => bb('TEST1', { 입금: '100', 통장: 'A', ...o }), s = X => C.sum(X, b => b.in); const two = R(a(), a({ 통장: 'B' })); assert.deepEqual([two.length, s(two)], [2, 200]); assert.notEqual(two[0].id, two[1].id); assert.deepEqual([R(a(), a()).length, s(R(a(), a()))], [1, 100]); assert.equal(R(a(), a({ 통장: 'B' }), a({ 통장: 'B' })).length, 2);
  const S = [se('S1', { 정산금액: '100' })], B = [a(), a({ 통장: 'B' })], old = C.settlements(mt(S, B), T0, { '#m|S1': lk('TEST1', '2026-12-20', 100, 100) }).rows[0]; assert.equal(old.done, false); assert.match(old.maybe, /다시 골라야/); const n = C.settlements(mt(S, B), T0, C.link({}, old, two[1].id, T0)).rows[0]; assert.equal(n.cash, '입금 확인'); });
test('[QA-20261230-03] 직접 고른 입금과 매칭 칸의 미래 입금이 다르면 어느 쪽도 확정하지 않는다', () => { const S = [se('S1', { 정산금액: '100' })], P = bb('PAST', { 입금: '100' }), F = bb('FUTURE', { 입금: '100', 일자: '2026-12-31' }), g = (B, l) => { const r = C.settlements(mt(S, B), T0, l).rows[0]; return [r.cash, r.done, r.bank || 0, /하나만 남겨/.test(r.maybe)]; }; assert.deepEqual(g([P, { ...F, 매칭: 'S1' }], { '#m|S1': lk('PAST', '2026-12-20', 100, 100) }), ['확인 필요', false, 0, true]); assert.deepEqual(g([{ ...P, 매칭: 'S1' }, F], { '#m|S1': lk('FUTURE', '2026-12-31', 100, 100) }), ['확인 필요', false, 0, true]); assert.deepEqual(g([P, F], { '#m|S1': lk('PAST', '2026-12-20', 100, 100) }), ['입금 확인', true, 100, false]); });
test('[QA-20261230-04] 통장 이름을 줄이지 않고 비교한다: Aa와 BB는 다른 통장, 같은 통장의 중복만 한 건', () => { const R = (...X) => C.settlements(mt([se('S1')], X), T0, {}).bank.rows.filter(b => b.id.includes('TEST2')), a = o => bb('TEST2', { 입금: '100', ...o }); for (const [x, y] of [['Aa', 'BB'], ['AaAa', 'BBBB'], ['가나', '가 나'], ['A"', 'A'], ['__proto__', 'constructor']]) { const r = R(a({ 통장: x }), a({ 통장: y })); assert.deepEqual([r.length, C.sum(r, b => b.in), new Set(r.map(b => b.id)).size, r.some(b => b.clash)], [2, 200, 2, false], x + y); } assert.equal(R(a({ 통장: 'Aa' }), a({ 통장: 'Aa' })).length, 1); assert.equal(R(a({ 통장: 'Aa' }), a({ 통장: 'BB' }), a({ 통장: 'Aa' })).length, 2); });
test('[QA-20261230-04] 통장이 빈 줄이 섞이면 지우지도 확정하지도 않는다', () => { const a = o => bb('TEST2', { 입금: '100', ...o }), S = [se('S1', { 정산금액: '100' })], run1 = (B, l = {}) => { const r = C.settlements(mt(S, B), T0, l), b = r.bank.rows.filter(b => b.id.includes('TEST2')); return [b.length, b.every(x => x.clash === 1), r.rows[0].done]; }; for (const B of [[a({ 통장: 'A' }), a({ 통장: '' })], [a({ 통장: '' }), a({ 통장: 'A' })], [a({ 통장: '' }), a({ 통장: '' })]]) assert.deepEqual(run1(B), [2, true, false]); assert.deepEqual(run1([a({ 통장: 'A', 매칭: 'S1' }), a({ 통장: '' })]), [2, true, false]); const B = [a({ 통장: 'A' }), a({ 통장: '' })], r = C.settlements(mt(S, B), T0, {}), id = r.bank.rows.find(b => b.acc === 'A' && b.id.includes('TEST2')).id, n = C.settlements(mt(S, B), T0, { '#m|S1': lk(id, '2026-12-20', 100, 100) }).rows[0]; assert.deepEqual([n.done, n.cash, /같은 입금인지 모름/.test(n.maybe)], [false, '확인 필요', true]); assert.deepEqual(run1([a({ 통장: '', 매칭: 'S1' })]), [1, false, true]); });
/* ChatGPT 독립 검증 2027-01-02 (브리지에 적힌 가상 입력 그대로) */
const bk1 = (...X) => { const r = C.settlements(mt([se('S1')], X), T0, {}).bank.rows.filter(b => /TEST2/.test(b.id)); return [r.length, C.sum(r, b => b.in), r.filter(b => b.clash).length, new Set(r.map(b => b.id)).size]; }, t2 = o => bb('TEST2', { 입금: '100', 통장: 'A', ...o });
test('[QA-20270102-01] 같은 번호·같은 통장이라도 법인이 다르면 다른 거래. 만든 이름과 원래 번호가 겹치지 않는다', () => {
  assert.deepEqual(bk1(t2({ 법인: '셀렉트인' }), t2({ 법인: '겐더샵' })), [2, 200, 0, 2]); assert.deepEqual(bk1(t2(), t2({ 통장: 'B' }), t2({ ID: '["TEST2","A"]', 통장: 'C' })), [3, 300, 0, 3]); assert.deepEqual(bk1(t2(), t2({ 통장: 'B' }), t2({ ID: JSON.stringify(['TEST2', '셀렉트인', 'A']), 통장: 'C' })), [3, 300, 0, 3]); assert.deepEqual(bk1(t2(), t2()), [1, 100, 0, 1]); });
test('[QA-20270102-02] 법인이 빈 줄이 섞이면 지우지 않고 모두 충돌 표시', () => { assert.deepEqual(bk1(t2(), t2({ 법인: '' })), [2, 200, 2, 2]); assert.deepEqual(bk1(t2({ 법인: '' }), t2()), [2, 200, 2, 2]); });
test('[QA-20270102-02] 이상한 번호·읽지 못한 금액: 줄이 사라지거나 0원으로 확정되지 않는다', () => { const R = (...X) => C.settlements(mt([se('S1')], X), T0, {}).bank; for (const id of ['__proto__', 'constructor', 'toString']) assert.equal(R(bb(id), bb('b2')).rows.filter(b => b.id === id).length, 1, id); const r = R(bb('b3', { 입금: '백만원' })).rows.find(b => b.id === 'b3'); assert.equal(r.clash, 1); assert.equal(R(bb('b4', { 일자: '2026-02-31' })).lost, 1); });
test('[LINK-QA-20270102-01] 직접 고른 뒤 통장이나 정산 채널이 바뀌면 연결을 풀고 다시 고르게 한다', () => {
  const S = o => [se('S', { 채널: '크림', 지급일: '2026-12-18', 정산금액: '100', ...o })], B = o => [bb('TEST-B', { 통장: '가상A', 일자: '2026-12-18', 입금: '100', 적요: 'KREAM 정산', ...o })], go = (s, b, l) => C.settlements(mt(S(s), B(b)), '2027-01-02', l).rows[0], st = C.link({}, go({}, {}, {}), 'TEST-B', '2027-01-02'), v = (s, b) => { const r = go(s, b, st); return [r.done, r.bank || 0]; };
  assert.deepEqual(v({}, {}), [true, 100]); for (const [s, b] of [[{}, { 통장: '가상B' }], [{ 채널: '옥션' }, {}], [{}, { 통장: '' }], [{ 정산금액: '101' }, {}], [{}, { 일자: '2026-12-17' }]]) { assert.deepEqual(v(s, b), [false, 0]); assert.match(go(s, b, st).maybe, /다시 골라야/); } const old = JSON.parse(JSON.stringify(st)); delete old['#m|S'].menu; delete old['#m|S'].owner; assert.equal(go({}, {}, old).done, false); });
test('[CHECKS-QA-20270102-01] 매출 빈칸·원가 미등록이 있으면 월마감·이익·장부식을 일치로 말하지 않는다. 확인분과 실제 0원은 구분', () => {
  const D = { raw: [['월초', '2026-12-01'], ['기준일(확정)', '2026-12-31'], ['월누적 매출', '100'], ['월누적 이익', '50']], n: 4 }, b0 = { 날짜: '2026-12-31', 매출액: '100', 매입원가: '40', 기타비용: '', 정산예정액: '90', 이익: '50' }, f = (L, d = D, c = { 셀렉트인: '100', 겐더샵: '', 합계: '100' }) => C.checks(base({ dash: d, ledger: mk('ledger', L.map(o => led({ ...b0, ...o }))), closing: mk('closing', [{ 월: '2026-12', 기록: '2027-01-02', ...c }]) }), '2027-01-02').map(x => x.st);
  assert.deepEqual(f([{}]), ['일치', '일치', '일치', '일치']); assert.deepEqual(f([{}, { 매출액: '' }]), ['확인 불가', '확인 불가', '확인 불가', '확인 불가']); const D2 = { ...D, raw: D.raw.map(r => r[0] === '월누적 매출' ? [r[0], '150'] : r) }; assert.deepEqual(f([{}, { 매출액: '50', 매입원가: '', 정산예정액: '50', 이익: '50' }], D2, { 합계: '150' }), ['일치', '확인 불가', '일치', '확인 불가']);
  assert.deepEqual(f([{}, { 날짜: '', 매출액: '5' }]).slice(0, 3), ['확인 불가', '확인 불가', '확인 불가']); assert.equal(f([{}, { 이익: '999' }]).at(-1), '차이'); assert.equal(f([{ 날짜: '2026-12-20' }]).at(2), '확인 불가'); const Z = { ...D, raw: [D.raw[0], D.raw[1], ['월누적 매출', '0'], ['월누적 이익', '-40']] }; assert.deepEqual(f([{ 매출액: '0', 정산예정액: '0', 이익: '-40' }], Z, { 합계: '0' }), ['일치', '일치', '일치', '일치']); });
test('[STOCK-QA-20270102-01] 재고 빈칸·수식 오류는 0개가 아니라 미확인. 판단 열의 머리글이 겹치면 첫 칸을 고르지 않는다', () => {
  const s = contract.sources.products, H = ['SKU', '상품명', '재고', '원가', '법인', '재고관리', '연결원본', '사방넷상태'], go = (v, h = H, x = []) => G.project(s, [h, ['TEST1', '가상', v, '1', '셀렉트인', 'Y', '', '정상', ...x]], { skip: [] });
  for (const [v, n, e, b, unk, pos] of [['5', 1, 0, 0, 0, 1], ['0', 0, 0, 0, 0, 0], ['', 1, 0, 1, 1, 0], ['#REF!', 1, 1, 1, 1, 0], ['Loading...', 1, 1, 1, 1, 0], ['품절', 1, 0, 1, 1, 0], ['0.0', 0, 0, 0, 0, 0]]) { const t = go(v), g = C.goods({ products: t }); assert.deepEqual([t.rows.length, t.cellErr, t.blank, g.unk.length, g.pos.length], [n, e, b, unk, pos], v); }
  const t = go('5', [...H, '법인'], ['겐더샵']); assert.deepEqual(t.twins, ['법인']); assert.equal(C.goods({ products: t }).pos[0].corp, ''); assert.deepEqual(go('5').twins, []); assert.throws(() => go('5', [...H, '재고'], ['7']), /머리글 중복/); });
test('[CALENDAR-QA-20270102-01] 없는 날짜·거꾸로 된 공구와 행사, 취소된 행사는 달력에서 빼고 따로 알린다', () => {
  const g = (ym, r) => C.gongu(base({ events: mk('events', [ev({ '년/월': ym, '시작일-종료일': r })]) }), '2027-02-28')[0], on = x => !!(x.a && !x.off); for (const [ym, r] of [['202701', '0102-0105'], ['202612', '1229-0103']]) { assert.ok(on(g(ym, r)), r); assert.equal(g(ym, r).dateErr, ''); } for (const [ym, r] of [['202702', '0227-0230'], ['202701', '0110-0105'], ['202702', '0230-0302'], ['202705', '0510-0305'], ['202701', '미정']]) { const x = g(ym, r); assert.deepEqual([on(x), x.on, !!x.dateErr], [false, false, true], r); } assert.equal(g('202701', '').dateErr, '');
  const c = o => { const r = C.calendar(base({ b2cS: mk('b2cS', [{ 채널: 'TEST', 행사명: '가상 행사', 상태: '진행중', 시작: '2027-01-03', 종료: '2027-01-05', ...o }]) }), '2027-01-02', {}); return [r.length, r.err.length, r.off]; }; assert.deepEqual(c({ 행사취합마감일자: '2027-01-02' }), [2, 0, 0]); assert.deepEqual(c({ 행사취합마감일자: '2027-01-02', 상태: '취소' }), [0, 0, 1]); assert.deepEqual(c({ 시작: '2027-02-27', 종료: '2027-02-30' }), [0, 1, 0]); assert.deepEqual(c({ 시작: '2027-01-05', 종료: '2027-01-03' }), [0, 1, 0]); assert.deepEqual(c({ 시작: '2027-02-30', 종료: '2027-03-02' }), [0, 1, 0]); assert.deepEqual(c({ 종료: '' }), [1, 0, 0]); assert.deepEqual(c({ 시작: '', 종료: '' }), [0, 0, 0]); });
