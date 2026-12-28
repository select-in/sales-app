// node --test ops2/test/core.test.mjs — 가짜 자료만 쓴다(실데이터 없음)
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { gate, contract } from '../tools/project-snapshot.mjs';
const C = createRequire(import.meta.url)('../web/core.js'), G = gate(), T0 = '2026-12-29';
const mk = (id, rows) => { const s = contract.sources[id]; return s.raw ? { raw: rows, n: rows.length } : G.project(s, [s.cols.map(c => c.replace(/#\d+$/, '')), ...rows.map(o => s.cols.map(c => o[c] ?? ''))]); };
const led = o => ({ 날짜: '2026-12-10', 채널: '사방넷', 쇼핑몰: '가몰', 법인: '셀렉트인', 채널그룹: '사방넷', 주문건수: '1', 매출액: '100,000', 매입원가: '60,000', 수수료: '10,000', 정산예정액: '90,000', 이익: '30,000', '플랫폼(자동)': '가몰', ...o });
const base = (o = {}) => { const T = {}; for (const k of Object.keys(contract.sources)) T[k] = contract.sources[k].raw ? { raw: [], n: 0 } : { cols: [...contract.sources[k].cols, '_row'], rows: [], n: 0, missing: [] }; return Object.assign(T, o); };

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
test("법인 '제외'와 이중 수집 계정은 뺀다", () => assert.equal(C.ledger(base({ ledger: mk('ledger', [led({ 법인: '제외' }), led({ 쇼핑몰ID: 'ncp_1p0lvc_01' }), led()]) })).length, 1));
test('실시간 행: 장부에 같은 날·같은 채널그룹이 있으면 더하지 않는다. 자정 뒤에는 행의 날짜를 쓴다', () => {
  const today = { raw: [['x'], ['오늘', '2026-12-29'], ['주문', '사방넷', '셀렉트인', '가몰', '', '1', '5,000', '23:50', '2026-12-28'], ['주문', '셀렉트인하우스', '셀렉트인', '하우스', '', '1', '7,000', '18:00', '2026-12-28']] };
  const T = base({ today, ledger: mk('ledger', [led({ 날짜: '2026-12-28' })]) }), v = C.live(T, C.ledger(T), T0);
  assert.equal(v.rows.length, 1); assert.equal(v.rows[0].amt, 7000); assert.equal(v.date, '2026-12-28');
});
const settle = (o) => ({ 키: 'k', 법인: '셀렉트인', 채널: '크림', 지급일: '2026-12-18', 정산금액: '1,000,000', 상태: '지급완료', ...o }), bank = o => ({ 법인: '셀렉트인', 일자: '2026-12-18', 입금: '1000000', 적요: 'KREAM 정산', ...o });
test('정산↔통장: 한 입금을 두 정산에 쓰지 않고, 겐더샵은 추정하지 않는다', () => {
  const r = C.settlements(base({ settle: mk('settle', [settle({ 키: 'a' }), settle({ 키: 'b' }), settle({ 키: 'c', 법인: '겐더샵' })]), bank: mk('bank', [bank(), bank({ 일자: '2026-12-24', 입금: '1', 적요: '기타' })]) }), T0).rows;
  assert.deepEqual(r.map(x => x.cash), ['입금 확인', '입금 미확인', '권한 없음']);
});
test('정산: 통장 자료 기간 밖은 「없음」이지 미입금이 아니다. 휴일이면 다음 영업일부터 늦음', () => {
  const T = base({ settle: mk('settle', [settle({ 지급일: '2026-12-25', 상태: '예정' })]), bank: mk('bank', [bank()]) });
  assert.equal(C.settlements(T, '2026-12-28').rows[0].late, false); const s = C.settlements(T, T0).rows[0]; assert.equal(s.late, true); assert.equal(s.cash, '통장자료 없음');
});
const kr = o => ({ 계정: '겐더샵', 주문번호: 'A1', 상태: '판매자 지급완료', 판매가: '50000', 주문일: '2026-11-30 1:00', 정산일: '2026-12-02 0:01', ...o });
test('크림 매출 누락: 정산일 기준, 취소 제외', () => { const T = base({ kream: mk('kream', [kr(), kr({ 주문번호: 'A2', 상태: '취소' }), kr({ 주문번호: 'A3', 상태: '정산 대기' })]) }), g = C.resellGap(T, [], ['2026-11', '2026-12']); assert.equal(g.length, 1); assert.equal(g[0].gap, 100000); assert.equal(g[0].ym, '2026-12'); });
const ev = o => ({ '년/월': '202612', '시작일-종료일': '1201-1204', 확정구분: '정산예정', '셀러명(벤더사명)제품명(업체명)': '가셀러/나상품', 셀러명: '가셀러', ...o });
test('공구 날짜: 해 넘김', () => { const g = C.gongu(base({ events: mk('events', [ev({ '시작일-종료일': '1229-0103', 정산일: '1/20' })]) }), T0)[0]; assert.deepEqual([g.a, g.b, g.pay, g.on], ['2026-12-29', '2027-01-03', '2027-01-20', true]); });
test('공구 정산서 기한 14일, 취소는 알리지 않는다', () => { const A = C.alerts(base({ events: mk('events', [ev(), ev({ 확정구분: '취소' }), ev({ '시작일-종료일': '1220-1227', '셀러명(벤더사명)제품명(업체명)': '다' })]) }), T0).map(a => a.id); assert.deepEqual(A.filter(x => /^gs/.test(x)).sort(), ['gsnew', 'gs|2026-12-01|가셀러/나상품'].sort()); });
test('알림: 다시 계산해도 중복 없음 · 확인≠해결 · 원본에서 사라져야 해결 · 원본을 못 읽으면 판단 보류', () => {
  const T = base({ events: mk('events', [ev(), ev()]) }), A = C.alerts(T, T0), id = 'gs|2026-12-01|가셀러/나상품'; assert.equal(A.filter(a => a.id === id).length, 1);
  let m = C.merge(A, {}, T0, T); m = C.merge(A, C.ack(m.store, id, true, 'now'), T0, T); const a = m.list.find(a => a.id === id); assert.equal(a.state, '확인함 · 미해결'); assert.equal(m.solved.length, 0);
  const broken = base({ events: { err: '실패', tab: '일정' } }), h = C.merge(C.alerts(broken, T0), m.store, T0, broken); assert.ok(h.held.some(x => x.id === id)); assert.equal(h.solved.length, 0);
  const done = base({ events: mk('events', [ev({ 확정구분: '진행완료', 매출: '1000' })]) }), d = C.merge(C.alerts(done, T0), m.store, T0, done); assert.ok(d.solved.some(x => x.id === id));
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
