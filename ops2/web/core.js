/* OPS 2.0 계산 코어 — 화면(브라우저)과 테스트(Node)가 같은 파일을 쓴다. 외부 호출·저장 없음, 순수 계산만.
 * 원칙: ① 실제값·추정값·미검증을 섞지 않는다 ② 원가 없는 매출의 이익은 이익으로 세지 않는다
 *       ③ 정산은 예정/확정/실입금을 따로 두고 더하지 않는다 ④ 못 읽은 원본은 0이 아니라 「확인 불가」 */
(function (root, make) { if (typeof module !== 'undefined') module.exports = make(); else root.OPS2 = make(); })(this, function () {
  'use strict';
  var SEL = '셀렉트인', GEN = '겐더샵', JIN = '진금영', KIM = '김승현';
  var SETTLE_DAYS = 14;                                  // 공구 정산서: 종료 후 14일 안
  var HOL = ['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27'];

  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,\s원₩%]/g, '')); return isFinite(n) ? n : 0; }
  function p2(n) { return ('0' + n).slice(-2); }
  function ymd(v) { var m = String(v || '').match(/(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/), t = m ? m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) : '', x = t && new Date(t + 'T00:00:00Z'); return t && !isNaN(x) && x.toISOString().slice(0, 10) === t ? t : ''; }      // 2026-02-31처럼 없는 날짜는 날짜로 보지 않는다
  function add(d, k) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((Date.parse(a) - Date.parse(b)) / 864e5); }
  function md(d) { return d ? +d.slice(5, 7) + '/' + +d.slice(8, 10) : ''; }
  function monthEnd(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10); }
  function prevN(ym, n) { for (; n > 0; n--) ym = prevYm(ym); return ym; }
  function prevYm(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1)).toISOString().slice(0, 7); }
  function biz(d) { for (var i = 0; i < 12; i++) { var w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w !== 6 && HOL.indexOf(d) < 0) return d; d = add(d, 1); } return d; }
  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function man(n) { var a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e8 ? s + (a / 1e8).toFixed(2) + '억' : a >= 1e4 ? s + Math.round(a / 1e4).toLocaleString('ko-KR') + '만' : s + won(a); }
  function sum(L, f) { return L.reduce(function (t, x) { return t + (f(x) || 0); }, 0); }
  function group(L, f) { var o = Object.create(null); L.forEach(function (x) { var k = f(x); (o[k] = o[k] || []).push(x); }); return o; }
  function objs(T, id) { var t = T[id]; if (!t || !t.rows) return []; return t.rows.map(function (r) { var o = {}; t.cols.forEach(function (c, i) { o[c] = r[i]; }); return o; }); }
  function bad(T, id) { return !T[id] || !!T[id].err; }
  function inCorp(x, corp) { return !corp || corp === '전체' || x.corp === corp; }

  /* 빈칸·미정·수식오류는 0이 아니라 null(미등록)로 읽는다 */
  function nul(v) { var t = String(v == null ? '' : v).replace(/[,\s원₩%]/g, ''); if (t === '' || !/^[-+]?\d+(\.\d+)?$/.test(t)) return null; return Number(t); }
  function plus(v) { var n = nul(v); return n > 0 ? n : null; }          // 원가·판매가처럼 0이 「미입력」인 값
  function acct(v) { return String(v == null ? '' : v).replace(/^'/, '').trim().toLowerCase(); }

  /* ---------- 읽기 ---------- */
  function ledger(T) {
    return objs(T, 'ledger').map(function (r) {
      var grp = r['채널그룹'] || '기타', pf = String(r['플랫폼(자동)'] || r['쇼핑몰'] || r['채널'] || grp).trim(), note = String(r['비고'] || ''), part = note.match(/원가\s*([\d,]+)\s*\/\s*([\d,]+)\s*건/);
      return { d: ymd(r['날짜']), corp: r['법인'] || '확인필요', ch: r['채널'], grp: grp, pf: pf, shop: r['쇼핑몰'], id: acct(r['쇼핑몰ID']), cnt: nul(r['주문건수']), amt: nul(r['매출액']),
        cost: plus(r['매입원가']), part: !!part && num(part[1]) < num(part[2]), etc: num(r['기타비용']), fee: nul(r['수수료']), feeReal: String(r['실제수수료(선택)'] || '') !== '', settle: nul(r['정산예정액']), profit: nul(r['이익']), pay: ymd(r['입금예정일']), paid: String(r['입금확인(Y)']).trim().toUpperCase() === 'Y', note: note, row: r._row };
    }).filter(function (r) { return r.d && r.corp !== '제외'; });
  }
  /* 날짜를 읽지 못해 어느 달에도 넣을 수 없는 원장 행. 합계에서 빠지므로 반드시 따로 센다 */
  function lostRows(T) { return objs(T, 'ledger').filter(function (r) { return !ymd(r['날짜']) && r['법인'] !== '제외' && ['채널', '쇼핑몰', '쇼핑몰ID', '주문건수', '매출액', '비고'].some(function (k) { return String(r[k] == null ? '' : r[k]).trim() !== ''; }); }).map(function (r) { return { row: r._row, corp: r['법인'] || '확인필요', pf: String(r['플랫폼(자동)'] || r['쇼핑몰'] || r['채널'] || '').trim(), raw: String(r['날짜'] || ''), amt: nul(r['매출액']) }; }); }
  /* 이익은 원가가 전부 있고 정산액도 있는 행만. 하나라도 비면 0으로 채우지 않고 「계산 못 함」으로 뺀다 */
  function canProfit(r) { return r.cost != null && !r.part && r.settle != null && r.amt != null; }
  function pnl(L) {
    var known = L.filter(canProfit), S = function (X, k) { return sum(X, function (r) { return r[k]; }); }, sales = S(L, 'amt'), ks = S(known, 'amt'), ns = L.filter(function (r) { return r.settle == null; });
    return { sales: L.length && L.every(function (r) { return r.amt == null; }) ? null : sales, orders: S(L, 'cnt'), fee: S(L, 'fee'), settle: ns.length === L.length && L.length ? null : S(L, 'settle'), noSettle: ns.length, noSettleSales: S(ns, 'amt'), noAmt: L.filter(function (r) { return r.amt == null; }).length, cost: known.length ? S(known, 'cost') : null,
      profit: known.length ? sum(known, function (r) { return r.settle - r.cost - r.etc; }) : null, knownSales: ks, unknownSales: sales - ks, partSales: S(L.filter(function (r) { return r.part; }), 'amt'), cover: sales ? ks / sales : null, sheetProfit: S(L, 'profit') };
  }
  function pick(L, a, b, corp) { return L.filter(function (r) { return r.d >= a && r.d <= b && inCorp(r, corp); }); }

  /* 실시간(오늘현황) + 장부(일별입력) 합치기. 같은 주문을 가리키는 단위 = 날짜·채널그룹·법인·플랫폼·판매계정
   *  - 장부에 같은 단위가 있으면 장부 값만 쓴다(이중 합산 방지). 다른 법인·계정 행이 있다는 이유로 빼지 않는다(누락 방지)
   *  - 실시간에 같은 단위가 두 번 있으면 가장 늦게 갱신된 것 하나만
   *  - 날짜는 표 윗줄의 「오늘」이 아니라 행마다 적힌 주문일 */
  function hm(v) { var m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? p2(m[1]) + ':' + m[2] : ''; }      // 9:05 와 10:00 을 글자로 비교하면 순서가 뒤집혀 자릿수를 맞춘다
  function unit(r) { return [r.d, r.grp, r.corp, r.pf, r.id].join('|'); }
  function books(L) { var o = {}; L.forEach(function (r) { var k = unit(r), b = o[k] || (o[k] = { amt: 0, cnt: 0, rows: [] }); b.amt += r.amt || 0; b.cnt += r.cnt || 0; b.rows.push(r); }); return o; }
  function live(T, L, today) {
    var book = books(L), best = {}, dup = 0, out = [], differ = [];
    objs(T, 'today').forEach(function (r) {
      var d = ymd(r['날짜']); if (r['기준'] !== '주문' || !d || d > today || r['법인'] === '제외') return;
      var x = { d: d, corp: r['법인'] || '확인필요', grp: r['채널'] === '사방넷' ? '사방넷' : '스마트스토어', pf: String(r['플랫폼'] || '').trim(), id: acct(r['쇼핑몰ID']), cnt: nul(r['건수']), amt: nul(r['매출']), at: hm(r['갱신시각']), row: r._row }, k = unit(x), o = best[k];
      if (o) dup++; if (!o || x.at > o.at || (x.at === o.at && x.row > o.row)) best[k] = x;
    });
    Object.keys(best).forEach(function (k) { var x = best[k], b = book[k]; if (!b) out.push(x); else if (x.amt != null && Math.abs(b.amt - x.amt) >= 1) differ.push({ d: x.d, corp: x.corp, pf: x.pf, id: x.id, live: x.amt, book: b.amt, lc: x.cnt, bc: b.cnt, part: x.cnt > b.cnt, key: k }); else if (x.cnt > b.cnt) differ.push({ d: x.d, corp: x.corp, pf: x.pf, id: x.id, live: x.amt, book: b.amt, lc: x.cnt, bc: b.cnt, part: true, key: k }); });
    // 장부에 같은 단위가 금액·건수까지 똑같이 두 줄이면 두 번 옮겨 적은 것일 수 있다. 지우지 않고 알린다
    var twice = Object.keys(book).filter(function (k) { var R = book[k].rows, n = {}; return /사방넷|스마트스토어/.test(R[0].grp) && R.some(function (r) { var q = r.amt + '/' + r.cnt; return r.amt && (n[q] = (n[q] || 0) + 1) > 1; }); }).map(function (k) { var r = book[k].rows[0]; return { key: k, d: r.d, corp: r.corp, pf: r.pf, amt: r.amt, rows: book[k].rows.map(function (x) { return x.row; }) }; });
    return { rows: out, dup: dup, differ: differ, part: differ.filter(function (x) { return x.part; }), twice: twice, date: out.map(function (r) { return r.d; }).sort().pop() || '' };
  }
  /* 수집 상태: 「수집됨(주문 0건도 실제 0원)」 · 「수집 전」 · 「수집 실패」를 가른다 */
  function feeds(T, today) {
    var h = (T.todayHead && T.todayHead.raw) || [], day = h[1] ? ymd(h[1][1]) : '', row = h.filter(function (r) { return String(r && r[0]).indexOf('주문 매출') === 0; })[0], fail = bad(T, 'todayHead') || bad(T, 'today');
    return [['사방넷', 4], ['스마트스토어', 5]].map(function (g) { var v = row ? String(row[g[1]] || '').trim() : ''; return { grp: g[0], at: /^\d{1,2}:\d{2}/.test(v) ? v : '', st: fail ? '수집 실패' : !row || !day ? '확인 불가' : day !== today ? '수집 전' : /^\d{1,2}:\d{2}/.test(v) ? '수집됨' : '수집 전' }; });
  }
  /* 매출이 비어 있는 날: 장부에도 실시간에도 없는 (날짜·채널그룹)과, 매일 팔리던 법인만 빠진 날 */
  function holes(T, L, V, today) {
    if (bad(T, 'ledger')) return [];
    var all = L.concat(V.rows), out = [], day = {}, corpDay = {};
    all.forEach(function (r) { day[r.d + '|' + r.grp] = 1; corpDay[r.d + '|' + r.grp + '|' + r.corp] = 1; });
    ['사방넷', '스마트스토어'].forEach(function (g) {
      for (var i = 10; i >= 1; i--) {
        var d = add(today, -i), base = 0, had = {};
        for (var j = 1; j <= 14; j++) { var p = add(d, -j); if (day[p + '|' + g]) base++; [GEN, SEL].forEach(function (c) { if (corpDay[p + '|' + g + '|' + c]) had[c] = (had[c] || 0) + 1; }); }
        if (base < 12) continue;                                        // 원래 매일 팔리던 채널만 판단
        if (!day[d + '|' + g]) out.push({ d: d, grp: g, corp: '전체', sure: true });
        else [GEN, SEL].forEach(function (c) { if ((had[c] || 0) >= 13 && !corpDay[d + '|' + g + '|' + c]) out.push({ d: d, grp: g, corp: c, sure: false }); });
      }
    });
    return out;
  }
  /* 판매계정별 상태 (어느 날 d 기준) */
  function accounts(T, L, V, d, T0) {
    T0 = T0 || d;
    var corpOf = {}, amt = {}; L.concat(V.rows).forEach(function (r) { if (!r.id) return; var k = r.pf + '|' + r.id; corpOf[k] = corpOf[k] === undefined || corpOf[k] === r.corp ? r.corp : '확인필요'; if (r.d === d) amt[k] = amt[k] === null || r.amt == null ? null : (amt[k] || 0) + r.amt; });      // 같은 로그인ID를 다른 몰·다른 법인이 쓸 수 있어 「몰+ID」로 가른다. 이 몰의 기록이 없으면 다른 몰의 법인을 빌려 짐작하지 않는다. 법인이 엇갈리면 정하지 않는다. 금액이 빈 행이 있으면 0원이 아니라 미등록
    return objs(T, 'sbn').map(function (r) {
      var id = acct(r['로그인ID']), k = r['쇼핑몰'] + '|' + id, o = ymd(r['마지막주문수집']), chk = ymd(r['동기화']), msg = String(r['메시지'] || '').trim(), res = String(r['주문수집결과'] || '').trim();
      return { mall: r['쇼핑몰'], id: id, corp: corpOf[k] || '확인필요', last: r['마지막주문수집'] || '', chk: r['동기화'] || '', amt: amt[k] != null ? amt[k] : null, msg: msg,
        st: amt[k] === null ? '금액 미등록' : amt[k] ? '매출 있음' : amt[k] === 0 ? '실제 0원' : !chk || chk < d ? '확인 불가' : msg || (o && res && res !== '1') ? '수집 실패' : !o ? '수집 기록 없음' : o < d ? '갱신 지연' : o === d && d < T0 ? '일부 시간만 수집' : '실제 0원' };
    });
  }

  /* ---------- 크림·포이즌 ---------- */
  /* 같은 법인·주문번호가 두 줄이면 나중 줄(최신 상태) 하나만 쓴다. 번호가 없는 줄은 합치지 않는다 */
  function byNo(X) { var at = {}, out = []; X.forEach(function (x) { var k = x.corp + '|' + String(x.no || '').trim(); if (x.no && at[k] != null) out[at[k]] = x; else { if (x.no) at[k] = out.length; out.push(x); } }); return out; }
  function resell(T) {
    var K = objs(T, 'kream').map(function (r) { return { pf: '크림', corp: r['계정'], no: r['주문번호'], st: r['상태'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['옵션'], amt: plus(r['판매가']), fee: nul(r['수수료']), pay: plus(r['정산액']), od: ymd(r['주문일']), sd: ymd(r['정산일']), pd: ymd(r['지급예정일']) }; });
    var P = objs(T, 'poizon').map(function (r) { return { pf: '포이즌', corp: r['계정'], no: r['주문번호'], st: r['상태'], tab: r['탭'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['사이즈'], amt: plus(r['판매가']), fee: nul(r['수수료']), pay: plus(r['정산액']), od: ymd(r['주문일']), ok: ymd(r['거래성공일']), due: ymd(r['발송기한']) }; });
    return { kream: byNo(K), poizon: byNo(P) };
  }
  /* 매출로 세는 기준: 크림 = 정산일 기준 「정산 대기+지급완료」(10월까지 장부와 원 단위 일치로 확인), 포이즌 = 주문일 기준 「거래 성공」(장부와 기준이 달라 참고값) */
  function isSale(x) { return x.pf === '크림' ? /정산 대기|지급완료/.test(x.st) : x.st === '거래 성공'; }      // 상태만 본다. 날짜가 비었는지는 따로 센다
  function resellSale(x) { return x.pf === '크림' ? /정산 대기|지급완료/.test(x.st) && x.sd : x.st === '거래 성공' && x.od; }
  function resellDay(x) { return x.pf === '크림' ? x.sd : x.od; }
  /* 판매 원본이 빠짐없이 모였다고 말할 수 있는 기간. 첫 판매일이나 동기화 시각만으로는 인정하지 않는다. 둘 중 하나가 있어야 한다
   *  ① 지급내역 대조: 플랫폼이 알려준 지급 건별 금액(정산일정)과 원본 주문의 정산액 합계가 원 단위로 같은 구간이 끊기지 않고 이어짐
   *  ② 수집 범위 기록: 설정의 「krm_range_법인」 = 정산일 2026-11-01~2026-11-30, 「pzn_range_법인」 = 거래성공일 2026-11-01~2026-11-30
   *  돌려주는 값: { to: 확인된 마지막 날, by: 근거 } 또는 { why } */
  /* 글에 적힌 날짜 기준. 날짜 이름이 정확히 하나이고 부정·추정 표현이 없을 때만 그 이름을, 아니면 '기준 미기재' / '기준 불명확'을 돌려준다. 짐작하지 않는다.
   * 「거래성공」 「구매확정」은 상태 이름이라 날짜 기준이 아니다 */
  function dayBasis(t) {
    var k = {}; String(t == null ? '' : t).replace(/(거래\s*성공|주문|결제|정산|지급|입금|발송|출고|배송|배송\s*완료|수취|검수|구매\s*확정|체결|취소|반품|승인|작성|등록|수집|발행)\s*(?:완료|예정|확정|기준)?\s*(?:일자|날짜|일시|시각|일(?![반부정괄]))/g, function (m, a) { k[a.replace(/\s+/g, '') + '일'] = 1; return m; });
    var n = Object.keys(k); return !n.length ? '기준 미기재' : n.length > 1 || /아님|아닌|아니|않|제외한\s*날|미확인|불명|추정|모름|확인\s*(?:필요|전|중)|\?/.test(t) ? '기준 불명확' : n[0];
  }
  /* 수집 범위 기록 읽기. 법인·플랫폼마다 따로 있고 서로 빌리지 않는다. 값은 「거래성공일 2026-11-01~2026-11-30」처럼 날짜 기준과 범위 하나만 적는다.
   *  기준이 없거나(명시 없음), 모르는 기준이거나, 범위가 여럿이면 by = 이유이고 ok = false → 어떤 비교에도 쓰지 않는다.
   *  없는 날짜·거꾸로 된 범위는 버리고, 끝은 그 법인의 마지막 동기화 전날을 넘지 못한다(예정 범위를 모은 것으로 보지 않는다) */
  function rangeOf(T, corp, ch) {
    var c = syncAt(T), k = ch === '크림' ? 'krm_' : 'pzn_', v = String(c[k + 'range_' + corp] || ''), all = v.match(/\d{4}-\d\d-\d\d/g) || [], m = v.match(/(\d{4}-\d\d-\d\d)\s*~\s*(\d{4}-\d\d-\d\d)/), sync = ymd(c[k + 'synced_' + corp]);
    if (!m || !sync || ymd(m[1]) !== m[1] || ymd(m[2]) !== m[2] || m[1] > m[2]) return null;
    var to = m[2] < add(sync, -1) ? m[2] : add(sync, -1), rest = v.replace(m[0], ' ').trim(), by = all.length > 2 ? '기준 불명확' : dayBasis(rest), known = ch === '크림' ? ['정산일'] : ['거래성공일', '주문일'];
    if (known.indexOf(by) >= 0 && !/^(거래\s*성공일|주문일|정산일)\s*(기준)?\s*[:：]?$/.test(rest)) by = '기준 불명확';      // 이름 말고 다른 말이 붙어 있으면 뜻을 짐작하지 않는다
    return to < m[1] ? null : { from: m[1], to: to, last: add(sync, -1), by: by, ok: known.indexOf(by) >= 0 };
  }
  function byWhy(by) { return by === '기준 미기재' ? '어느 날짜 기준인지 적혀 있지 않아' : by === '기준 불명확' ? '날짜 기준이 불명확해' : by === '섞임' ? '날짜 기준이 섞여 있어' : by.replace(/일$/, '일로') + ' 적혀 있어'; }
  /* 장부의 리셀 행이 이 달 비교에 쓸 수 있는 기준인지. 쓸 수 없으면 이유, 쓸 수 있으면 ''.
   *  ① 이 달 행(없으면 그 법인의 다른 달 행)의 기준이 모두 want  ② 월 경계: 이 달에 잡히는 판매가 다른 기준으로 앞달(또는 뒷달)에 이미 적혔을 수 있으면 비교하지 않는다.
   *     주문일이 「다른 기준 행의 마지막 날」 이전이거나 주문일을 모르면 이미 적혔을 수 있다 */
  function bookWhy(A, ym, want, basis, sale) {
    var end = monthEnd(ym), B = A.filter(function (r) { return r.d.slice(0, 7) === ym; }), k = Object.keys(group(B.length ? B : A, basis));
    if (k.length > 1) return byWhy('섞임'); if (k.length && k[0] !== want) return byWhy(k[0]);
    var X = A.filter(function (r) { return basis(r) !== want; }); if (!X.length || !sale.length) return '';
    var late = X.filter(function (r) { return basis(r) !== '주문일' || r.d <= end; }).map(function (r) { return r.d; }).sort().pop() || '';      // 주문일 행은 이 달 뒤의 것이면 이 달 판매일 수 없다. 기준을 모르는 행은 뒤의 것도 가능
    if (!late) return ''; var hit = sale.filter(function (x) { return !x.od || x.od <= late; }).length; return hit ? ' ' + md(late) + '까지 다른 날짜 기준으로도 적혀 있고 이 달 판매 ' + hit + '건이 거기에 이미 들었을 수 있어' : '';
  }
  var CHAIN = 10;                                        // 지급 구간 사이가 이보다 벌어지면 이어진 것으로 보지 않는다
  function proven(T, corp, ch, sale, a, end) {
    var m = rangeOf(T, corp, ch);
    if (m && m.ok && m.by !== '주문일' && m.from <= a && m.to >= a) return { to: m.to < end ? m.to : end, by: '수집 범위 기록 ' + m.from + '~' + m.to };
    if (ch !== '크림' && m && m.by !== '거래성공일') return { hold: 1, why: '수집 범위가 ' + byWhy(m.by) + ' 거래성공일 기준으로 다 모였는지 알 수 없음' };
    if (ch !== '크림') return { why: m ? '이 달은 ' + corp + '의 수집 범위(' + m.from + '~' + m.to + ')에 없음' : '수집 범위 기록이 없어 빠진 거래가 있는지 알 수 없음' };
    if (bad(T, 'settle')) return { why: '정산일정을 읽지 못해 원본이 다 모였는지 확인 못 함' };
    var paid = {}, twice = {}; objs(T, 'settle').forEach(function (r) { var d = ymd(r['지급일']); if (r['법인'] !== corp || r['채널'] !== ch || !d) return; if (paid[d] !== undefined) twice[d] = 1; paid[d] = nul(r['정산금액']); });
    sale = sale.filter(function (x) { return x.sd || x.pd; });
    var by = group(sale, function (x) { return x.pd || ''; }), days = Object.keys(by).concat(Object.keys(paid)).filter(function (d, k, A) { return d && A.indexOf(d) === k; }).sort(), segs = [], cur = null;
    days.forEach(function (d) {
      var X = by[d] || [], ok = X.length && paid[d] != null && !twice[d] && X.every(function (x) { return x.pay != null && x.sd; }), ds = X.map(function (x) { return x.sd; }).sort();
      if (!ok) { cur = null; segs.push(null); return; }
      if (!cur) segs.push(cur = { a: ds[0], b: ds[ds.length - 1], s: 0, p: 0 }); cur.b = ds[ds.length - 1] > cur.b ? ds[ds.length - 1] : cur.b; cur.s += sum(X, function (x) { return x.pay; }); cur.p += paid[d]; cur.last = d;
      if (Math.abs(cur.s - cur.p) < 1) { cur.ok = 1; cur = null; }       // 주문 하나가 다음 지급으로 밀리는 일이 있어 이어진 지급은 합쳐서 맞춘다
    });
    var to = '', from = '', best = null;
    segs.concat([null]).forEach(function (g) { if (g && g.ok && (!to || (g.a > to ? diff(g.a, to) <= CHAIN : true))) { if (!from) from = g.a; to = g.b > to ? g.b : to; return; } if (from && (from <= a && to >= a)) best = best || { from: from, to: to }; from = to = ''; if (g && g.ok) { from = g.a; to = g.b; } });
    if (!best) return { why: '이 달의 지급내역과 원본 합계를 맞춰볼 수 없어 원본이 다 모였는지 확인 못 함' };
    if (sale.some(function (x) { return !x.pd && x.sd >= a && x.sd <= best.to; })) return { why: '지급예정일이 빈 주문이 있어 원본이 다 모였는지 확인 못 함' };
    return { to: best.to < end ? best.to : end, by: '지급내역과 원본 합계가 원 단위로 일치 (' + md(best.from) + '~' + md(best.to) + ')' };
  }
  /* 판매 원본 ↔ 장부 비교. 양쪽이 다 모였다는 근거가 있을 때만 차이를 말한다.
   *  st: 일치 · 장부 누락 · 장부 초과 (비교함) / 확인 불가 · 비교 보류(집계 기준이 다름) → gap = null
   *  basis: 비교에 쓴 근거, why: 비교하지 못한 이유, ops: 포이즌 주문일 기준 금액(운영 지표, 장부 대사에는 쓰지 않음)
   *  크림은 정산일, 포이즌은 거래성공일이 장부 대사 기준이다. 회계상 매출 인식 시점은 별도 확인 대상 */
  function resellGap(T, L, yms) {
    var R = resell(T), cfg = syncAt(T), out = [], raw = bad(T, 'ledger') ? [] : objs(T, 'ledger').filter(function (r) { return r['채널그룹'] === '리셀'; }), ends = {};
    [GEN, SEL].forEach(function (c) { ends[c] = L.filter(function (r) { return r.corp === c; }).map(function (r) { return r.d; }).sort().pop() || ''; });      // 장부 마지막 날도 법인마다. 다른 법인이 더 늦게까지 적혔다고 빌리지 않는다
    yms.forEach(function (ym) { [GEN, SEL].forEach(function (corp) { [['크림', 'kream', 'krm_synced_'], ['포이즌', 'poizon', 'pzn_synced_']].forEach(function (z) {
      var pf = z[0], id = z[1], day = pf === '크림' ? resellDay : function (x) { return x.ok; }, g = { ym: ym, corp: corp, pf: pf, src: null, book: null, gap: null, ops: null, n: 0, asOf: '', st: '확인 불가', why: '', basis: [] }, a = ym + '-01', end = monthEnd(ym);
      var mine = R[id].filter(function (x) { return x.corp === corp; }), every = mine.filter(isSale), sale = pf === '크림' ? mine.filter(resellSale) : every, sync = ymd(cfg[z[2] + corp]), lastBook = ends[corp], isPf = function (r) { return String(r['플랫폼(자동)'] || r['쇼핑몰'] || r['채널'] || '').indexOf(pf) >= 0; };
      var B = L.filter(function (r) { return r.grp === '리셀' && r.corp === corp && r.pf.indexOf(pf) >= 0 && r.d.slice(0, 7) === ym; }), S = function (X) { return sum(X, function (x) { return x.amt; }); };
      g.has = mine.length > 0 || bad(T, id) || bad(T, 'ledger'); out.push(g);
      /* 포이즌 주문일 금액(운영 지표): 이 달에 주문된 거래가 다 모였다고 말할 수 있을 때만 확정값(ops). 아니면 읽은 것만(opsKnown)과 이유(opsWhy).
       * 거래성공일로 모은 범위는 이 달 1일부터 마지막 동기화 전날까지 이어져야 한다(이달 주문이 다음 달에 성공할 수 있음) */
      if (pf === '포이즌' && !bad(T, id)) {
        var O = every.filter(function (x) { return x.od.slice(0, 7) === ym; }), rg = rangeOf(T, corp, pf), lim = rg ? (rg.last < end ? rg.last : end) : '',
          // 화면에 「lim 까지」라고 적으므로 그 뒤 주문은 넣지 않는다. 마지막 동기화 전날 뒤에 성공한 거래도 하루가 다 모이지 않은 것이라 넣지 않는다
          In = O.filter(function (x) { return x.od <= lim && !(x.ok && x.ok > rg.last); }), lose = R[id].filter(function (x) { var ok = x.corp === GEN || x.corp === SEL; return isSale(x) && ((ok && x.corp === corp && !x.od) || (!ok && (!x.od || x.od.slice(0, 7) === ym))); }).length;
        g.opsKnown = O.length ? S(O) : null; g.opsN = In.length; g.opsTo = lim; g.opsLate = rg ? O.length - In.length : 0; g.opsNoOk = In.filter(function (x) { return !x.ok; }).length;
        g.opsWhy = !sync ? '동기화 기록이 없음' : add(sync, -1) < a ? '이 달 자료를 아직 모으지 않음 (마지막 ' + sync + ')' : (rg ? In : O).some(function (x) { return x.amt == null; }) ? '판매가가 빈 주문이 있음' : lose ? '주문일이나 법인이 없는 판매 ' + lose + '건이 있음' : !rg ? '수집 범위 기록이 없음 (마지막 동기화 ' + sync + ')' : !rg.ok ? '수집 범위가 ' + byWhy(rg.by) + ' 다 모였는지 알 수 없음' : rg.from > a || rg.to < (rg.by === '주문일' ? g.opsTo : rg.last) ? '수집 범위(' + rg.from + '~' + rg.to + ')가 이 달 주문을 다 덮지 않음' : '';
        g.ops = g.opsWhy ? null : S(In);
      }
      /* 기준 날짜가 없거나 법인을 모르는 판매 행: 이 달에 들어올 수 있으면 이 달은 확정하지 않는다.
       * 정산일은 주문일보다 빠를 수 없고 지급예정일보다 늦을 수 없으므로, 그 사이에 이 달이 걸치면 영향을 받는다. 둘 다 없으면 모든 달 */
      var lostS = R[id].filter(function (x) { var ok = x.corp === GEN || x.corp === SEL; if (!isSale(x) || (ok && x.corp !== corp)) return false; if (!day(x)) return (!x.od || x.od <= end) && (!x.pd || x.pd >= a); return !ok && day(x) >= a && day(x) <= end; }), ods = lostS.map(function (x) { return x.od || day(x) || ''; }).sort();
      if (lostS.length) g.undated = { n: lostS.length, amt: S(lostS), noAmt: lostS.filter(function (x) { return x.amt == null; }).length, from: ods[0], to: ods[ods.length - 1], hit: ods[0] && ods[0] > a ? ods[0] : a };
      // 장부 쪽 근거
      if (bad(T, 'ledger') || !L.length) { g.why = '장부를 읽지 못했거나 비어 있음'; return; }
      var blank = B.filter(function (r) { return r.amt == null; }).length, lostRow = raw.filter(function (r) { var d = ymd(r['날짜']); return isPf(r) && r['법인'] !== '제외' && ((!d && (r['법인'] === corp || !r['법인'])) || (d.slice(0, 7) === ym && r['법인'] !== GEN && r['법인'] !== SEL)); }).length;
      if (!blank) g.book = S(B);
      if (blank || lostRow) { g.why = blank ? '장부에 매출액이 빈 ' + pf + ' 행이 ' + blank + '개 있음' : '날짜나 법인을 알 수 없는 ' + pf + ' 장부 행이 ' + lostRow + '개 있음'; if (sale.length && pf === '크림') g.src = null; return; }
      // 판매 원본 쪽 근거
      if (bad(T, id)) { g.why = '판매 원본을 읽지 못함'; return; }
      var A = L.filter(function (r) { return r.grp === '리셀' && r.corp === corp && r.pf.indexOf(pf) >= 0; }), here = sale.filter(function (x) { return day(x) >= a && day(x) <= end; });
      // 크림 장부는 지급내역과 원 단위로 맞춰 정산일(구매확정) 기준임을 확인했다. 비고에 다른 날짜가 적힌 행만 다른 기준으로 본다
      var bw = pf === '포이즌' ? bookWhy(A, ym, '거래성공일', function (r) { return dayBasis(r.note); }, here) : bookWhy(A, ym, '정산일', function (r) { var k = dayBasis(r.note); return k === '기준 미기재' ? '정산일' : k; }, here);
      if (bw) { g.st = '비교 보류'; g.why = '장부의 ' + pf + '이 ' + bw.trim() + ' ' + (pf === '포이즌' ? '거래성공일' : '정산일') + ' 기준 원본과 비교할 수 없음'; return; }
      if (pf === '포이즌' && !(sale.length && sale.every(function (x) { return x.ok; }) && !lostS.length)) { g.st = '비교 보류'; g.why = '장부 대사 기준인 거래성공일을 아직 모으지 않음'; return; }
      if (!sync) { g.why = '동기화 기록이 없음'; return; }
      if (add(sync, -1) < a) { g.why = '이 달 자료를 아직 모으지 않음 (마지막 ' + sync + ')'; return; }
      if (lastBook < a) { g.why = '장부가 이 달까지 적히지 않음'; return; }
      var pv = proven(T, corp, pf, every, a, end), all = sale.filter(function (x) { return day(x) >= a && day(x) <= end; });
      if (all.some(function (x) { return x.amt == null; })) { g.why = '판매가가 빈 주문이 있음'; return; }
      g.bookN = B.length; if (!pv.to) { if (pv.hold) g.st = '비교 보류'; g.src = all.length ? S(all) : null; g.n = all.length; g.why = pv.why; return; }
      var to = [pv.to, add(sync, -1), lastBook].sort()[0], X = all.filter(function (x) { return day(x) <= to; });
      g.src = S(X); g.n = X.length; g.asOf = to; g.full = to === end; g.book = S(B.filter(function (r) { return r.d <= to; }));
      g.basis = [pv.by, '마지막 동기화 ' + sync, '장부 마지막 날짜 ' + lastBook, '빈 금액·날짜 없음'];
      if (lostS.length) {
        var lim = ods[0] ? add(ods[0] < a ? a : ods[0], -1) : '', t2 = lim && lim < to ? lim : to; g.gap = null; g.st = '확인 불가';
        g.why = (pf === '크림' ? '정산일' : '거래성공일') + '이나 법인이 없는 판매 ' + lostS.length + '건(' + won(g.undated.amt) + '원' + (ods[0] ? ', 주문일 ' + md(ods[0]) + '~' + md(ods[ods.length - 1]) : ', 주문일도 없음') + ')이 있어 ' + (ods[0] && ods[0] > a ? md(ods[0]) + '부터' : '이 달 전체를') + ' 확정할 수 없음';
        if (lim && t2 >= a) { var s1 = S(all.filter(function (x) { return day(x) <= t2; })), b1 = S(B.filter(function (r) { return r.d <= t2; })); g.sure = { to: t2, src: s1, book: b1, gap: s1 - b1 }; }
        return;
      }
      g.gap = g.src - g.book; g.st = Math.abs(g.gap) < 1 ? '일치' : g.gap > 0 ? '장부 누락' : '장부 초과'; g.why = g.full ? '' : md(to) + '까지만 비교';
    }); }); });
    return out.filter(function (g) { return g.src || g.book || g.ops || g.opsKnown || g.has; });
  }
  /* 확정해서 말할 수 있는 차이와 그 마지막 날. 달 전체를 비교했으면 gap, 날짜 없는 판매가 끼었으면 그 앞까지만(sure) */
  function sureGap(g) { return g.gap != null ? { gap: g.gap, to: g.asOf } : g.sure ? { gap: g.sure.gap, to: g.sure.to } : null; }
  /* 크림을 두 날짜 기준으로 나란히: 정산일(구매확정, 원장 기준) / 지급예정일(돈이 나가는 날). 상태는 정산 대기·지급완료로 나눈다.
   * 정산일 합 − 지급예정일 합 = 「정산일만 이 달」 − 「지급예정일만 이 달」 이 항상 성립한다 */
  function kreamBasis(T, ym, corp) {
    var X = resell(T).kream.filter(function (x) { return isSale(x) && x.corp === corp; }), c = function (Y) { var f = function (Z) { return { n: Z.length, amt: Z.some(function (x) { return x.amt == null; }) ? null : sum(Z, function (x) { return x.amt; }) }; }; return { wait: f(Y.filter(function (x) { return /대기/.test(x.st); })), done: f(Y.filter(function (x) { return !/대기/.test(x.st); })), all: f(Y) }; }, a = function (x) { return x.sd.slice(0, 7) === ym; }, b = function (x) { return x.pd.slice(0, 7) === ym; };
    var no = X.filter(function (x) { return !x.sd && (!x.od || x.od <= monthEnd(ym)); });
    return { ym: ym, corp: corp, sd: c(X.filter(a)), pd: c(X.filter(b)), both: c(X.filter(function (x) { return a(x) && b(x); })), onlySd: c(X.filter(function (x) { return a(x) && !b(x); })), onlyPd: c(X.filter(function (x) { return !a(x) && b(x); })), undated: Object.assign(c(no).all, { from: no.map(function (x) { return x.od; }).sort()[0] || '' }) };
  }
  /* ---------- 연간 매출 ----------
   * 합계는 매출판 「일별입력」(원장) 한 곳에서만 만든다. 월마감이력·크림판매·포이즌판매·보관 탭은 대조용이라 절대 더하지 않는다.
   * 원장에 적힌 마지막 날 뒤는 0원이 아니라 「수집 전」, 그 앞인데 행이 없으면 「기록 없음」 */
  var BASIS = ['주문·결제일', '세금계산서 작성일', '정산일(구매확정)', '신고 월합계', '기준 미기재', '거래성공일'];
  function basisOf(r) { return /월합계/.test(r.note) ? BASIS[3] : /도소매|공동구매/.test(r.grp) ? BASIS[1] : /사방넷|스마트스토어/.test(r.grp) ? BASIS[0] : r.pf.indexOf('크림') >= 0 ? BASIS[2] : /주문일/.test(r.note) ? BASIS[0] : dayBasis(r.note) === '거래성공일' ? BASIS[5] : BASIS[4]; }
  function mallKey(r) { return /도소매|공동구매|스마트스토어/.test(r.grp) ? r.grp : r.pf; }
  function sdate(v) { var t = String(v == null ? '' : v).replace(/,/g, '').trim(); return ymd(t) || (/^[45]\d{4}(\.\d+)?$/.test(t) ? add('1899-12-30', Math.floor(+t)) : ''); }      // 서식이 풀린 날짜(46023)도 읽는다
  function invoice(note) { var m = String(note || '').match(/(\d{8})-\d{2}(\d{2})(\d{2})(\d{2})-(\d+)/); return m ? { no: m[0], at: '20' + m[2] + '-' + m[3] + '-' + m[4] } : null; }
  function cell(X) { var no = X.filter(function (r) { return r.amt == null; }).length, neg = X.filter(function (r) { return r.amt < 0; }), s = sum(X, function (r) { return r.amt; }); return { n: X.length, amt: !X.length || no ? null : s, known: s, noAmt: no, neg: sum(neg, function (r) { return r.amt; }), negN: neg.length }; }
  function yearMonths(L, year, last, ends) {
    var out = [], by = group(L.filter(function (r) { return r.d.slice(0, 4) === String(year); }), function (r) { return r.d.slice(0, 7); });
    for (var i = 1; i <= 12; i++) {
      var ym = year + '-' + p2(i), a = ym + '-01', end = monthEnd(ym), X = by[ym] || [], m = { ym: ym, i: i, rows: X, to: '', gap: [], st: '' }, days = {};
      if (!last || a > last) m.st = '수집 전';
      else if (!X.length) m.st = '기록 없음';
      else { m.to = last < end ? last : end; X.forEach(function (r) { if (r.grp === '사방넷') days[r.d] = 1; }); for (var d = a; d <= m.to; d = add(d, 1)) if (!days[d]) m.gap.push(d); m.st = m.to < end ? '부분' : m.gap.length ? '일부 빠짐' : '전체'; }
      [['sel', function (r) { return r.corp === SEL; }], ['gen', function (r) { return r.corp === GEN; }], ['etc', function (r) { return r.corp !== SEL && r.corp !== GEN; }], ['all', function () { return true; }]].forEach(function (k) { m[k[0]] = cell(X.filter(k[1])); });
      // 법인마다 그 법인의 마지막 날로 따진다. 다른 법인이 더 늦게까지 적혔다고 그 날짜를 빌리지 않는다
      [['sel', SEL], ['gen', GEN]].forEach(function (k) {
        var c = m[k[0]], e = ends[k[0]], seen = {}; c.to = ''; c.blank = 0; c.st = !e || a > e ? (m.st === '수집 전' ? '수집 전' : '기록 없음') : !c.n ? '기록 없음' : ''; if (c.st) return;
        c.to = e < end ? e : end; X.forEach(function (r) { if (r.corp === k[1]) seen[r.d] = 1; }); for (var d = a; d <= c.to; d = add(d, 1)) if (!seen[d]) c.blank++; c.st = c.to < end ? '부분' : c.blank ? '빈 날 있음' : '전체';
      });
      out.push(m);
    }
    return out;
  }
  /* 월별 칸 → 누계. 금액이 빈 행이 하나라도 있으면 누계도 확정하지 않는다(known = 읽은 것만) */
  function ytdOf(M, k) { var U = M.filter(function (m) { return m[k].n; }), no = sum(U, function (m) { return m[k].noAmt; }), kn = sum(U, function (m) { return m[k].known; }); return { n: sum(U, function (m) { return m[k].n; }), amt: !U.length || no ? null : kn, known: kn, noAmt: no, neg: sum(U, function (m) { return m[k].neg; }), negN: sum(U, function (m) { return m[k].negN; }) }; }
  function yearly(T, L, year, today, S) {
    var no = bad(T, 'ledger') || !L.length, B = L.filter(function (r) { return r.d <= today; }), ds = B.map(function (r) { return r.d; }).sort(), last = ds[ds.length - 1] || '', Y = String(year), X = B.filter(function (r) { return r.d.slice(0, 4) === Y; });
    var lastOf = function (Q, c) { return Q.filter(function (r) { return r.corp === c; }).map(function (r) { return r.d; }).sort().pop() || ''; }, ends = { sel: lastOf(B, SEL), gen: lastOf(B, GEN) }, lost = no ? [] : lostRows(T), inK = function (k, c) { return k === 'all' || (k === 'sel' ? c !== GEN : k === 'gen' ? c !== SEL : c !== SEL && c !== GEN); };
    var M = yearMonths(B, year, last, ends), P = yearMonths(B, year - 1, last, ends), out = { year: year, bad: no, first: X.map(function (r) { return r.d; }).sort()[0] || '', last: X.map(function (r) { return r.d; }).sort().pop() || '', months: M, ytd: {}, prev: {}, hasPrev: P.some(function (m) { return m.rows.length; }) };
    // 날짜를 못 읽은 행·오늘보다 뒤 날짜 행은 어느 달에도 넣지 않고 따로 센다. 하나라도 있으면 누계는 불완전(amt = null, known = 읽은 것만)
    var ahead = L.filter(function (r) { return r.d > today && r.d.slice(0, 4) === Y; }).map(function (r) { return { row: r.row, corp: r.corp, pf: r.pf, raw: r.d, amt: r.amt }; }), pack = function (Q) { return { n: Q.length, amt: sum(Q, function (r) { return r.amt; }), noAmt: Q.filter(function (r) { return r.amt == null; }).length, rows: Q }; };
    out.lost = pack(lost); out.ahead = pack(ahead); out.ends = ends;
    ['sel', 'gen', 'etc', 'all'].forEach(function (k) { var c = out.ytd[k] = ytdOf(M, k), bad1 = lost.concat(ahead).filter(function (r) { return inK(k, r.corp); }); c.lost = bad1.length; c.lostAmt = sum(bad1, function (r) { return r.amt; }); if (bad1.length) c.amt = null; c.whole = c.amt != null; });
    out.cover = {}; [['sel', SEL], ['gen', GEN]].forEach(function (k) { var Q = X.filter(function (r) { return r.corp === k[1]; }), d = Object.keys(group(Q, function (r) { return r.d; })).sort(); out.cover[k[0]] = { first: d[0] || '', last: d[d.length - 1] || '', days: d.length, blank: d.length ? diff(d[d.length - 1], Y + '-01-01') + 1 - d.length : 0, lag: d.length && out.last ? diff(out.last, d[d.length - 1]) : 0 }; });
    out.even = !out.cover.sel.last || !out.cover.gen.last || out.cover.sel.last === out.cover.gen.last;
    // 채널·계정별. 행이 없는 달은 null
    var g = group(X, function (r) { return [r.corp, r.grp, r.pf, r.id].join('|'); }), cur = last.slice(0, 4) === Y;
    out.ch = Object.keys(g).map(function (k) {
      var Z = g[k], by = group(Z, function (r) { return +r.d.slice(5, 7); }), c = Object.assign(cell(Z), { corp: Z[0].corp, grp: Z[0].grp, pf: Z[0].pf, id: Z[0].id, basis: Object.keys(group(Z, basisOf)).join(', '), m: [], stop: 0, last: Z.map(function (r) { return r.d; }).sort().pop() });
      for (var i = 1; i <= 12; i++) c.m.push(by[i] ? cell(by[i]) : null);
      var own1 = c.corp === SEL ? ends.sel : c.corp === GEN ? ends.gen : last, lm = own1.slice(0, 4) === Y ? +own1.slice(5, 7) : 12; c.first = Z.map(function (r) { return r.d; }).sort()[0]; c.lag = own1 > c.last ? diff(own1, c.last) : 0; c.holes = [];
      var e = Math.max.apply(null, Object.keys(by).map(Number)), run = 0; for (var h = +c.first.slice(5, 7); h < e; h++) if (!by[h]) c.holes.push(h);
      while (run < e && by[e - run]) run++; if (last.slice(0, 4) >= Y && run >= 3 && e < lm) c.stop = e + 1; if (c.stop && diff(monthEnd(Y + '-' + p2(e)), c.last) > 15) c.cut = e;      // 석 달 넘게 이어지다 끊긴 채널
      return c;
    }).sort(function (a, b) { return b.known - a.known; });
    // 꾸준하던 채널이 끊긴 달: 그 달 합계는 실제보다 적을 수 있다 (평소 월 매출의 1% 이상이던 채널만)
    var avg = out.ytd.all.known / Math.max(1, M.filter(function (m) { return m.rows.length; }).length); M.forEach(function (m) { m.miss = m.rows.length ? out.ch.filter(function (c) { return c.stop && (m.i >= c.stop || m.i === c.cut) && c.known / (c.m.filter(Boolean).length || 1) >= avg * 0.01; }).map(function (c) { return c.pf + (m.i === c.cut ? '(' + md(c.last) + ' 뒤)' : ''); }).filter(function (x, i, A) { return A.indexOf(x) === i; }) : []; });
    /* 전년 비교: 두 해 모두 그 달을 같은 범위로 갖고 있을 때만. 법인 하나, 달 하나, 날 하나라도 비면 확인 불가이고 누계도 확인 불가다.
     * 행이 없는 날은 매출이 없던 날인지 못 모은 날인지 알 수 없어 갖춘 것으로 보지 않는다. 올해가 부분이면 전년도 같은 날짜까지만 자른다 */
    var pch = group(B.filter(function (r) { return r.d.slice(0, 4) === String(year - 1); }), function (r) { return [r.corp, r.grp, r.pf, r.id].join('|'); });
    var pstop = {}; Object.keys(pch).forEach(function (k) { var q = Object.keys(group(pch[k], function (r) { return +r.d.slice(5, 7); })).map(Number).sort(function (a, b) { return a - b; }); if (q.length >= 3) for (var i = q[0] + 1; i <= 12; i++) if (q.indexOf(i) < 0) (pstop[pch[k][0].corp + '|' + i] = pstop[pch[k][0].corp + '|' + i] || []).push(pch[k][0].pf); });
    var one = function (k, i) {
      var c = M[i][k], p = P[i][k], nm = k === 'sel' ? SEL : GEN; if (lost.length) return { why: '원장에 날짜 없는 행이 있음' };
      if (!c.n || c.amt == null) return { why: '올해 ' + nm + ' 자료가 없거나 금액이 빔' }; if (c.blank) return { why: '올해 ' + nm + ' 행이 없는 날 ' + c.blank + '일' };
      if (!p.n) return { why: '전년 ' + nm + ' 자료 없음' }; if (p.amt == null) return { why: '전년 ' + nm + ' 금액이 빔' }; if (p.st !== '전체' || P[i].gap.length) return { why: '전년 ' + nm + ' 자료가 일부 날짜만 있음' };
      var gone1 = (pstop[nm + '|' + (i + 1)] || []).concat(out.ch.filter(function (x) { return x.corp === nm && x.stop && i + 1 >= x.stop; }).map(function (x) { return x.pf; })); if (gone1.length) return { why: gone1.filter(function (x, n, A) { return A.indexOf(x) === n; }).join('·') + ' 기록이 끊긴 달' };
      var to = c.to.slice(4), lim = c.st === '부분' ? (year - 1) + to : P[i].to; return { v: sum(P[i].rows.filter(function (r) { return r.corp === nm && r.d <= lim; }), function (r) { return r.amt; }) };
    };
    var lmAll = cur ? +last.slice(5, 7) : 12; M.forEach(function (m) { m.prev = {}; m.prevWhy = {}; }); out.prevWhy = {};
    ['sel', 'gen'].forEach(function (k) { M.forEach(function (m, i) { var q = i < lmAll ? one(k, i) : { why: '수집 전' }; m.prev[k] = q.v == null ? null : q.v; m.prevWhy[k] = q.why || ''; }); });
    M.forEach(function (m, i) { var u = m.sel.n || P[i].sel.n, v = m.gen.n || P[i].gen.n, et = m.etc.n || P[i].etc.n, w = et ? '법인을 모르는 행이 있음' : u && m.prev.sel == null ? m.prevWhy.sel : v && m.prev.gen == null ? m.prevWhy.gen : u || v ? '' : '자료 없음'; if (!w && u && v && m.sel.to !== m.gen.to) w = '법인마다 마지막 날짜가 다름'; m.prevWhy.all = w; m.prev.all = w ? null : (m.prev.sel || 0) + (m.prev.gen || 0); });
    ['sel', 'gen', 'all'].forEach(function (k) { var Q = M.slice(0, lmAll), b = Q.filter(function (m) { return m.prev[k] == null; })[0]; out.prev[k] = no || !Q.length || b || out.ytd[k].amt == null ? null : sum(Q, function (m) { return m.prev[k]; }); out.prevWhy[k] = b ? b.i + '월: ' + b.prevWhy[k] : ''; });
    /* 연간 손익: 원가와 정산액이 모두 있는 매출만. 나머지는 이유별로 나눠 매출액으로만 보여준다 */
    var plOf = function (Q) { var p = pnl(Q), amt = function (f) { return sum(Q.filter(function (r) { return r.amt != null && !canProfit(r) && f(r); }), function (r) { return r.amt; }); }; return { n: Q.length, sales: Q.length ? p.sales : null, known: p.knownSales, cover: p.cover, cost: p.cost, profit: p.profit, noCost: amt(function (r) { return r.cost == null; }), part: amt(function (r) { return r.cost != null && r.part; }), noSettle: amt(function (r) { return r.cost != null && !r.part && r.settle == null; }), noAmt: p.noAmt }; };
    out.pl = {}; ['sel', 'gen', 'all'].forEach(function (k) { var f = function (r) { return k === 'all' || r.corp === (k === 'sel' ? SEL : GEN); }; out.pl[k] = { m: M.map(function (m) { return plOf(m.rows.filter(f)); }), ytd: plOf(X.filter(f)) }; });
    /* 정산 세 단계를 지급월로: 예정(플랫폼이 알려준 지급 예정) · 확정(플랫폼 지급완료) · 실입금(통장에서 확인). 확정과 실입금은 같은 돈의 다른 단계라 더하지 않는다 */
    out.cash = S ? M.map(function (m) { var o = { ym: m.ym }; [['sel', SEL], ['gen', GEN]].forEach(function (k) { var Q = S.rows.filter(function (s) { return !s.ar && s.corp === k[1] && s.d.slice(0, 7) === m.ym; }), f = function (Z, key) { return !Z.length ? null : Z.some(function (s) { return s[key] == null; }) ? null : sum(Z, function (s) { return s[key]; }); }, paid = Q.filter(function (s) { return s.paid; }), plan = Q.filter(function (s) { return !s.paid; }), done = Q.filter(function (s) { return s.done; }); o[k[0]] = { n: Q.length, plan: f(plan, 'amt'), fixed: f(paid, 'amt'), cash: f(done, 'bank'), wait: Q.filter(function (s) { return !s.done && s.d <= today; }).length, noAmt: Q.filter(function (s) { return s.amt == null; }).length }; }); return o; }).filter(function (o) { return o.sel.n || o.gen.n; }) : [];
    out.cashNoDate = S ? S.rows.filter(function (s) { return !s.ar && !s.d; }).map(function (s) { return { corp: s.corp, ch: s.ch, amt: s.amt }; }) : [];
    out.kb = no ? [] : [].concat.apply([], M.filter(function (m) { return m.rows.length; }).slice(-2).map(function (m) { return [SEL, GEN].map(function (c) { return kreamBasis(T, m.ym, c); }); }));
    out.basis = BASIS.map(function (b) { var Z = X.filter(function (r) { return basisOf(r) === b; }); return { name: b, sel: cell(Z.filter(function (r) { return r.corp === SEL; })), gen: cell(Z.filter(function (r) { return r.corp === GEN; })), all: cell(Z) }; }).filter(function (b) { return b.all.n; });
    // 겹쳐 적힌 행: 세금계산서는 승인번호, 나머지는 날짜·법인·채널·계정·금액·건수가 모두 같을 때. 지우지 않고 알린다
    var dk = group(X, function (r) { var v = /도소매|공동구매/.test(r.grp) ? invoice(r.note) : null; return v ? v.no : /도소매|공동구매/.test(r.grp) ? 'row' + r.row : [unit(r), r.amt, r.cnt].join('|'); });
    out.dup = Object.keys(dk).filter(function (k) { return dk[k].length > 1; }).map(function (k) { var r = dk[k][0]; return { d: r.d, corp: r.corp, pf: r.pf, amt: sum(dk[k].slice(1), function (x) { return x.amt; }), rows: dk[k].map(function (x) { return x.row; }) }; });
    // 리셀 원본 대사(합산 안 함)
    var yms = M.filter(function (m) { return m.st !== '수집 전'; }).map(function (m) { return m.ym; }); out.resell = no ? [] : resellGap(T, L, yms);
    M.forEach(function (m) {
      m.fix = { sel: 0, gen: 0, n: 0, to: '' }; m.unk = { sel: 0, gen: 0, n: 0, dark: 0 };
      out.resell.filter(function (z) { return z.ym === m.ym && z.pf === '크림'; }).forEach(function (z) { var k = z.corp === SEL ? 'sel' : 'gen'; var q = sureGap(z), more; if (q && Math.abs(q.gap) >= 1) { m.fix[k] += q.gap; m.fix.n++; m.fix.to = !m.fix.to || q.to < m.fix.to ? q.to : m.fix.to; } if (z.gap != null) return; if (z.undated) { m.unk.lost = (m.unk.lost || 0) + z.undated.n; m.unk.lostAmt = (m.unk.lostAmt || 0) + z.undated.amt; } if (z.src != null && z.book != null) { more = z.src - z.book - (q ? q.gap : 0); if (Math.abs(more) >= 1) { m.unk[k] += more; m.unk.n++; } } else m.unk.dark++; });
    });
    // 포이즌 보관 탭: 원장의 이전 버전이라 더하지 않는다
    var old = {}; objs(T, 'pzOld').forEach(function (r) { var d = sdate(r['날짜']), v = nul(r['매출액']); if (d.slice(0, 4) !== Y || r['법인'] !== GEN) return; var k = d.slice(0, 7); old[k] = old[k] === null || v == null ? null : (old[k] || 0) + v; });
    out.old = Object.keys(old).sort().map(function (k) { var Z = X.filter(function (r) { return r.grp === '리셀' && r.corp === GEN && r.pf.indexOf('포이즌') >= 0 && r.d.slice(0, 7) === k; }); return { ym: k, old: old[k], book: cell(Z).amt }; });
    out.closing = closings(T, X, old, { sel: ends.sel, gen: ends.gen, lost: lost, gap: M.reduce(function (g, m) { g[m.ym] = m.rows.some(function (r) { return r.grp === '사방넷'; }) ? m.gap : []; return g; }, {}) }); return out;
  }
  /* 월마감이력 ↔ 지금 원장. 차이를 「근거가 있는 원인」과 「원인 확인 불가」로 나눈다. 둘을 더하면 항상 전체 차이와 같다 */
  function closings(T, X, old, W) {
    /* 원장이 그 달을 다 담고 있다고 말할 수 없으면 차이를 확정하지 않는다(우연히 같은 금액이어도 「일치」가 아니다). 0원으로 적힌 행이 있으면 실제 0원 */
    var short = function (c, Z, ym, k) {
      var mine = Z.filter(function (r) { return r.corp === c; }), un = Z.filter(function (r) { return r.corp !== SEL && r.corp !== GEN; }).length, lo = W.lost.filter(function (r) { return r.corp === c || (r.corp !== SEL && r.corp !== GEN); }).length, nb = mine.filter(function (r) { return r.amt == null; }).length, w = [];
      if (!mine.length) w.push('원장에 이 달 행이 없음'); else if (W[k] < monthEnd(ym)) w.push('원장이 ' + md(W[k]) + '까지만 있음'); if (nb) w.push('금액이 빈 행 ' + nb + '개'); if (un) w.push('법인을 모르는 행 ' + un + '개'); if (lo) w.push('날짜 없는 행 ' + lo + '개'); return w;
    };
    return objs(T, 'closing').map(function (c) {
      var ym = String(c['월'] || '').trim(), Z = X.filter(function (r) { return r.d.slice(0, 7) === ym; }); if (!Z.length) return null;
      var J = null; try { J = JSON.parse(c['쇼핑몰'] || ''); } catch (e) {} var at = ymd(c['기록']), o = { ym: ym, at: at, note: String(c['기록'] || ''), malls: [], why: [] }, F = { sel: 0, gen: 0 }, fm = {}, gapDays = (W.gap[ym] || []).length;
      var put = function (k, mall, amt, name) { if (!amt) return; F[k] += amt; fm[mall] = (fm[mall] || 0) + amt; o.why.push({ corp: k === 'sel' ? SEL : GEN, mall: mall, amt: amt, name: name }); }, S = function (f) { var Q = Z.filter(f); return Q.some(function (r) { return r.amt == null; }) ? null : sum(Q, function (r) { return r.amt; }); };
      if (J) {
        var pz = S(function (r) { return r.corp === GEN && r.grp === '리셀' && r.pf.indexOf('포이즌') >= 0; }); if (J['포이즌'] != null && old[ym] != null && J['포이즌'] === old[ym] && pz != null) put('gen', '포이즌', pz - old[ym], '마감 때는 보관 탭의 이전 포이즌 값, 그 뒤 원장을 다시 적음');
        var add1 = Z.filter(function (r) { return /사방넷 미수집분/.test(r.note) && J[r.pf] == null; }); group(add1, function (r) { return r.pf; }); add1.forEach(function (r) { if (r.amt != null) put(r.corp === SEL ? 'sel' : 'gen', r.pf, r.amt, '마감에 없던 사방넷 미수집분을 원장에 추가'); });
        Z.filter(function (r) { var v = /도소매|공동구매/.test(r.grp) ? invoice(r.note) : null; return v && at && v.at > at && r.amt != null; }).forEach(function (r) { put(r.corp === SEL ? 'sel' : 'gen', r.grp, r.amt, '마감 뒤 발행된 세금계산서'); });
      }
      [['sel', SEL], ['gen', GEN]].forEach(function (k) { var a = nul(c[k[1]]), ms = short(k[1], Z, ym, k[0]), b = Z.some(function (r) { return r.corp === k[1]; }) ? S(function (r) { return r.corp === k[1]; }) : null, no = a == null || b == null || ms.length > 0; if (gapDays) o.gap = gapDays; o[k[0]] = { close: a, book: b, diff: no ? null : b - a, fix: F[k[0]], unk: no ? null : b - a - F[k[0]], miss: ms }; });
      if (J) { var by = group(Z, mallKey); Object.keys(Object.assign({}, J, by)).forEach(function (k) { if ((by[k] || []).some(function (r) { return r.amt == null; })) { o.malls.push({ mall: k, amt: null }); return; } var b = by[k] ? sum(by[k], function (r) { return r.amt; }) : 0, u = b - (Number(J[k]) || 0) - (fm[k] || 0); if (Math.abs(u) >= 1) o.malls.push({ mall: k, amt: u }); }); } else o.noMall = true;
      return o;
    }).filter(Boolean);
  }
  function syncAt(T) {
    var o = {}; objs(T, 'config').forEach(function (r) { o[r['키']] = r['값']; });
    return o;
  }

  /* ---------- 정산: 예정 / 확정 / 실입금을 따로 ---------- */
  /* 채널 정규 이름표: [정규 이름, 정산일정·장부에서 쓰는 이름, 통장 적요에 찍히는 이름]. 이름이 비슷해도 표에서 다른 줄이면 다른 채널이다.
   * 「카카오」처럼 어느 채널인지 모르는 이름은 일부러 넣지 않는다 → 정규 이름 없음 → 확정하지 않음 */
  var CHANNEL = [
    ['크림', /크림|kream/i, /^(크림|kream)/i], ['포이즌', /포이즌|poizon/i, /poizon|포이즌/i], ['에이블리', /에이블리/, /에이블리/], ['퀸잇', /퀸잇/, /퀸잇/], ['롯데온', /롯데온/, /롯데온/],
    ['쿠팡 로켓그로스', /로켓그로스/, /쿠팡풀필먼트/], ['쿠팡', /쿠팡(?!.*(로켓그로스|풀필먼트))/, /쿠팡(?!풀필먼트)/], ['스마트스토어', /스마트스토어|네이버/, /스마트스토어|네이버페이/], ['크로켓', /크로켓/, /크로켓/],
    ['옥션', /옥션/, /옥션/], ['지마켓', /지마켓|g마켓/i, /지마켓|g마켓/i], ['카카오톡스토어', /카카오톡\s*스토어|톡스토어/, /카카오톡스토어|톡스토어/], ['지그재그', /지그재그|카카오스타일/, /지그재그|카카오스타일/],
    ['토스쇼핑', /토스쇼핑/, /토스쇼핑/], ['떠리몰', /떠리몰/, /떠리몰/], ['T deal', /t ?deal|티딜/i, /t ?deal|티딜/i]];
  /* 표에서 정확히 한 줄에만 걸릴 때 그 이름, 아니면 빈칸 */
  function channel(v, k) { var t = String(v || ''), H = CHANNEL.filter(function (c) { return c[k || 1].test(t); }); return H.length === 1 ? H[0][0] : ''; }
  var PLATFORM = /크림|포이즌|에이블리|퀸잇|롯데온|쿠팡|스마트스토어|네이버|크로켓|옥션|지마켓|카카오|지그재그|떠리몰|T ?deal|토스|댄블|브랜디|하프클럽|패션플러스|룩핀|셀러허브|머스트잇|쇼핑엔티|SK스토아|GS ?shop|홈&쇼핑|알파쇼핑|11번가/i;   // 이 목록에 없는 이름은 거래처로 본다
  var FEE_MAX = 1000;                                    // 이체 수수료로 볼 수 있는 최대 차이(입금이 더 적을 때만)
  function coreName(v) { return String(v || '').replace(/\(주\)|㈜|주식회사|유한회사|\s/g, '').toLowerCase(); }
  function bank(T, today) {
    /* 거래 하나를 가리키는 것은 「거래번호 + 법인 + 통장」 세 칸이다. 하나라도 다르면 다른 거래라 모두 남긴다.
     *  · 같은 번호가 여러 거래에 쓰이면 세 칸을 그대로 담은 이름으로 바꿔 부른다. 이 이름은 항상 [ 로 시작하고, [ 로 시작하는 원래 번호도 똑같이 감싸므로 서로 겹칠 수 없다
     *  · 같은 번호 가운데 통장이나 법인이 빈 줄이 있으면 같은 거래인지 알 수 없다 → 지우지 않고 모두 「확인 필요」 */
    var by = new Map(), use = new Map(), out = [], lost = 0, tx = function (v) { return String(v == null ? '' : v).trim(); }, R = objs(T, 'bank').map(function (r) {
      var x = nul(r['입금']), y = nul(r['출금']), b = { raw: tx(r['ID']), id: '', corp: tx(r['법인']), acc: tx(r['통장']), d: ymd(r['일자']), in: x || 0, out: y || 0, memo: tx(r['적요']), mark: tx(r['매칭']), row: r._row };
      if ((tx(r['입금']) && x == null) || (tx(r['출금']) && y == null)) b.clash = b.unread = 1;      // 숫자로 읽히지 않는 금액은 0원이 아니다
      if (!b.d) lost++; return b;
    }).filter(function (b) { return b.d; });
    R.forEach(function (b) { if (!b.raw) return; var z = use.get(b.raw); if (!z) use.set(b.raw, z = { n: 0, who: new Set(), no: 0 }); z.n++; z.who.add(JSON.stringify([b.corp, b.acc])); if (!b.acc || !b.corp) z.no++; });
    R.forEach(function (b) {
      var z = b.raw && use.get(b.raw), un = z && z.no && z.n > 1; b.id = !b.raw ? '' : un || z.who.size > 1 || b.raw.charAt(0) === '[' ? JSON.stringify([b.raw, b.corp, b.acc].concat(un ? [b.row] : [])) : b.raw; if (un) b.clash = b.vague = 1;
      var o = b.id && by.get(b.id); if (o) { if (o.d !== b.d || o.in !== b.in || o.out !== b.out || b.unread) o.clash = 1; if (b.mark && b.mark !== o.mark) { if (o.mark) o.marks = (o.marks || [o.mark]).concat(b.mark); else o.mark = b.mark; } return; }      // 세 칸이 모두 같은데 내용이 다르면 어느 쪽도 근거로 쓰지 않는다
      if (b.id) by.set(b.id, b); out.push(b);
    });
    var ahead = today ? out.filter(function (b) { return b.d > today; }) : []; if (ahead.length) out = out.filter(function (b) { return b.d <= today; });
    var ds = out.map(function (b) { return b.d; }).sort(); return { rows: out, ahead: ahead, from: ds[0] || '', to: ds[ds.length - 1] || '', lost: lost };
  }
  /* 정산 ↔ 통장. 거래번호는 입금 한 건의 번호일 뿐, 어느 정산의 돈인지 알려주지 않는다.
   * 그래서 이름·금액·날짜가 다 맞아도 「입금 후보」까지만이고, 둘을 잇는 근거가 있을 때만 「입금 확인」이다
   *  ① 통장내역 「매칭」 칸에 이 정산의 키가 적혀 있음  ② 대표가 화면에서 직접 고름 (#m|키 = 거래번호)
   *  ③ 정산일정 비고에 「M/D 입금 확인」이라고 적혀 있고 그 날짜·이름·금액이 맞는 입금이 하나뿐 */
  function match(L, B, links, today) {
    var S = L.filter(function (s) { return s.corp === SEL && s.d && s.amt > 0; }), byKey = {}, E = [], used = {}; byKey = Object.create(null);
    L.forEach(function (s) { byKey[s.key] = s; });
    var set = function (s, b, how) { s.bank = b.in; s.bankD = b.d; s.bankId = b.id; s.how = how; b.used = 1; };
    var noteDay = function (s) { var m = s.note.match(/(\d{1,2})\/(\d{1,2})\s*입금\s*확인/); return m ? p2(m[1]) + '-' + p2(m[2]) : ''; };
    /* 먼저 「이 정산 = 이 입금」이라는 주장을 모두 모은다. 한 정산에 서로 다른 입금이, 또는 한 입금에 서로 다른 정산이 붙어 있으면 먼저 읽힌 쪽을 고르지 않고 양쪽 다 확정하지 않는다 */
    var claim = [], refOf = function (id) { return B.rows.concat(B.ahead).filter(function (x) { return x.id && x.id === id; })[0]; };
    B.rows.concat(B.ahead).forEach(function (b) { if (b.in > 0) (b.marks || [b.mark]).filter(Boolean).forEach(function (m) { claim.push({ s: byKey[m] || { key: m }, b: b }); }); });      // 매칭 칸의 번호가 정산일정에 없어도 「다른 정산의 돈」이라는 기록이므로 충돌로 본다
    Object.keys(links || {}).forEach(function (k) { var s = k.indexOf('#m|') === 0 && links[k] && links[k].ref ? byKey[k.slice(3)] : null, b = s && s.corp === SEL && refOf(links[k].ref); if (b) claim.push({ s: s, b: b }); });
    S.forEach(function (s) { var n = noteDay(s); if (n && claim.some(function (x) { return x.s === s && x.b.d.slice(5) !== n; })) { s.maybe = s.fight = '정산일정 비고에 적힌 입금일과 연결된 입금 날짜가 다름'; s.broken = 1; } });
    claim.forEach(function (x) { x.b.owner = x.s; if (x.b.clash && !x.s.fight) { x.s.maybe = x.b.unread ? '연결된 입금의 금액을 숫자로 읽지 못함' : x.b.vague ? '같은 거래번호에 통장이나 법인이 빠진 줄이 있어 같은 입금인지 모름' : '같은 거래번호에 내용이 다른 입금이 있음'; x.s.broken = 1; } });
    claim.forEach(function (x) { claim.forEach(function (y) { if (x === y) return; if (x.s === y.s && x.b !== y.b) x.s.fight = '이 정산에 서로 다른 입금이 연결돼 있음. 하나만 남겨 주세요'; if (x.b === y.b && x.s !== y.s) x.s.fight = '같은 입금이 다른 정산에도 연결돼 있음. 하나만 남겨 주세요'; }); });
    claim.forEach(function (x) { if (x.s.fight) { x.s.maybe = x.s.fight; x.s.broken = 1; } });
    // 기준일보다 뒤 날짜로 적힌 입금은 아직 들어온 돈이 아니다. 연결·매칭이 돼 있어도 확정하지 않는다
    B.ahead.forEach(function (b) { var s = byKey[b.mark]; if (s && b.in > 0) { if (!s.fight) s.maybe = '연결된 입금 날짜(' + b.d + ')가 아직 오지 않음'; s.broken = 1; } });
    B.rows.forEach(function (b) { if (!b.mark || !(b.in > 0)) return; var s = byKey[b.mark]; if (s && s.broken) return; if (!s || s.corp !== b.corp || s.clash || b.clash || s.bank || s.amt == null) return; if (b.in > s.amt || s.amt - b.in > FEE_MAX) { s.maybe = '통장에 매칭된 입금과 금액이 다름'; return; } set(s, b, '통장내역 매칭 칸'); });
    Object.keys(links || {}).filter(function (k) { return k.indexOf('#m|') === 0 && links[k] && links[k].ref; }).forEach(function (k) {
      var s = byKey[k.slice(3)], o = links[k], v = String(o.title || '').split('|'); if (!s || s.corp !== SEL) return; s.linked = o.ref; if (s.bank || s.fight || s.broken) return; if (B.ahead.some(function (x) { return x.id === o.ref; })) { s.maybe = '연결된 입금 날짜가 아직 오지 않음'; s.broken = 1; return; }
      var b = B.rows.filter(function (x) { return x.id === o.ref; })[0];
      if (!b || b.clash || b.used || b.corp !== s.corp || b.d !== v[0] || String(b.in) !== v[1] || String(s.amt) !== v[2] || o.menu !== b.acc || o.owner !== s.ch || s.clash) { s.maybe = '직접 고른 입금이 그 뒤 바뀌었거나 없어져 다시 골라야 함'; s.broken = 1; return; }
      set(s, b, '직접 확인');
    });
    S = S.filter(function (s) { return !s.bank; });
    S.forEach(function (s) {
      var c = s.ar ? '' : channel(s.ch, 1), nm = coreName(s.who);
      B.rows.filter(function (b) { return b.in > 0 && b.corp === SEL && !b.used && !b.mark; }).forEach(function (b) {
        if (b.d < add(s.d, -1) || b.d > add(biz(s.d), 5)) return; var gap = s.amt - b.in, m = channel(b.memo, 2), named = s.ar ? nm.length >= 2 && coreName(b.memo).indexOf(nm) >= 0 : !!c && c === m, other = !named && (s.ar ? !!m : !!m && !!c);
        if (named && gap === 0) E.push({ s: s, b: b, k: 0 }); else if (named && c && gap > 0 && gap <= FEE_MAX) E.push({ s: s, b: b, k: 1 }); else if (!named && gap === 0) E.push({ s: s, b: b, k: 2, other: other ? m : '' });
      });
    });
    S.forEach(function (s) {
      var X = E.filter(function (e) { return e.s === s; }).sort(function (x, y) { return x.k - y.k; }), top = X.filter(function (e) { return e.k === 0; }), one = top.length === 1 && E.filter(function (e) { return e.k === 0 && e.b === top[0].b; }).length === 1 && !s.clash && !top[0].b.clash;
      var note = noteDay(s); if (one && note && s.st === '지급완료' && !s.broken && !(top[0].b.owner && top[0].b.owner !== s) && top[0].b.d.slice(5) === note) { set(s, top[0].b, '정산일정 비고'); return; }
      if (!X.length) return; s.cand = X.slice(0, 5).map(function (e) { return { id: e.b.id, acc: e.b.acc, d: e.b.d, amt: e.b.in, memo: e.b.memo, ok: !!e.b.id && !e.b.clash }; }); if (s.maybe) return;
      var e = X[0]; s.strong = one && !!top[0].b.id; s.fee = e.k === 1 ? 1 : 0;
      s.maybe = s.clash || (e.b.clash ? '같은 거래번호에 내용이 다른 입금이 있음' : !e.b.id ? '통장 거래번호가 없음' : s.strong ? '이름·금액·날짜가 맞는 입금이 하나 있음. 이 정산의 돈이 맞는지 골라 주세요' : e.k === 0 ? '금액이 같은 입금·정산이 여러 건이라 어느 것인지 정하지 못함' : e.k === 1 ? '수수료를 뺀 입금으로 보임 (차이 ' + won(s.amt - e.b.in) + '원)' : e.other ? '금액은 같지만 다른 채널(' + e.other + ') 이름의 입금임' : '금액은 같지만 입금자 이름이 다름');
    });
  }
  /* 대표가 고른 연결을 저장 기록에 넣고 뺀다. 고를 때의 날짜·금액·통장(menu 칸)·정산 채널(owner 칸)을 함께 적어, 나중에 어느 쪽이든 바뀌면 자동으로 풀린다 */
  function link(store, s, id, when) { var st = JSON.parse(JSON.stringify(store || {})), k = '#m|' + s.key, c = (s.cand || []).filter(function (x) { return x.id === id && x.ok; })[0]; if (!id) { delete st[k]; return st; } if (!c || s.amt == null) return st; st[k] = { ref: id, title: [c.d, c.amt, s.amt].join('|'), menu: c.acc, owner: s.ch, first: when }; return st; }
  function settlements(T, today, links) {
    var B = bank(T, today), seen = Object.create(null), dup = 0, L = [];
    objs(T, 'settle').forEach(function (r) {
      var ch = String(r['채널'] || ''), note = String(r['비고'] || ''), ar = !PLATFORM.test(ch);
      var s = { key: r['키'] || [r['법인'], ch, r['지급일'] || '미정', r['대상시작'] || ''].join('|'), corp: r['법인'], ch: ch, who: ar && /^공동구매$|^도소매$/.test(ch) ? note.split('·')[0].trim() : ch, d: ymd(r['지급일']), amt: nul(r['정산금액']), st: r['상태'], note: note, at: r['수집일시'], from: ymd(r['대상시작']), to: ymd(r['대상종료']), ar: ar, row: r._row }, o = seen[s.key];
      if (o) { if (['corp', 'ch', 'd', 'amt', 'st', 'from', 'to'].every(function (k) { return o[k] === s[k]; })) { dup++; return; } o.clash = s.clash = '정산 번호가 같은데 내용이 다른 줄이 있음'; s.key += '#' + s.row; } else seen[s.key] = s;
      L.push(s);
    });
    // 같은 법인·채널의 대상기간이 겹치면 같은 돈을 두 번 적었을 수 있다
    L.forEach(function (s, i) { if (!s.ar && s.from && s.to) L.slice(i + 1).forEach(function (o) { if (o.corp === s.corp && o.ch === s.ch && o.from && o.to && o.from <= s.to && o.to >= s.from) s.clash = o.clash = s.clash || '대상기간이 겹치는 정산이 있음'; }); });
    match(L, B, links, today);
    L.forEach(function (s) {
      var end = s.d && add(biz(s.d), 2); if (s.clash && !s.maybe) s.maybe = s.clash;          // 이 날짜(end)까지 통장자료가 있어야 「미확인」이라 말할 수 있다
      s.cash = s.corp !== SEL ? '권한 없음' : s.amt == null ? '금액 미등록' : s.bank ? '입금 확인' : !s.d ? '날짜 미정' : s.strong && !s.clash && !s.broken ? '입금 후보' : s.maybe ? '확인 필요' : s.d > today ? '지급 전' : (!B.from || s.d < B.from || B.to < end) ? '통장자료 없음' : '입금 미확인';
      s.done = s.cash === '입금 확인'; s.paid = s.st === '지급완료' && !(s.d > today); if (s.st === '지급완료' && s.d > today && !s.maybe) s.maybe = '지급일이 아직 안 왔는데 지급완료로 적혀 있음';      // 지급일이 아직 안 왔으면 지급완료라고 적혀 있어도 확정으로 세지 않는다
      s.late = !s.paid && !!s.d && biz(s.d) < today && !s.done;
      s.future = !s.paid && !s.done && !s.late;
    });
    return { rows: L, bank: B, dup: dup };
  }
  /* 거래처 미수금: 세금계산서 한 장 = 한 줄. 남은 돈 = 발행액 − 통장에서 확인된 분할입금.
   *  분할입금은 「거래처 + 발행일(대상시작)」이 맞는 계산서에만 뺀다. 계산서를 하나로 정할 수 없으면 빼지 않고 확인 필요로 둔다 */
  function receivables(L, S, today) {
    var I = L.filter(function (r) { return /도소매|공동구매/.test(r.grp) && !r.paid && (r.settle == null || r.settle > 0); }).map(function (r) { var nm = String(r.shop).trim(); return { id: [r.corp, nm, r.d, r.row].join('|'), corp: r.corp, name: nm, core: coreName(nm), issued: r.d, due: r.pay, amt: r.settle, row: r.row, plan: [], got: 0, said: 0, loose: 0, why: '' }; });
    S.rows.filter(function (s) { return s.ar; }).forEach(function (s) {
      var c = coreName(s.who).replace(/\d+차$/, ''), M = I.filter(function (v) { return v.core && v.core === c && v.corp === s.corp; }), X = s.from ? M.filter(function (v) { return v.issued === s.from; }) : M;
      if (X.length !== 1) { M.forEach(function (v) { if (s.from && !X.length ? false : true) v.why = '같은 거래처 계산서가 여러 장이라 입금을 나눠 붙이지 못함'; }); return; }
      var v = X[0]; if (s.done) v.got += s.bank; else if (s.paid) v.said += s.amt || 0; else v.plan.push({ d: s.d, amt: s.amt, st: s.st });
    });
    S.bank.rows.forEach(function (b) { if (b.used || !(b.in > 0)) return; var m = coreName(b.memo); I.filter(function (v) { return v.core.length >= 2 && v.corp === b.corp && b.d >= v.issued && m.indexOf(v.core) >= 0; }).forEach(function (v) { if (b.clash) v.vague = 1; else v.loose += b.in; }); });      // 같은 입금인지 모르는 줄은 금액에 더하지 않는다
    return I.map(function (v) {
      v.bal = v.amt == null ? null : v.amt - v.got; v.planSum = sum(v.plan, function (p) { return p.amt; }); v.late = !!v.due && v.due < today && v.bal !== 0;
      if (!v.why) v.why = v.bal != null && v.bal < 0 ? '입금이 발행액보다 많음' : v.bal === 0 ? '입금은 모두 확인, 장부에 입금확인(Y) 없음' : v.loose ? '통장에 아직 연결 못 한 입금 ' + won(v.loose) + '원' : v.vague ? '거래번호가 겹치고 통장 이름이 빠져 같은 입금인지 모르는 줄이 있음' : v.said ? '입금됐다고 적힌 ' + won(v.said) + '원은 통장 확인 전' : ''; return v;
    });
  }
  /* 실제 정산자료가 아직 없는 판매분의 앞으로 들어올 금액(추정). 매출 한 행은 아래 칸 가운데 정확히 하나에 들어간다
   *  covered: 금액이 적힌 정산이 그 판매 기간을 덮음(정산일정 합계에 이미 있음) · rows: 합계에 넣는 추정
   *  check: 정산 줄은 있는데 금액 미등록·법인 불명·충돌·상태 불명 → 합계에 넣지 않고 확인 필요 · hole: 매출 쪽 정산액·입금예정일이 없음 · past: 예정일이 최근 30일 안에 지남 · old: 그보다 오래됨 */
  function estFuture(T, L, S, today, corp) {
    var KNOWN = /^(예정|예상|지급완료|지급일 미정|보류)$/, out = { covered: [], rows: [], check: [], hole: [], past: [], old: [] };
    var why = function (s) { return s.corp !== GEN && s.corp !== SEL ? '정산일정에 법인이 없음' : s.amt == null ? '정산일정에 금액이 없음' : s.clash ? s.clash : !KNOWN.test(String(s.st || '').trim()) ? '정산일정 상태를 알 수 없음' : ''; };
    var same = function (s, r) { var a = channel(s.ch, 1), b = channel(r.pf, 1); return s.ch === r.pf || (!!a && a === b); };
    var X = L.filter(function (r) { return inCorp(r, corp) && !r.paid && !/도소매|공동구매|리셀/.test(r.grp) && r.amt !== 0; });
    X.forEach(function (r) {
      var H = S.rows.filter(function (s) { return !s.ar && same(s, r) && s.from && s.to && r.d >= s.from && r.d <= s.to && (s.corp === r.corp || (s.corp !== GEN && s.corp !== SEL)); }), w = H.map(why).filter(Boolean)[0];
      if (w) out.check.push(Object.assign({}, r, { why: w })); else if (H.length) out.covered.push(r);
      else if (r.settle == null || !r.pay) out[r.d >= add(today, -60) ? 'hole' : 'old'].push(r);
      else out[r.pay >= today ? 'rows' : r.pay >= add(today, -30) ? 'past' : 'old'].push(r);
    });
    var R = resell(T); [GEN, SEL].filter(function (c) { return inCorp({ corp: c }, corp); }).forEach(function (c) {
      var mine = function (ch) { return S.rows.filter(function (s) { return channel(s.ch, 1) === ch && (s.corp === c || (s.corp !== GEN && s.corp !== SEL)); }); }, item = function (x, d, pay) { return { corp: c, pf: x.pf, d: d, amt: x.amt, settle: x.pay, pay: pay, no: x.no }; }, pz = mine('포이즌'), kr = mine('크림');
      // 포이즌: 정산은 거래성공일 기준이다. 거래성공일과 수집 기간 기록이 둘 다 있을 때만 「정산에 들었다/안 들었다」를 말한다. 주문일로 짐작하지 않는다
      var rg = rangeOf(T, c, '포이즌'), last = pz.filter(function (s) { return !why(s); }).map(function (s) { return s.to; }).sort().pop() || '';
      R.poizon.filter(function (x) { return x.corp === c && isSale(x); }).forEach(function (x) {
        var it = item(x, x.ok || x.od, ''), H = x.ok ? pz.filter(function (s) { return s.from && s.to && x.ok >= s.from && x.ok <= s.to; }) : [], w = H.map(why).filter(Boolean)[0];
        if (!x.ok && x.od && x.od < add(today, -45)) out.old.push(it);
        else if (!x.ok) out.check.push(Object.assign(it, { why: !x.od ? '포이즌 거래성공일·주문일이 모두 없음' : x.od > last ? '포이즌 거래성공일이 없음(주문은 마지막 정산 기간 뒤)' : '포이즌 거래성공일이 없어 이미 받은 정산에 들었는지 모름' }));
        else if (!rg || rg.by !== '거래성공일' || x.ok < rg.from || x.ok > rg.to) out.check.push(Object.assign(it, { why: !rg ? '포이즌 수집 기간 기록이 없어 정산과 맞춰볼 수 없음' : rg.by !== '거래성공일' ? '포이즌 수집 기간이 ' + byWhy(rg.by) + ' 정산과 맞춰볼 수 없음' : '포이즌 수집 기간 밖이라 정산과 맞춰볼 수 없음' }));
        else if (w) out.check.push(Object.assign(it, { why: w })); else if (!H.length && last && x.ok <= last) out.check.push(Object.assign(it, { why: '뒤 기간 정산은 있는데 이 거래성공일의 정산이 없음' })); else if (x.pay == null) out.hole.push(it); else out[H.length ? 'covered' : 'rows'].push(it);
      });
      // 크림: 지급예정일이 같은 정산 줄과 맞춘다
      R.kream.filter(function (x) { return x.corp === c && x.st === '정산 대기'; }).forEach(function (x) {
        var it = item(x, x.sd, x.pd), H = kr.filter(function (s) { return x.pd ? s.d === x.pd : !s.d; }), w = H.map(why).filter(Boolean)[0];
        if (w) out.check.push(Object.assign(it, { why: w })); else if (H.length) out.covered.push(it); else if (x.pay == null) out.hole.push(it); else out.rows.push(it);
      });
    });
    var amt = function (Y, k) { return sum(Y, function (r) { return r[k]; }); };
    return Object.assign(out, { amt: amt(out.rows, 'settle'), pastAmt: amt(out.past, 'settle'), holeSales: amt(out.hole, 'amt'), checkAmt: amt(out.check, 'settle'), checkSales: amt(out.check, 'amt') });
  }

  /* ---------- 공동구매 ---------- */
  function gongu(T, today) {
    var G = objs(T, 'events').map(function (r) {
      var ym = String(r['년/월']).trim(), m = String(r['시작일-종료일']).replace(/\s/g, '').match(/^(\d{2})(\d{2})-(?:(\d{2})(\d{2}))?$/), title = String(r['셀러명(벤더사명)제품명(업체명)'] || '').replace(/\s+/g, ' ').trim();
      if (!title) return null;
      var a = '', b = '';
      if (/^\d{6}$/.test(ym) && m) { var y = +ym.slice(0, 4), mm = +ym.slice(4), sm = +m[1], em = m[3] ? +m[3] : sm, sy = y + (sm - mm > 6 ? -1 : mm - sm > 6 ? 1 : 0); a = sy + '-' + m[1] + '-' + m[2]; b = m[3] ? (sy + (em < sm ? 1 : 0)) + '-' + m[3] + '-' + m[4] : a; }
      var de = '', raw = String(r['시작일-종료일'] || '').trim(); if (a) { de = ymd(a) !== a ? '없는 시작일 ' + a : ymd(b) !== b ? '없는 종료일 ' + b : b < a ? '종료일이 시작일보다 빠름' : diff(b, a) > 180 ? '기간이 180일을 넘음' : ''; if (de) a = b = ''; } else if (raw) de = '날짜를 읽지 못함';      // 없는 날짜·거꾸로 된 기간은 고쳐 짐작하지 않고 일정에서 빼서 따로 알린다
      var q = num(r['수량']), s = plus(r['매출']), ext = q >= 100000 && q > (s || 0), st = String(r['확정구분'] || '').trim(), pm = String(r['정산일'] || '').match(/^(\d{1,2})\/(\d{1,2})$/), pd = '';
      if (pm && b) { pd = b.slice(0, 4) + '-' + p2(pm[1]) + '-' + p2(pm[2]); if (pd < b && diff(b, pd) > 180) pd = (+b.slice(0, 4) + 1) + pd.slice(4); }
      var seller = String(r['셀러명'] || '').trim();
      return { dateErr: de ? de + ' (' + String(r['년/월'] || '').trim() + ' ' + raw + ')' : '', uid: String(r['고유ID'] || '').trim() || a + '~' + title, corp: SEL, ym: ym, a: a, b: b, st: st, kind: r['진행구분'], title: title, seller: seller, sk: seller.replace(/\(.*?\)/g, '').replace(/\s/g, ''), link: /^https?:/.test(r['셀러링크']) ? r['셀러링크'] : '', brand: r['브랜드업체명'], feeT: r['통수수료'], feeS: r['셀러수수료'], sample: String(r['샘플여부'] || '').trim(),
        sales: ext ? q : s, our: nul(r['셀렉트인최종매출']), vendorIn: String(r['거래처입금'] || '').trim(), sellerOut: String(r['셀러입금'] || '').trim(), sellerAmt: nul(r['최종정산액#2']), pay: pd, check: r['내부정산체크'], row: r._row,
        off: /취소|매출x|미진행/.test(st), done: st === '진행완료', ended: !!b && b < today, on: !!a && a <= today && b >= today && !/취소|매출x|미진행/.test(st) };
    }).filter(Boolean), n = {};
    G.forEach(function (g) { (n[g.uid] = n[g.uid] || {})[g.a + g.title] = 1; });
    G.forEach(function (g) { if (Object.keys(n[g.uid]).length > 1) g.uid += '~' + g.a + '~' + g.title; });   // 행을 복사해 고유ID가 겹치면 서로 다른 공구로 본다
    return G;
  }
  function sellers(G, today) {
    var by = group(G.filter(function (g) { return g.sk && !/^(아소부|바크)$/.test(g.sk); }), function (g) { return g.sk; });
    return Object.keys(by).map(function (k) {
      var L = by[k], ok = L.filter(function (g) { return !g.off && g.a; }), past = ok.filter(function (g) { return g.ended && eventState(g.st) === 'ok'; }), sold = past.filter(function (g) { return g.sales > 0; }), next = ok.filter(function (g) { return g.b >= today; }).sort(function (x, y) { return x.a < y.a ? -1 : 1; })[0], last = past.sort(function (x, y) { return x.b < y.b ? 1 : -1; })[0];
      var s = { name: L[0].seller.replace(/\(.*?\)/g, '').trim(), n: past.length, cancel: L.filter(function (g) { return g.off; }).length, sales: sum(sold, function (g) { return g.sales; }), soldN: sold.length, our: sum(past, function (g) { return g.our; }), last: last ? last.b : '', next: next ? next.a : '', link: (L.filter(function (g) { return g.link; })[0] || {}).link || '', brands: Object.keys(group(past, function (g) { return g.brand; })).slice(0, 4).join(' · ') };
      s.wait = ok.filter(function (g) { return g.ended && eventState(g.st) !== 'ok'; }).length; s.owed = L.some(function (g) { return !g.off && g.vendorIn === '입금예정'; }); s.avg = s.soldN ? s.sales / s.soldN : 0; s.idle = s.last ? diff(today, s.last) : null; s.rerun = !!(s.soldN && !s.next && s.idle >= 21 && s.idle <= 120 && s.avg >= 1e6 && !s.owed);
      return s;
    }).sort(function (a, b) { return b.sales - a.sales; });
  }

  /* ---------- 상품 ---------- */
  function goods(T) {
    var P = objs(T, 'products').map(function (r) { return { sku: r['SKU'], bar: r['바코드'], name: r['상품명'], opt: r['옵션'], corp: r['법인'], type: r['구분'], cost: plus(r['원가']), price: plus(r['판매가']), stock: nul(r['재고']), safe: num(r['안전재고']), prd: String(r['사방넷상품코드']), st: r['사방넷상태'], owner: r['담당자'], row: r._row }; });
    var L = P.filter(function (p) { return p.stock !== 0; }), pos = L.filter(function (p) { return p.stock > 0; }), bars = group(pos.filter(function (p) { return p.bar; }), function (p) { return p.bar; });
    var ok = function (p) { return p.cost > 0; };
    return { all: P, pos: pos, unk: P.filter(function (p) { return p.stock == null; }), qty: sum(pos, function (p) { return p.stock; }), value: sum(pos.filter(ok), function (p) { return p.stock * p.cost; }), noCost: pos.filter(function (p) { return !ok(p); }), loss: pos.filter(function (p) { return ok(p) && p.price > 0 && p.price < p.cost; }), minus: L.filter(function (p) { return p.stock < 0; }), dupBar: Object.keys(bars).filter(function (k) { return bars[k].length > 1; }).map(function (k) { return bars[k]; }), lost: P.filter(function (p) { return p.st === '사방넷없음'; }) };
  }
  /* ---------- 셀러 분석 ----------
   * 인스타그램을 직접 조회하지 않는다. 우리 일정시트(실제로 진행한 공구)와 모니터링 시트(누군가 보고 옮겨 적은 공개 게시물)만 읽어 계정 하나의 이력을 묶는다.
   * 자료에 없는 것은 「공구를 안 했다」가 아니라 「우리 자료에 없음」이다. 판매량·매출·팔로워를 추정하지 않는다. */
  var IG_RESERVED = /^(p|reel|reels|tv|stories|explore|accounts|direct|about|developer|legal|web|api|graphql|share)$/;
  function igHandle(v) {
    var t = String(v == null ? '' : v).trim(), m; if (!t) return { err: '인스타그램 프로필 주소나 @계정을 넣어 주세요' };
    if (/^(https?:\/\/)?([\w-]+\.)*instagram\.com(?=[\/?#]|$)/i.test(t)) { m = t.replace(/^(https?:\/\/)?(www\.|m\.)?/i, '').match(/^instagram\.com\/([^\/?#]+)(?:[\/?#]|$)/i); if (!m) return { err: '프로필 주소가 아니에요' }; t = m[1]; if (IG_RESERVED.test(t.toLowerCase())) return { err: '게시물이 아니라 프로필 주소를 넣어 주세요 (instagram.com/계정)' }; }
    else if (/[\/:]/.test(t)) return { err: '인스타그램 주소만 넣을 수 있어요' };
    t = t.replace(/^@/, '').toLowerCase(); return /^[a-z0-9._]{1,30}$/.test(t) && !/^\.|\.$|\.\./.test(t) ? { id: t } : { err: '인스타그램 계정 이름 형식이 아니에요' };
  }
  function igId(v) { return igHandle(v).id || ''; }
  var CATS = [['식품', /국밥|도산회관|상국이네|볶음밥|주먹밥|갈비|가든|고기|막창|만두|김치|떡|빵|과일|밀키트|간식|아이스크림|커피|음료|식품|요리/], ['건강기능식품', /영양제|유산균|콜라겐|비타민|홍삼|오메가|건기식|다이어트/], ['생활·탈취', /탈취|바스(?!켓)|세제|세탁|섬유|방향|핫팩|샤워타올|생리대|휴지|물티슈|해피문데이/], ['뷰티', /선크림|수분크림|크림팩|화장품|세럼|앰플|마스크|시트팩|샴푸|클렌|고데기|뷰티|드라이기|두피|보로탈코/], ['리빙·주방', /냄비|프라이팬|그릇|주방|침구|이불|수납|커튼|매트|텀블러|쌀통/], ['소형가전', /가습기|청소기|에어프라이어|선풍기|제습기|가전/], ['육아', /아기|유아|기저귀|육아|키즈/], ['패션·잡화', /스투시|폴로|랄프로렌|꼼데|파타고니아|아미(?!노)|이자벨|메르시|세인트제임스|가니|아크테릭스|아크네|비비안|휴먼메이드|메종|자크|오니츠카|타미|잔스포츠|칼하트|어그|목도리|머플러|볼캡|모자|백팩|가방|니트|후드|신발|의류|속옷|선글라스|반팔|디젤|데우스|베이프/]];
  /* 상품 이름으로 먼저 보고, 못 나누면 설명글로 본다(「폴로 크림색 니트」가 화장품이 되지 않게) */
  function catOf(t, more) { for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(t || '')) return CATS[i][0]; if (brandOf(t) && brandOf(t) !== '만두카') return '패션·잡화'; if (more) return catOf(more); return '미분류'; }
  /* 이름에 들어 있는 브랜드. 같은 브랜드의 다른 상품도 「중복」으로 알려주기 위해 쓴다 */
  var BRANDS = [['폴로', /폴로|랄프로렌/], ['잔스포츠', /잔스포츠/], ['칼하트', /칼하트/], ['타미힐피거', /타미/], ['캘빈클라인', /캘빈|(^|[^a-z])ck/i], ['어그', /어그/], ['스투시', /스투시/], ['꼼데가르송', /꼼데/], ['아미', /아미(?!노)/], ['파타고니아', /파타고니아/], ['아크테릭스', /아크테릭스/], ['아크네', /아크네/], ['세인트제임스', /세인트제임스/], ['이자벨마랑', /이자벨/], ['비비안웨스트우드', /비비안/], ['휴먼메이드', /휴먼메이드/], ['디젤', /디젤/], ['나이키', /나이키/], ['디키즈', /디키즈/], ['리바이스', /리바이스/], ['반스', /(^|[\s\]])반스/], ['언더아머', /언더아머/], ['뉴에라', /뉴에라/], ['버켄스탁', /버켄스탁/], ['클락스', /클락스/], ['크록스', /크록스/], ['아디다스', /아디다스/], ['푸마', /푸마/], ['라코스테', /라코스테/], ['만두카', /만두카/], ['베이프', /베이프/], ['데우스', /데우스/], ['47브랜드', /47\s?브랜드/], ['뉴발란스', /뉴발란스/], ['노스페이스', /노스페이스/], ['살로몬', /살로몬/], ['오베이', /오베이/]];
  function brandOf(t) { for (var i = 0; i < BRANDS.length; i++) if (BRANDS[i][1].test(t || '')) return BRANDS[i][0]; return ''; }
  function plain(t) { return String(t || '').replace(/\(.*?\)/g, '').replace(/\s*\d+\s*차\s*/g, ' ').trim(); }
  var BRAND_SAME = { '폴로랄프로렌': '폴로', '랄프로렌': '폴로', '아크네스튜디오': '아크네', '꼼데': '꼼데가르송' };
  function brandKey(t) { var k = String(t || '').replace(/\(.*?\)/g, '').replace(/\d+\s*차/g, '').replace(/[\s·]/g, '').toLowerCase(); return BRAND_SAME[k] || k; }
  function sellerIds(T) { var o = {}, put = function (v, n) { var id = igId(v); if (id) o[id] = o[id] || n || ''; }; objs(T, 'events').forEach(function (r) { if (/instagram\.com/.test(r['셀러링크'])) put(r['셀러링크'], String(r['셀러명'] || '').trim()); }); objs(T, 'pipeline').forEach(function (r) { put(r['인스타그램주소'], r['셀러명']); }); ['igBrand', 'igTrack', 'igSeller'].forEach(function (k) { objs(T, k).forEach(function (r) { put(r['계정']); }); }); return Object.keys(o).sort().map(function (id) { return { id: id, name: o[id] }; }); }
  function seasonOf(d) { var m = +d.slice(5, 7); return m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울'; }
  /* 상태 사전. 낱말이 들어 있는지로 짐작하지 않고(「진행 취소」「진행 예정」), 띄어쓰기·기호를 뺀 글자가 표와 정확히 같을 때만 진행으로 센다. 표에 없는 말은 모두 「확인 필요」 */
  var POST_ST = { live: ['오픈/진행', '오픈', '진행', '진행중', '공구중', '오픈중', '마감임박'], end: ['마감', '종료', '완료', '진행완료', '공구종료'], plan: ['예고', '예정', '오픈예정', '진행예정', '준비', '준비중', '확정전', '미정'], off: ['취소', '진행취소', '오픈취소', '공구취소', '미진행', '중단', '보류', '연기', '무산'] };
  var EVENT_ST = { ok: ['진행완료', '정산예정', '공구/확정', '공구확정', '확정', '진행중'], off: ['취소', '진행취소', '매출x', '미진행', '무산'], wait: ['가픽스', '미확정', '확정전', '보류', '연기', '예정', '진행예정', '준비', '준비중'] };
  function stateOf(D, v) { var n = function (t) { return String(t == null ? '' : t).replace(/[\s·.,()\[\]\-/]/g, '').toLowerCase(); }, t = n(v); for (var k in D) if (t && D[k].some(function (x) { return n(x) === t; })) return k; return 'unknown'; }
  function postState(v) { return stateOf(POST_ST, v); }
  function eventState(v) { return stateOf(EVENT_ST, v); }
  function isLivePost(v) { var s = postState(v); return s === 'live' || s === 'end'; }
  function sellerReport(T, input, from, to, today) {
    var h = igHandle(input); if (h.err) return { err: h.err }; from = ymd(from); to = ymd(to); if (!from || !to) return { err: '기간의 날짜를 확인해 주세요' }; if (from > to) return { err: '시작일이 종료일보다 늦어요' }; if (to > today) to = today; if (from > to) return { err: '아직 오지 않은 기간이에요' }; if (diff(to, from) > 366) return { err: '한 번에 1년까지만 볼 수 있어요' };
    var id = h.id, R = { id: id, from: from, to: to, src: [], camps: [], plan: [], off: [], unsure: [], memo: [], offers: [], outside: 0 }, inP = function (d) { return d >= from && d <= to; };
    // ① 우리 공구: 링크가 이 계정인 행. 링크가 없는 행은 같은 셀러명이 이 계정에만 연결될 때만, 그렇다고 표시해서 넣는다
    var G = bad(T, 'events') ? [] : gongu(T, today), own = {}, other = {}; G.forEach(function (g) { var k = igId(/instagram\.com/.test(g.link) ? g.link : ''); if (k && g.sk) (k === id ? own : other)[g.sk] = 1; });
    var mine = G.filter(function (g) { var k = igId(/instagram\.com/.test(g.link) ? g.link : ''); return k ? k === id : g.sk && own[g.sk] && !other[g.sk]; }), E = [];
    mine.forEach(function (g) {
      var name = g.title.slice(g.title.lastIndexOf('/') + 1).trim() || g.title, byName = !igId(/instagram\.com/.test(g.link) ? g.link : ''), x = { name: plain(name) || name, br: brandOf(name), key: brandKey(name), cat: catOf(name, g.brand), from: g.a, to: g.b, own: true, byName: byName, sales: g.sales, posts: [], row: g.row, st: '' };
      if (!g.a) { x.st = '날짜 확인 필요'; R.unsure.push(x); return; } if (!inP(g.a) && !(g.a > today)) { R.outside++; return; }
      var es = eventState(g.st); x.later = g.a > to;      // 고른 기간 뒤의 일정은 횟수에 넣지 않고 「기간 뒤」로 따로 적는다
      if (g.off || es === 'off') { x.st = '취소·미진행'; R.off.push(x); } else if (es !== 'ok') { x.st = '확정 여부 확인 필요 (' + (g.st || '빈칸') + ')'; R.unsure.push(x); } else if (g.a > today) { x.st = '예정'; R.plan.push(x); } else { x.st = g.on ? '진행 중' : '진행 확인'; E.push(x); }
    });
    // ② 공개 게시물 기록: 같은 게시물·브랜드는 한 번만. 예고만 있는 것은 진행으로 세지 않는다
    var seen = {}, P = [], all = objs(T, 'igBrand').filter(function (r) { return igId(r['계정']) === id; }), dup = 0; R.noDate = 0;
    all.forEach(function (r) {
      var d = ymd(r['게시일']), u = String(r['게시물링크'] || '').trim(), sc = (u.match(/\/(?:p|reel|tv)\/([\w-]+)/) || [])[1] || ''; if (!d) { R.noDate++; return; } if (!inP(d)) { R.outside++; return; }
      String(r['브랜드'] || '').split('/').map(function (b) { return b.trim(); }).filter(Boolean).forEach(function (b) { var k = brandKey(b), q = (sc || d + r['내용요약']) + '|' + k; if (seen[q]) { dup++; return; } seen[q] = 1; P.push({ name: b, br: brandOf(b) || k, key: k, cat: catOf(b, r['내용요약']), d: d, url: /^https:\/\/(www\.)?instagram\.com\//.test(u) ? u : '', sc: sc, like: nul(r['좋아요']), text: r['내용요약'], st: String(r['공구상태'] || ''), fw: r['팔로워'] }); });
    });
    var live1 = P.filter(function (p) { return isLivePost(p.st); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }), pre = P.filter(function (p) { return !isLivePost(p.st); }); pre.forEach(function (p) { p.state = postState(p.st); });
    // 같은 브랜드 게시물이 10일 안에 이어지면 한 번의 공구로 묶는다(추정). 우리 공구 기간과 겹치면 우리 공구에 붙이고 따로 세지 않는다
    var ig = []; live1.forEach(function (p) {
      var e = E.filter(function (x) { return (x.key === p.key || x.br === p.br || x.key.indexOf(p.key) >= 0) && p.d >= add(x.from, -7) && p.d <= add(x.to || x.from, 3); })[0]; if (e) { e.posts.push(p); return; }
      var c = ig.filter(function (x) { return x.key === p.key && diff(p.d, x.to) <= 10; }).pop(); if (c) { c.to = p.d; c.posts.push(p); if (c.cat === '미분류') c.cat = p.cat; } else ig.push({ name: p.name, br: p.br, key: p.key, cat: p.cat, from: p.d, to: p.d, own: false, sales: null, posts: [p], st: '게시물로 확인' });
    });
    R.pre = pre.filter(function (p) { return p.state !== 'plan' || !live1.some(function (q) { return q.key === p.key && Math.abs(diff(q.d, p.d)) <= 14; }); });
    var endOf = function (c) { var e = c.to || c.from; return e > today ? today : e; };      // 진행 중인 공구의 끝나는 날은 아직 오지 않았다
    R.camps = E.concat(ig).sort(function (a, b) { return a.from < b.from ? 1 : -1; });
    var by = group(R.camps, function (c) { return c.key; }); R.brands = Object.keys(by).map(function (k) { var L = by[k], ps = [].concat.apply([], L.map(function (c) { return c.posts; })), lk = ps.map(function (p) { return p.like; }).filter(function (v) { return v != null; }); return { name: L[0].name, cat: L[0].cat, n: L.length, own: L.filter(function (c) { return c.own; }).length, last: L.map(endOf).sort().pop(), posts: ps.length, likeN: lk.length, like: lk.length ? Math.round(sum(lk, function (v) { return v; }) / lk.length) : null, seasons: Object.keys(group(L, function (c) { return seasonOf(c.from); })) }; }).sort(function (a, b) { return b.n - a.n || (a.last < b.last ? 1 : -1); });
    R.last = R.camps.map(endOf).sort().pop() || ''; var tally = function (f) { var g = group(R.camps, f); return Object.keys(g).map(function (k) { return { name: k, n: g[k].length }; }).sort(function (a, b) { return b.n - a.n; }); }; R.cats = tally(function (c) { return c.cat; }); R.seasons = tally(function (c) { return seasonOf(c.from); });
    var fw = all.map(function (r) { return { d: ymd(r['게시일']), v: String(r['팔로워'] || '').trim(), src: '모니터링' }; }).concat(objs(T, 'igSeller').filter(function (r) { return igId(r['계정']) === id; }).map(function (r) { return { d: ymd(r['발견일']), v: String(r['팔로워수'] || '').trim(), src: '신규 발굴' }; })).filter(function (x) { return x.v; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; }); R.fw = fw[0] || null;
    var LP = P.filter(function (p) { return p.like != null; }); R.eng = { posts: Object.keys(group(P, function (p) { return p.sc || p.d + p.text; })).length, likes: LP.length, dup: dup };
    R.memo = objs(T, 'igSeller').filter(function (r) { return igId(r['계정']) === id; }).map(function (r) { return { d: ymd(r['발견일']), cat: r['카테고리'], text: r['공구상품·브랜드'], url: /^https:\/\/(www\.)?instagram\.com\//.test(r['근거게시물']) ? r['근거게시물'] : '', st: r['상태'] }; });
    objs(T, 'pipeline').forEach(function (r) { if (igId(r['인스타그램주소']) === id) R.offers.push({ what: r['제안제품'], how: r['영업경로'], from: '셀러 영업', sure: true }); });
    objs(T, 'inpock').forEach(function (r) { if (String(r['인스타계정'] || '').trim() ? igId(r['인스타계정']) === id : String(r['인포크계정'] || '').replace(/\(.*$/, '').trim().toLowerCase() === id) R.offers.push({ what: [r['브랜드'], r['상품명']].filter(Boolean).join(' '), how: r['구분'], from: '인포크', at: r['발송일시'] || r['최근채팅일(원문)'], sure: !!String(r['인스타계정'] || '').trim() }); });
    // 자료마다 언제부터 언제까지 있는지. 자료 전체의 범위라, 이 계정을 그동안 빠짐없이 봤다는 뜻은 아니다
    var span = function (k, name, D, n, note) { D = D.filter(function (d) { return d && d <= today; }).sort(); var a = D[0] || '', b = D[D.length - 1] || '', st = bad(T, k) ? '수집 불가' : !a ? '자료 없음' : b < from || a > to ? '이 기간 자료 없음' : a > from || b < add(to, -7) ? '기간 일부만' : '기간 있음'; R.src.push({ name: name, st: st, from: a, to: b, n: bad(T, k) ? null : n, note: bad(T, k) ? (T[k] && T[k].err) || '읽지 못함' : note }); };
    span('events', '우리 공구 일정시트', G.map(function (g) { return g.a; }), mine.filter(function (g) { return g.a && inP(g.a); }).length, '셀렉트인이 진행한 공구만 있음');
    span('igBrand', '브랜드 모니터링 (공개 게시물)', objs(T, 'igBrand').map(function (r) { return ymd(r['게시일']); }), R.eng.posts, '정해 둔 브랜드 검색어에 걸린 게시물만 있음. 이 셀러의 모든 공구가 아님');
    span('igSeller', '신규 셀러 발굴', objs(T, 'igSeller').map(function (r) { return ymd(r['발견일']); }), R.memo.length, '발견 당시 메모. 진행 횟수에 넣지 않음');
    R.src.push({ name: '인스타그램 공식 API', st: '미연동', from: '', to: '', n: null, note: '연결 전이라 최근 1년 게시물 전체는 볼 수 없음' });
    R.found = mine.length + all.length + R.memo.length + R.offers.length > 0; R.whole = false;
    // 제안 후보: 우리가 최근 1년 다룬 상품. 판매 예측이 아니라 이력 근거만 말한다
    var N = R.camps.length, seenP = {}, ran = {}; R.cand = []; R.next = []; G.forEach(function (g) { if (!g.off && eventState(g.st) === 'ok' && g.a && g.a <= today && g.a >= add(today, -365)) ran[brandKey(plain(g.title.slice(g.title.lastIndexOf('/') + 1)))] = 1; });      // 앞으로의 일정만 있고 아직 한 번도 진행하지 않은 상품은 이력 근거가 없어 추천과 나눠 적는다
     G.filter(function (g) { return !g.off && eventState(g.st) === 'ok' && g.a && g.a >= add(today, -365); }).sort(function (a, b) { return a.a < b.a ? 1 : -1; }).forEach(function (g) {
      var name = plain(g.title.slice(g.title.lastIndexOf('/') + 1)), k = brandKey(name), br = brandOf(name); if (!k || seenP[k]) return; seenP[k] = 1; if (!ran[k]) { R.next.push({ name: name, from: g.a }); return; }
      var near = function (c) { return c.key === k || (!!br && c.br === br); }, sameP = function (c) { return c.key === k; }, S0 = R.camps.filter(near), pl = R.plan.filter(near), ta = R.unsure.filter(function (c) { return c.from > today && near(c); }), of = R.offers.filter(function (o) { return brandKey(o.what).indexOf(k) >= 0; }), cat = catOf(name, g.brand), same = cat === '미분류' ? 0 : R.camps.filter(function (c) { return c.cat === cat; }).length, last = S0.map(endOf).sort().pop() || '', word = S0.some(sameP) ? '같은 상품' : '같은 브랜드', why = [], lv;
      if (pl.length) { lv = '이미 예정'; why.push(md(pl[0].from) + ' 일정이 잡혀 있음'); } else if (ta.length) { lv = '협의 중'; why.push(md(ta[0].from) + ' 일정이 있으나 확정 전'); } else if (last && diff(today, last) <= 90) { lv = '중복 주의'; why.push(word + ' 공구를 ' + md(last) + (last === today ? ' 현재 진행 중' : '까지 진행')); } else if (N < 3) { lv = '판단 불가'; why.push('확인된 공구가 ' + N + '회뿐'); } else if (cat === '미분류') { lv = '판단 불가'; why.push('상품 카테고리를 나누지 못함'); } else { lv = same >= 2 && same / N >= 0.3 ? '근거 많음' : same ? '근거 조금' : '근거 없음'; why.push(cat + ' 공구 ' + N + '회 중 ' + same + '회'); if (last) why.push(word + ' 이력 ' + S0.length + '회, 마지막 ' + last); }
      if (of.length) why.push('제안 이력 ' + of.length + '건'); R.cand.push({ name: name, cat: cat, lv: lv, why: why });
    });
    var O = ['근거 많음', '근거 조금', '중복 주의', '협의 중', '이미 예정', '근거 없음', '판단 불가']; R.cand.sort(function (a, b) { return O.indexOf(a.lv) - O.indexOf(b.lv); }); return R;
  }
  /* ---------- 시즌 소싱 ----------
   * 고른 달(또는 분기)의 「전년 같은 달」에 실제로 팔린 상품·진행한 공구를 읽기만 해서 모은다. 자료가 없는 달은 비워 두고 다른 달로 채우지 않는다.
   * 확인된 사실(facts) · 거기서 뽑은 추천(cand) · 일반 예시(GUIDE)를 섞지 않는다. 판매량·마진을 예측하지 않는다. */
  var KINDS = [['방한 소품', /머플러|목도리|이어머프|비니|장갑|귀마개|스카프|핫팩/], ['속옷·양말', /브리프|브라렛|브라(?!운)|드로즈|속옷|언더웨어|양말|삭스|팬티|트렁크/], ['반팔·반바지', /숏슬리브|숏 슬리브|반팔|쇼츠|반바지|민소매|탱크|수영|래쉬/], ['아우터', /자켓|재킷|점퍼|패딩|코트(?!\s*비전)|플리스|다운|베스트|조끼|바람막이|아노락|눕시|인슐레이티드/], ['신발', /부츠(?!컷)|뮬|샌들|스니커|슈즈|클로그|보스턴|애리조나|왈라비|타스만|에어포스|운동화|코트 비전|어센틱|MTE|바야밴드|라이트라이드|신발/i], ['가방', /백팩|가방|크로스바디|슬링백|토트|드로우|슈퍼브레이크|하프\s?파인트|라이트팩|파우치/], ['모자', /볼캡|버킷햇|모자|(^|\s)캡(\s|$)|어드저스터블|9포티/], ['니트·후드·맨투맨', /니트|스웨터|가디건|후드|후디|맨투맨|크루넥|스웨트|집업/], ['바지·데님', /팬츠|데님|바지|슬랙스|조거|부츠컷|레깅스|(^|\s)진(\s|$)/], ['티셔츠·셔츠', /티셔츠|셔츠|롱슬리브|긴팔|피케/]];
  function kindOf(t, more) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][1].test(t || '')) return KINDS[i][0]; var c = catOf(t, more); return c === '패션·잡화' ? '기타 패션' : c; }
  function day8(v) { v = String(v == null ? '' : v).trim(); return /^\d{8}$/.test(v) ? ymd(v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6)) : ymd(v); }
  /* 상품 이름 앞의 꾸밈말을 떼고 브랜드를 찾는다. 표에 없으면 첫 낱말을 쓰고 guess 로 표시한다 */
  function brandName(t) { var b = brandOf(t); if (b) return { b: b, guess: false }; var w = String(t || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').trim().split(/\s+/)[0] || ''; return { b: w || '브랜드 확인 필요', guess: true }; }
  /* 이 화면이 쓰는 상품별 판매: 크림·포이즌은 주문일(수요가 생긴 날), 사방넷 저장분은 주문 행만. 반품·취소는 뺀다 */
  /* 사방넷 저장분의 상태. 「주문취소」처럼 주문으로 시작하는 취소가 있어 앞 글자로 보지 않고 표와 정확히 같을 때만 판매로 센다 */
  function rawState(v) { return stateOf({ sale: ['주문', '주문(완료)', '주문(진행)'], back: ['회수(완료)', '회수(진행)', '교발(완료)', '교발(진행)', '주문취소', '주문(취소)', '취소', '취소완료', '반품', '교환'] }, v); }
  function rawSale(r) { return rawState(r['상태구분']) === 'sale'; }
  function soldRows(T) {
    var R = resell(T), out = [], corpBy = {}, z = { noDate: 0, twice: 0, odd: objs(T, 'raw').filter(function (r) { return rawState(r['상태구분']) === 'unknown'; }).length }; objs(T, 'products').forEach(function (p) { var k = String(p['사방넷상품코드'] || '').trim(); if (k) corpBy[k] = corpBy[k] && corpBy[k] !== p['법인'] ? '확인필요' : p['법인']; });
    R.kream.concat(R.poizon).filter(isSale).forEach(function (x) { if (!x.od) { z.noDate++; return; } out.push({ d: x.od, ch: x.pf, corp: x.corp, code: String(x.style || ''), name: x.name, qty: 1, amt: x.amt, cost: null }); });
    objs(T, 'raw').filter(rawSale).forEach(function (r) { if (/크림|KREAM|포이즌|POIZON/i.test(r['쇼핑몰'])) { z.twice++; return; } var d = day8(r['주문일']), q = nul(r['수량']); if (!d) { z.noDate++; return; } out.push({ d: d, ch: '사방넷 저장분', corp: corpBy[String(r['품번'] || '').trim()] || '확인필요', code: String(r['품번'] || ''), name: r['상품명'], qty: q, amt: nul(r['주문금액']), cost: q && plus(r['원가']) != null ? plus(r['원가']) * q : null }); });
    out.forEach(function (x) { var b = brandName(x.name); x.br = b.b; x.guess = b.guess; x.kind = kindOf(x.name); }); out.note = z; return out;
  }
  function seasonPlan(T, o, today) {
    var Y = +o.year, M = (o.months || []).map(Number).filter(function (m) { return m >= 1 && m <= 12; }), corp = o.corp || '전체'; if (!M.length || !(Y >= 2020 && Y <= 2100)) return { err: '연도와 달을 골라 주세요' };
    var ym = function (y) { return M.map(function (m) { return y + '-' + p2(m); }); }, B = ym(Y - 1), G0 = ym(Y), inB = function (d) { return B.indexOf(d.slice(0, 7)) >= 0; }, from = B[0] + '-01', to = monthEnd(B[B.length - 1]), P = { year: Y, months: M, from: from, to: to, tFrom: G0[0] + '-01', tTo: monthEnd(G0[G0.length - 1]), src: [], cand: [], open: to >= today };
    var A = soldRows(T), S0 = A.filter(function (x) { return inCorp(x, corp); }), S = S0.filter(function (x) { return inB(x.d) && x.d < today; }), Gs = corp === GEN || bad(T, 'events') ? [] : gongu(T, today), G = Gs.filter(function (g) { return g.a && inB(g.a); }), Gn = G.filter(function (g) { return !g.off && g.a <= today && eventState(g.st) === 'ok'; });
    var L = ledger(T).filter(function (r) { return inCorp(r, corp) && inB(r.d) && r.d <= today; }), IG = objs(T, 'igBrand').map(function (r) { return { d: ymd(r['게시일']), b: String(r['브랜드'] || ''), id: igId(r['계정']), st: String(r['공구상태'] || ''), text: r['내용요약'], url: String(r['게시물링크'] || '') }; });
    /* 자료마다 실제로 있는 기간과 비교한다. 첫 달·마지막 달처럼 일부 날짜만 있으면 「일부만」 */
    var span = function (id, name, D, n, note) { D = D.filter(function (d) { return d && d <= today; }).sort(); var a = D[0] || '', b = D[D.length - 1] || '', h = B.filter(function (m) { return m + '-01' <= today && m >= a.slice(0, 7) && m <= b.slice(0, 7) && !D.some(function (d) { return d.slice(0, 7) === m; }); }), st = bad(T, id) ? '수집 불가' : !a ? '자료 없음' : b < from || a > to ? '이 기간 자료 없음' : h.length === B.length ? '기록 없음' : a > from || b < to || h.length ? '일부만' : '자료 있음';
      // 앞뒤로는 자료가 있는데 어떤 달만 비면 정말 없던 것인지 수집이 멈춘 것인지 알 수 없다
      P.src.push({ id: id, name: name, st: st, from: a, to: b, n: bad(T, id) ? null : n, note: bad(T, id) ? (T[id] && T[id].err) || '읽지 못함' : note + (h.length ? '. ' + h.map(function (m) { return +m.slice(5) + '월'; }).join('·') + ' 기록이 없음(수집이 멈췄을 수 있음)' : '') }); return st; }, of = function (ch) { return S.filter(function (x) { return x.ch === ch; }); }, days = function (ch) { return A.filter(function (x) { return x.ch === ch; }).map(function (x) { return x.d; }); };
    span('kream', '크림 상품별 판매', days('크림'), of('크림').length, '주문일 기준. 읽은 것만이라 빠진 거래가 있을 수 있음'); span('poizon', '포이즌 상품별 판매', days('포이즌'), of('포이즌').length, '주문일 기준'); span('raw', '사방넷 상품별 판매 (저장분)', days('사방넷 저장분'), of('사방넷 저장분').length, '월마감 때 저장한 달만 있음. 그 밖의 달은 상품별로 볼 수 없음');
    if (corp !== GEN) span('events', '우리 공구 일정', Gs.map(function (g) { return g.a; }), Gn.length, '셀렉트인이 진행한 공구'); span('igBrand', '인스타 모니터링', IG.map(function (x) { return x.d; }), IG.filter(function (x) { return x.d && x.d <= today && inB(x.d); }).length, '정해 둔 브랜드 검색어에 걸린 공개 게시물만');
    // 요약(장부 총매출)과 상품별 자료의 차이. 상품별 자료가 장부의 일부만 설명하면 추천도 그만큼만 믿을 수 있다
    var bookN = L.filter(function (r) { return r.amt == null; }).length, has = {}, bk = {}, chOf = function (r) { return /크림/.test(r.pf) ? '크림' : /포이즌/.test(r.pf) ? '포이즌' : r.grp === '사방넷' ? '사방넷 저장분' : r.grp === '공동구매' ? '공구' : ''; }; var put = function (d, c, ch, amt) { if (c !== SEL && c !== GEN) return; var k = [d.slice(0, 7), c, ch].join('|');      // 다른 법인의 상품이나 법인을 모르는 상품으로 이 법인의 장부를 안다고 하지 않는다
      has[k] = (has[k] || 0) + (amt || 0); };
    var RS = resell(T); RS.kream.concat(RS.poizon).filter(function (x) { return resellSale(x) && inCorp(x, corp) && inB(resellDay(x)) && resellDay(x) <= today; }).forEach(function (x) { put(resellDay(x), x.corp, x.pf, x.amt); }); S.filter(function (x) { return x.ch === '사방넷 저장분'; }).forEach(function (x) { put(x.d, x.corp, x.ch, x.amt); }); Gn.forEach(function (g) { put(g.a, SEL, '공구', g.sales); });
    /* 비율은 장부 금액끼리만 나눈다. 상품별 자료의 금액(주문일·총 판매액)은 장부(정산일·정산 금액)와 기준이 다르다. 그래서 달·법인·채널마다 「상품을 아는 금액」을 장부 금액까지만 인정한다(크림은 장부와 같은 정산일로 센다). 한 건만 있다고 그 채널 전체를 안다고 보지 않는다 */
    L.forEach(function (r) { var c = chOf(r), k = [r.d.slice(0, 7), r.corp, c].join('|'); if (c) bk[k] = (bk[k] || 0) + (r.amt || 0); }); var know = sum(Object.keys(bk), function (k) { return Math.max(0, Math.min(bk[k], has[k] || 0)); }); P.book = { n: L.length, amt: L.length && !bookN ? sum(L, function (r) { return r.amt; }) : null, st: bad(T, 'ledger') ? '수집 불가' : !L.length ? '이 기간 자료 없음' : bookN ? '금액이 빈 행 있음' : '' }; P.known = P.book.amt == null ? null : know; P.cover = P.book.amt > 0 ? know / P.book.amt : null;
    P.noCorp = corp === '전체' ? 0 : A.filter(function (x) { return x.corp !== GEN && x.corp !== SEL && inB(x.d); }).length; P.noDate = A.note.noDate; P.twice = A.note.twice; P.odd = A.note.odd; var nc = S0.filter(function (x) { return x.corp !== SEL && x.corp !== GEN && inB(x.d) && x.d < today; }); P.offCorp = { n: nc.length, amt: sum(nc, function (x) { return x.amt || 0; }) };
    // 상품별 사실
    var by = group(S, function (x) { return x.ch + '|' + (x.code || brandKey(x.name)); }); P.items = Object.keys(by).map(function (k) { var X = by[k], c = X.filter(function (x) { return x.cost != null && x.amt != null; }), nq = X.filter(function (x) { return x.qty == null; }).length, na = X.filter(function (x) { return x.amt == null; }).length; return { name: X[0].name, ch: X[0].ch, br: X[0].br, kind: X[0].kind, qty: nq ? null : sum(X, function (x) { return x.qty; }), amt: na ? null : sum(X, function (x) { return x.amt; }), gross: c.length === X.length ? sum(c, function (x) { return x.amt - x.cost; }) : null, n: X.length }; }).sort(function (a, b) { return (b.qty || 0) - (a.qty || 0) || (b.amt || 0) - (a.amt || 0); });
    P.gongu = Gn.map(function (g) { var nm = plain(g.title.slice(g.title.lastIndexOf('/') + 1)) || g.title, b = brandName(nm); return { name: nm, br: b.b, guess: b.guess, kind: kindOf(nm, g.brand), seller: g.seller.replace(/\(.*?\)/g, '').trim(), id: igId(/instagram\.com/.test(g.link) ? g.link : ''), a: g.a, b: g.b, sales: g.sales }; }).sort(function (a, b) { return a.a < b.a ? -1 : 1; }); P.off = G.filter(function (g) { return g.off || eventState(g.st) === 'off'; }).length; P.later = G.filter(function (g) { return !g.off && g.a > today && eventState(g.st) === 'ok'; }).length; P.gx = G.length - Gn.length - P.off - P.later;
    P.postX = IG.filter(function (x) { return x.d && x.d <= today && inB(x.d) && !isLivePost(x.st); }).length;      // 취소·예고·모르는 상태의 게시물은 진행한 공구가 아니다
    var post = {}; IG.filter(function (x) { return x.d && x.d <= today && inB(x.d) && x.b && isLivePost(x.st); }).forEach(function (x) { x.b.split('/').forEach(function (b) { b = b.trim(); if (!b) return; var k = brandOf(b) || b; (post[k] = post[k] || {})[(x.url.match(/\/(?:p|reel|tv)\/([\w-]+)/) || [])[1] || x.d + x.id + x.text] = x.id; }); }); P.posts = Object.keys(post).map(function (k) { var I = Object.keys(post[k]).map(function (u) { return post[k][u]; }); return { br: k, n: I.length, sellers: I.filter(function (v, i) { return v && I.indexOf(v) === i; }).length }; }).sort(function (a, b) { return b.n - a.n; });
    var tally = function (f) { var g1 = group(S, f), g2 = group(P.gongu, f), K = Object.keys(Object.assign({}, g1, g2)); return K.map(function (k) { return { name: k, qty: sum(g1[k] || [], function (x) { return x.qty; }), gongu: (g2[k] || []).length }; }).sort(function (a, b) { return b.qty - a.qty || b.gongu - a.gongu; }); }; P.kinds = tally(function (x) { return x.kind; }); P.brands = tally(function (x) { return x.br; });
    /* 계절성: 크림 한 채널 안에서 「이 달의 비중 ÷ 최근 1년 비중」. 전체 판매가 늘고 준 영향을 빼려고 비중으로 본다. 표본이 적으면 말하지 않는다 */
    // 비교 기준은 고른 달을 포함한 꽉 찬 1년. 한 달이라도 없으면 「평소」를 알 수 없어 말하지 않는다
    var kEnd = add(from, 364) < add(today, -1) ? add(from, 364) : add(today, -1), kBeg = add(kEnd, -364), K = S0.filter(function (x) { return x.ch === '크림' && x.d >= kBeg && x.d <= kEnd; }), Kb = K.filter(function (x) { return inB(x.d); }), key = function (x) { return x.br + '|' + x.kind; }, all = group(K, key), base = group(Kb, key), full = (function () { var h = group(K, function (x) { return x.d.slice(0, 7); }); for (var i = 0; i < 12; i++) if (!h[prevN(kEnd.slice(0, 7), i)]) return false; return true; })();
    var idx = function (k) { var a = (all[k] || []).length, b = (base[k] || []).length; var r = !full || a < 20 || Kb.length < 30 ? null : (b / Kb.length) / (a / K.length); return r == null || (r >= 1 ? b < 10 : a * Kb.length / K.length < 5) ? null : r; };      // 몇 개 안 팔린 것의 배수는 우연일 수 있어 말하지 않는다
    // 추천: 전년 같은 달에 실제로 팔렸거나 공구를 한 「브랜드 + 종류」만. 근거가 없으면 만들지 않는다
    var s1 = group(S, key), s2 = group(P.gongu, key), OV = bad(T, 'orders') ? [] : overseas(T, today).filter(function (x) { return x.st === '입고 전' || x.st === '입고중'; }), PR = objs(T, 'products'), hist = Gs.filter(function (g) { return !g.off && eventState(g.st) === 'ok' && g.a && g.a <= today && g.sk; });
    var rank = Object.keys(s1).sort(function (a, b) { return sum(s1[b], function (x) { return x.qty; }) - sum(s1[a], function (x) { return x.qty; }); });
    Object.keys(Object.assign({}, s1, s2)).forEach(function (k) {
      var X = s1[k] || [], W = s2[k] || [], br = k.split('|')[0], kind = k.split('|')[1], q = sum(X, function (x) { return x.qty; }), i = idx(k), why = [], warn = [], score = 0; if (br === '브랜드 확인 필요') return;
      if (q) { var ch = group(X, function (x) { return x.ch; }); why.push('전년 같은 기간 판매 ' + Object.keys(ch).map(function (c) { return c + ' ' + won(sum(ch[c], function (x) { return x.qty; })) + '개'; }).join(', ')); if (q >= 5) score++; }
      if (W.length) { why.push('공구 ' + W.length + '회 진행'); score++; } if (i != null && i >= 1.3) { why.push('크림에서 이 시기 비중이 평소의 ' + i.toFixed(1) + '배'); score++; } else if (i != null && i <= 0.7) warn.push('크림에서 이 시기 비중은 평소의 ' + i.toFixed(1) + '배로 낮음');
      var stock = PR.filter(function (p) { return brandName(p['상품명']).b === br && kindOf(p['상품명']) === kind && num(p['재고']) > 0 && (corp === '전체' || p['법인'] === corp); }), ov = OV.filter(function (x) { return brandOf(x.brand + ' ' + x.name) === br && inCorp(x, corp); }), plan = Gs.filter(function (g) { return !g.off && eventState(g.st) !== 'off' && g.a > today && g.a >= P.tFrom && g.a <= P.tTo && brandName(plain(g.title.slice(g.title.lastIndexOf('/') + 1))).b === br; });
      if (stock.length) warn.push('지금 재고 ' + won(sum(stock, function (p) { return num(p['재고']); })) + '개'); if (ov.length) warn.push('입고 전 해외 발주 ' + ov.length + '건'); var fixed = plan.filter(function (g) { return eventState(g.st) === 'ok'; }).length; if (fixed) warn.push('이 기간에 잡힌 공구 ' + fixed + '건'); if (plan.length > fixed) warn.push('확정 전 공구 ' + (plan.length - fixed) + '건');
      var H = {}, seen = function (id, name, d, own, amt) { var kk = id || name; if (!kk) return; var h = H[kk] = H[kk] || { id: id, name: name, own: 0, posts: 0, last: '', sales: 0 }; if (name) h.name = name; if (own) { h.own++; h.sales += amt || 0; } else h.posts++; if (d > h.last) h.last = d; };
      if (corp !== GEN) { hist.forEach(function (g) { var nm = plain(g.title.slice(g.title.lastIndexOf('/') + 1)); if (brandName(nm).b === br) seen(igId(/instagram\.com/.test(g.link) ? g.link : ''), g.seller.replace(/\(.*?\)/g, '').trim(), g.b && g.b < today ? g.b : g.a, true, g.sales); }); IG.forEach(function (x) { if (x.id && x.d && x.d <= today && isLivePost(x.st) && x.b.split('/').some(function (b) { return (brandOf(b) || b.trim()) === br; })) seen(x.id, '', x.d, false); }); }
      var who = Object.keys(H).map(function (h) { var e = H[h]; e.soon = !!e.last && diff(today, e.last) <= 90; return e; }).sort(function (a, b) { return b.own - a.own || b.sales - a.sales || b.posts - a.posts; }).slice(0, 3);
      P.cand.push({ key: k, name: br + ' ' + kind, br: br, kind: kind, guess: X.concat(W).every(function (x) { return x.guess; }), qty: q, rank: q ? rank.indexOf(k) + 1 : 0, gongu: W.length, idx: i, score: score, lv: score >= 2 ? '근거 많음' : score ? '근거 조금' : '판단 불가', why: why, warn: warn, who: who });
    });
    P.cand.sort(function (a, b) { return b.score - a.score || b.qty - a.qty || b.gongu - a.gongu; }); P.cand.forEach(function (c, i) { c.pos = i + 1; });
    // 해외 준비 기간의 실제 기록: 오더일과 선적일이 둘 다 날짜로 적힌 발주만
    var lt = bad(T, 'orders') ? [] : objs(T, 'orders').map(function (r) { var a = ymd(r['오더일자']), b = ymd(r['쉬핑일']); return a && b && b > a ? diff(b, a) : null; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; }); P.lead = { n: lt.length, of: bad(T, 'orders') ? null : objs(T, 'orders').length, min: lt[0], max: lt[lt.length - 1], mid: lt.length ? lt[Math.floor((lt.length - 1) / 2)] : null };
    // 참고: 지금의 모니터링. 전년 같은 달 자료가 아니므로 추천 근거에 넣지 않고 따로 보여준다
    var nw = {}; IG.filter(function (x) { return x.d && x.d >= add(today, -90) && x.d <= today && x.b && isLivePost(x.st); }).forEach(function (x) { x.b.split('/').forEach(function (b) { b = b.trim(); if (b) { var k = brandOf(b) || b; (nw[k] = nw[k] || {})[x.url || x.d + x.id + x.text] = x.id; } }); }); P.now = Object.keys(nw).map(function (k) { var u = Object.keys(nw[k]); return { br: k, n: u.length, sellers: Object.keys(group(u, function (z) { return nw[k][z]; })).length }; }).sort(function (a, b) { return b.n - a.n; });
    P.events = eventsOf(Y, M); P.guide = M.map(function (m) { return { m: m, t: GUIDE[m - 1] }; }); return P;
  }
  var LUNAR = { 2025: ['01-29', '10-06'], 2026: ['02-17', '09-25'], 2027: ['02-07', '09-15'], 2028: ['01-26', '10-03'] };      // 설날·추석 당일
  function eventsOf(y, M) { var L = [['01-01', '새해 첫날'], ['02-14', '밸런타인데이'], ['03-02', '새 학기 시작'], ['03-14', '화이트데이'], ['05-05', '어린이날'], ['05-08', '어버이날'], ['05-15', '스승의 날'], ['11-11', '빼빼로데이'], ['12-25', '크리스마스']]; if (LUNAR[y]) L.push([LUNAR[y][0], '설날'], [LUNAR[y][1], '추석']); var f = new Date(Date.UTC(y, 10, 1)).getUTCDay(), th = 1 + (4 - f + 7) % 7 + 21; L.push(['11-' + p2(th + 1), '블랙프라이데이']); return L.map(function (e) { return { d: y + '-' + e[0], t: e[1] }; }).filter(function (e) { return M.indexOf(+e.d.slice(5, 7)) >= 0; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }); }
  /* 일반 예시. 우리 자료가 아니라 계절에 흔히 떠올리는 품목이다. 추천 근거로 쓰지 않는다 */
  var GUIDE = ['방한 소품, 겨울 아우터 할인, 설 선물', '설 선물, 밸런타인 선물, 새 학기 가방', '새 학기 가방·신발, 봄 아우터, 미세먼지 용품', '얇은 겉옷, 나들이 용품, 모자', '어린이날·어버이날 선물, 반팔 시작', '반팔·반바지, 샌들, 장마 용품', '휴가·물놀이 용품, 냉감 침구, 선풍기', '여름 마감 할인, 가을 신상 준비', '추석 선물, 얇은 니트, 환절기 침구', '맨투맨·후드, 가을 아우터, 가습기 시작', '겨울 아우터, 방한 소품, 대형 할인 행사', '크리스마스 선물, 방한 용품, 연말 모임 식품'];
  /* 판매 예정일에서 거꾸로 센다. steps = [[이름, 며칠 전]]. 기간은 사람이 고치는 값이고 실제 소요일 보장이 아니다 */
  var LEADS = { dom: [['공급 조건·샘플 확인', 35], ['상세페이지·촬영', 21], ['셀러 확정·공지 준비', 14], ['입고·검수', 7]], sea: [['오더 확정', 150], ['선적', 60], ['통관·입고·검수', 21], ['상세페이지·촬영', 18], ['셀러 확정·공지 준비', 14]] };
  function leadPlan(sale, steps, today) { var d = ymd(sale); if (!d || d !== String(sale)) return { err: '판매 예정일을 확인해 주세요' }; var L = []; for (var i = 0; i < steps.length; i++) { var n = steps[i][1]; if (typeof n !== 'number' || !(n >= 0 && n <= 400 && n % 1 === 0)) return { err: '준비 기간은 0~400일로 적어 주세요' }; var x = add(d, -n); L.push({ name: steps[i][0], days: n, d: x, late: x < today }); } L.sort(function (a, b) { return a.d < b.d ? -1 : 1; }); var need = Math.max.apply(null, steps.map(function (s) { return s[1]; }).concat([0])); return { d: d, steps: L, start: add(d, -need), late: L.some(function (s) { return s.late; }), soonest: add(today, need), past: d < today }; }
  /* 회전·추가 사입: 월마감RAW(사방넷 주문) 기간의 판매수량 ÷ 일수 → 지금 재고로 며칠. 회수(반품) 행은 뺀다 */
  function turnover(T, G) {
    var R = objs(T, 'raw').filter(rawSale), ds = R.map(function (r) { return String(r['주문일']); }).filter(function (d) { return /^\d{8}$/.test(d); }).sort(); if (!ds.length) return { rows: [], dead: [], from: '', to: '' };
    var f = function (d) { return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6); }, from = f(ds[0]), to = f(ds[ds.length - 1]), days = diff(to, from) + 1, st = group(G.pos, function (p) { return p.prd; }), dark = group(G.unk || [], function (p) { return p.prd; });
    var by = group(R.filter(function (r) { return r['품번']; }), function (r) { return String(r['품번']); });
    var rows = Object.keys(by).map(function (k) {
      var L = by[k], S = st[k] || [], q = sum(L, function (r) { return num(r['수량']); }), stock = S.length && !dark[k] ? sum(S, function (p) { return p.stock; }) : null, opt = group(L, function (r) { return r['옵션']; });
      return { prd: k, name: L[0]['상품명'] || (S[0] || {}).name, corp: (S[0] || {}).corp || '', qty: q, amt: sum(L, function (r) { return num(r['주문금액']); }), stock: stock, days: q && stock != null ? stock / (q / days) : null, chs: Object.keys(group(L, function (r) { return r['쇼핑몰']; })).length, opts: Object.keys(opt).map(function (o) { return [o, sum(opt[o], function (r) { return num(r['수량']); })]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5) };
    }).sort(function (a, b) { return b.qty - a.qty; });
    var sold = {}; rows.forEach(function (r) { sold[r.prd] = 1; });
    var dead = Object.keys(st).filter(function (k) { return !sold[k]; }).map(function (k) { var S = st[k]; return { prd: k, name: S[0].name, corp: S[0].corp, stock: sum(S, function (p) { return p.stock; }), value: sum(S, function (p) { return p.stock * p.cost; }) }; }).sort(function (a, b) { return b.value - a.value; });
    return { rows: rows, dead: dead, from: from, to: to, days: days };
  }

  /* ---------- 소싱 ---------- */
  function monitor(T) {
    var nk = function (v) { return String(v || '').replace(/\s+/g, '').replace(/^#/, '').toLowerCase(); }, dups = [], act = [];
    [['igKey', '브랜드키워드'], ['igTag', '해시태그(#없이)'], ['igTrack', '계정']].forEach(function (t) {
      var by = {}; objs(T, t[0]).forEach(function (r) { if (String(r['사용(Y/N)']).trim().toUpperCase() !== 'Y' || !nk(r[t[1]])) return; (by[nk(r[t[1]])] = by[nk(r[t[1]])] || []).push(r._row); });
      Object.keys(by).forEach(function (k) { if (t[0] !== 'igTrack') act.push(k); if (by[k].length > 1) dups.push({ tab: t[0], key: k, rows: by[k] }); });
    });
    var S = objs(T, 'igSeller').filter(function (r) { return r['상태'] !== '제외'; }), posts = group(objs(T, 'igBrand').filter(function (r) { return /instagram\.com\/(?:p|reel|tv)\//.test(r['게시물링크']); }), function (r) { return nk(r['계정']).replace(/^@/, '') + '|' + nk(r['브랜드']) + '|' + r['게시물링크'].match(/(?:p|reel|tv)\/([^\/?#]+)/)[1]; });
    return { active: act, dups: dups, unverified: S.filter(function (r) { return !String(r['팔로워수']).trim() || !String(r['근거게시물']).trim(); }), sellers: S, postDup: Object.keys(posts).filter(function (k) { return posts[k].length > 1; }).length, last: objs(T, 'igSeller').map(function (r) { return ymd(r['발견일']); }).sort().pop() || '' };
  }
  function overseas(T, today) {
    return objs(T, 'orders').filter(function (r) { return r['파일명']; }).map(function (r) {
      var t = String(r['파일명']), chk = String(r['오더체크'] || ''), o = num(String(r['오더수량']).replace(/[^\d]/g, '')), inn = num(String(r['실입고수량']).replace(/[^\d]/g, ''));
      return { name: t, brand: r['브랜드'], corp: /\(셀\)|셀렉트인/.test(t + r['업체명']) ? SEL : r['업체명'] === GEN || /\(겐\)/.test(t) ? GEN : '확인필요', od: ymd(r['오더일자']), qty: o, got: inn, ship: r['쉬핑일'], st: /캔슬/.test(chk) ? '캔슬' : r['입고여부'] === '유' || /입고 ?완|수령완료/.test(chk + t) ? '입고완료' : /입고중/.test(chk) ? '입고중' : '입고 전', chk: chk, gap: inn && o && inn !== o ? inn - o : 0, row: r._row };
    }).sort(function (a, b) { return a.od < b.od ? 1 : -1; });
  }

  /* ---------- 확인사항(알림) ----------
   * id는 「규칙|대상」 고정 문자열 → 같은 문제는 몇 번을 계산해도 하나.
   * 「확인」은 대표가 봤다는 표시. 「해결」은 아래 verdict()가 원본에서 해결 조건을 직접 확인했을 때만.
   * 목록에서 안 보인다는 이유(달이 바뀜·기간이 지남·원본 누락)로는 해결로 처리하지 않는다. */
  function own(c) { return c === GEN ? KIM : JIN; }
  function yms(store, kind) { return Object.keys(store || {}).filter(function (id) { return id.indexOf(kind + '|') === 0 && !store[id].gone; }).map(function (id) { return id.split('|')[1]; }); }
  function uniq(L) { return L.filter(function (x, i) { return x && L.indexOf(x) === i; }).sort(); }
  function prep(g) { var w = []; if (!g.sample) w.push('샘플 칸 빈칸'); if (/필요/.test(g.sample)) w.push('샘플 「' + g.sample.slice(0, 20) + '」'); if (g.st !== '공구/확정') w.push('아직 ' + (g.st || '미확정')); if (!g.link) w.push('셀러 링크 없음'); return w; }
  /* 행 수가 갑자기 절반 아래로 줄면 원본이 잘린 것으로 보고 해결 판단을 멈춘다. 비교 기준은 저장소의 「#n|원본」 */
  var WATCH = ['ledger', 'kream', 'poizon', 'settle', 'events', 'products', 'bank', 'sbn'];
  function shrunk(T, store) { return WATCH.filter(function (k) { var p = store && store['#n|' + k] ? num(store['#n|' + k].title) : 0; return !bad(T, k) && p >= 20 && T[k].n < p * 0.5 && !(store['shrink|' + k] && store['shrink|' + k].ack && !store['shrink|' + k].gone); }); }
  function alerts(T, today, store) {
    var out = {}, L = ledger(T), S = settlements(T, today, store), G = gongu(T, today), cfg = syncAt(T), ym = today.slice(0, 7), V = live(T, L, today);
    function put(a) { if (!out[a.id]) out[a.id] = Object.assign({ lv: '검토', owner: JIN, corp: SEL, amt: 0 }, a); }
    // 원본 상태: 실패 / 머리글 변경 / 수식 오류 / 행 급감
    Object.keys(T).forEach(function (k) {
      var t = T[k]; if (!t) return; var nm = t.tab || k;
      if (t.err) put({ id: 'src|' + k, lv: '긴급', corp: '전체', menu: 'system', title: '원본을 읽지 못했어요: ' + nm, why: t.err });
      else { if (t.missing && t.missing.length) put({ id: 'col|' + k, corp: '전체', menu: 'system', title: '시트 머리글이 바뀐 것 같아요: ' + nm, why: '못 찾은 열 ' + t.missing.join(', ') }); if (t.cellErr) put({ id: 'cell|' + k, lv: '오늘', corp: '전체', menu: 'system', title: nm + ' 시트에 수식 오류 ' + t.cellErr + '칸', why: '오류 칸은 0이 아니라 미등록으로 처리함' }); }
    });
    var LO = bad(T, 'ledger') ? [] : lostRows(T); if (LO.length) put({ id: 'nodate|ledger', lv: '긴급', corp: '전체', menu: 'sales', sub: 'year', amt: sum(LO, function (x) { return x.amt; }), title: '매출판에 날짜가 없는 행 ' + LO.length + '개가 있어 합계에서 빠져요', why: '행 ' + LO.slice(0, 5).map(function (x) { return x.row; }).join(', ') + ' · 어느 달 매출인지 알 수 없음' });
    shrunk(T, store).forEach(function (k) { put({ id: 'shrink|' + k, lv: '긴급', corp: '전체', menu: 'system', title: (T[k].tab || k) + ' 행이 갑자기 줄었어요', why: '전에는 ' + won(num(store['#n|' + k].title)) + '행, 지금 ' + won(T[k].n) + '행. 맞으면 「확인」을 누르세요. 그 전까지 해결 판단을 멈춤' }); });
    // 수집: 비어 있는 날, 점검표·통장·동기화·보고 최신성
    holes(T, L, V, today).forEach(function (h) { put({ id: 'hole|' + h.d + '|' + h.grp + '|' + h.corp, lv: h.sure ? '긴급' : '오늘', corp: h.corp, owner: h.corp === '전체' ? JIN : own(h.corp), menu: 'system', title: (h.corp === '전체' ? '' : h.corp + ' ') + md(h.d) + ' ' + h.grp + ' 매출이 비어 있어요', why: h.sure ? '장부에도 실시간에도 없음. 0원이 아니라 수집 누락' : '평소 매일 있던 법인의 주문이 이날만 없음. 실제 0원인지 확인 필요' }); });
    if (!bad(T, 'sbn')) { var chk = objs(T, 'sbn').map(function (r) { return ymd(r['동기화']); }).sort().pop() || ''; if (!chk || diff(today, chk) >= 2) put({ id: 'sbnold', corp: '전체', menu: 'system', title: '사방넷 수집 점검표가 ' + (chk ? diff(today, chk) + '일째' : '계속') + ' 갱신 안 됨', why: '마지막 ' + (chk || '기록 없음') + '. 계정별 0원이 실제인지 판단할 수 없음' }); }
    if (!bad(T, 'config')) [GEN, SEL].forEach(function (c) { [['krm_synced_', '크림'], ['pzn_synced_', '포이즌']].forEach(function (k) { var d = ymd(cfg[k[0] + c]), n = d ? diff(today, d) : 999; if (n >= 3) put({ id: 'sync|' + k[0] + c, lv: n >= 14 ? '긴급' : '검토', corp: c, owner: own(c), menu: 'system', title: c + ' ' + k[1] + (d ? ' 자료가 ' + n + '일째 갱신 안 됨' : ' 갱신 기록이 없어요'), why: '마지막 갱신 ' + (d || '기록 없음') }); }); });
    if (!bad(T, 'bank') && diff(today, S.bank.to) >= 3) put({ id: 'bankold', lv: '오늘', menu: 'system', title: '셀렉트인 통장 자료가 ' + md(S.bank.to) + '까지만 있어요', why: '그 뒤 입금은 확인할 수 없음' });
    if (!bad(T, 'aiReport')) { var ai = T.aiReport.raw && T.aiReport.raw[1] ? ymd(T.aiReport.raw[1][1]) : ''; if (!ai || diff(today, ai) >= 2) put({ id: 'aiold', corp: '전체', menu: 'work', sub: 'ai', title: ai ? 'ChatGPT 운영보고가 ' + diff(today, ai) + '일째 멈춰 있어요' : 'ChatGPT 운영보고 날짜를 읽지 못했어요', why: '마지막 보고 ' + (ai || '확인 불가') }); }
    // 크림·포이즌 매출 누락 (지난달·이번 달 + 아직 해결 안 된 예전 달)
    if (!bad(T, 'ledger')) { var gb = group(resellGap(T, L, uniq([prevYm(ym), ym].concat(yms(store, 'resell')))).filter(function (g) { var q = sureGap(g); return q && q.gap > GAP_MIN; }), function (g) { return g.ym + '|' + g.corp; });
      Object.keys(gb).forEach(function (k) { var X = gb[k], c = X[0].corp; put({ id: 'resell|' + k, lv: '긴급', owner: own(c), corp: c, menu: 'sales', sub: 'check', amt: sum(X, function (g) { return sureGap(g).gap; }), title: c + ' ' + +X[0].ym.slice(5) + '월 ' + X.map(function (g) { return g.pf; }).join('·') + ' 매출이 장부에 빠져 있어요', why: md(sureGap(X[0]).to) + '까지 판매 원본에는 있고 매출판 「일별입력」에는 없음' }); });
      resellGap(T, L, [prevYm(ym), ym]).filter(function (g) { return g.pf === '크림' && (g.st === '확인 불가' || g.st === '비교 보류'); }).forEach(function (g) { put({ id: 'resellna|' + g.ym + '|' + g.corp, lv: '오늘', owner: own(g.corp), corp: g.corp, menu: 'sales', sub: 'check', title: g.corp + ' ' + +g.ym.slice(5) + '월 크림 매출은 ' + (g.sure ? md(add(g.sure.to, 1)) + '부터 ' : '') + '장부와 맞는지 확인할 수 없어요', why: g.why }); });
      [GEN, SEL].forEach(function (c) { var w = resellGap(T, L, [prevYm(ym), ym]).filter(function (g) { return g.corp === c && g.pf === '포이즌' && g.st === '비교 보류'; }); if (w.length) put({ id: 'basis|포이즌|' + c, owner: own(c), corp: c, menu: 'sales', sub: 'check', title: c + ' 포이즌 매출은 장부와 비교 보류', why: w[0].why + ' · 누락 여부를 아직 말할 수 없음' }); }); }
    V.part.forEach(function (x) { put({ id: 'bookpart|' + x.key, lv: '오늘', corp: x.corp, owner: own(x.corp), menu: 'system', ref: x.lc, title: md(x.d) + ' ' + x.pf + ' 장부에 일부만 들어온 것 같아요', why: '실시간 ' + x.lc + '건, 장부 ' + x.bc + '건. 합계는 장부 값으로 계산 중' }); });
    V.twice.forEach(function (x) { put({ id: 'booktwice|' + x.key, lv: '오늘', corp: x.corp, owner: own(x.corp), menu: 'system', amt: x.amt, title: md(x.d) + ' ' + x.pf + ' 매출이 장부에 두 번 적힌 것 같아요', why: '같은 날·계정·금액이 두 줄: ' + x.rows.join(', ') + '행. 지우지 않고 그대로 합산 중' }); });
    // 정산: 정산 한 건 = 알림 한 건(st|키). 예정→지남→지급완료 후 미입금까지 같은 번호로 따라간다
    S.rows.forEach(function (s) {
      var nm = s.corp + ' ' + s.who, a = { id: 'st|' + s.key, corp: s.corp, owner: own(s.corp), menu: s.ar ? 'b2b' : 'sales', sub: s.ar ? 'ar' : 'settle', amt: s.amt || 0 };
      if (s.amt == null) return put(Object.assign(a, { lv: '오늘', title: nm + ' 정산 금액이 비어 있어요', why: (s.d ? md(s.d) + ' ' : '') + s.st + ' · 0원으로 계산하지 않음' }));
      if (s.corp !== SEL) { if (s.late) put(Object.assign(a, { lv: '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금 확인 필요', why: '겐더샵 통장은 조회 권한이 없어 김승현 대표 확인이 필요' })); return; }
      if (s.done) return;
      if (s.paid) { if (s.cash === '입금 미확인') put(Object.assign(a, { lv: '긴급', title: nm + ' ' + md(s.d) + ' 지급완료인데 통장에 없어요', why: '플랫폼은 지급완료, 통장에는 맞는 입금이 없음' })); else if (s.cash === '확인 필요' && !s.fee && !s.strong) put(Object.assign(a, { lv: '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금을 골라 주세요', why: s.maybe })); return; }
      if (s.late) put(Object.assign(a, { lv: s.amt >= 1e6 ? '긴급' : '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금 확인 필요', why: s.cash === '확인 필요' || s.cash === '입금 후보' ? s.maybe : s.cash === '통장자료 없음' ? '통장 자료가 ' + (S.bank.to ? md(S.bank.to) : '-') + '까지만 있음' : '통장에서 맞는 입금을 찾지 못함' }));
      else if (s.ar && s.d && diff(s.d, today) <= 3) put(Object.assign(a, { lv: s.d <= today ? '긴급' : '오늘', title: s.who + ' ' + md(s.d) + ' 입금 예정', why: s.note }));
    });
    var pk = S.rows.filter(function (s) { return s.paid && (s.cash === '입금 후보' || (s.cash === '확인 필요' && s.fee)); }); if (pk.length) put({ id: 'bankpick', lv: '오늘', menu: 'sales', sub: 'settle', amt: sum(pk, function (s) { return s.amt; }), title: '지급완료 ' + pk.length + '건의 입금 후보를 골라 주세요', why: '통장에 맞아 보이는 입금은 있지만, 이 정산의 돈이라는 근거가 없어 자동으로 확정하지 않음' });
    receivables(L, S, today).forEach(function (v) { if (v.bal === 0 || v.bal < 0 || /여러 장|연결 못/.test(v.why)) put({ id: 'ar1|' + v.id, menu: 'b2b', sub: 'ar', amt: Math.abs(v.bal || 0), title: v.name + ' ' + md(v.issued) + ' 계산서 입금 확인 필요', why: v.why }); });
    var pw = S.rows.filter(function (s) { return s.paid && s.corp === SEL && /통장자료 없음|날짜 미정/.test(s.cash); }), pg = S.rows.filter(function (s) { return s.paid && s.corp === GEN; });
    if (pw.length) put({ id: 'nobank|' + SEL, menu: 'sales', sub: 'settle', amt: sum(pw, function (s) { return s.amt; }), title: '지급완료 ' + pw.length + '건은 통장자료가 없어 입금 확인 전', why: '통장자료 ' + (S.bank.from ? md(S.bank.from) + '~' + md(S.bank.to) : '없음') + ' 밖의 지급분' });
    if (pg.length) put({ id: 'nobank|' + GEN, corp: GEN, owner: KIM, menu: 'sales', sub: 'settle', amt: sum(pg, function (s) { return s.amt; }), title: '겐더샵 지급완료 ' + pg.length + '건 실입금 확인 필요', why: '플랫폼 지급완료 자료만 있고 통장은 조회 권한이 없음' });
    // 앞으로 들어올 정산인데 금액·날짜가 비어 있는 매출
    if (!bad(T, 'ledger') && !bad(T, 'settle')) [GEN, SEL].forEach(function (c) { var e = estFuture(T, L, S, today, c); if (e.hole.length) put({ id: 'nosettle|' + c, corp: c, owner: own(c), menu: 'sales', sub: 'settle', amt: e.holeSales, title: c + ' 매출 ' + e.hole.length + '건에 정산액·입금예정일이 없어요', why: '금액은 매출 기준. 정산 예정 합계에 들어가지 않음' }); var Y = e.check.filter(function (x) { return !/포이즌/.test(x.why); }); if (Y.length) put({ id: 'estcheck|' + c, lv: '오늘', corp: c, owner: own(c), menu: 'sales', sub: 'settle', amt: sum(Y, function (x) { return x.settle; }), title: c + ' 매출 ' + Y.length + '건의 정산 상태를 확인해 주세요', why: Object.keys(group(Y, function (x) { return x.why; })).join(' · ') + '. 예상 합계에 넣지 않음' }); });
    // 공구: 셀러 지급, 정산서, 준비
    G.forEach(function (g) {
      if (g.off) return;
      if (g.sales != null && g.ended && g.sellerAmt == null && !/완료|제외/.test(g.sellerOut) && !g.done) put({ id: 'pay|' + g.uid, lv: '오늘', menu: 'gongu', sub: 'settle', title: g.seller + ' 셀러 정산액이 비어 있어요', why: g.title + ' · 매출은 입력됨' });
      else if (g.sellerAmt > 0 && !/완료|제외/.test(g.sellerOut) && g.pay && diff(g.pay, today) <= 3) put({ id: 'pay|' + g.uid, lv: g.pay < today ? '긴급' : '오늘', menu: 'gongu', sub: 'settle', amt: g.sellerAmt, title: g.seller + ' 셀러 정산 ' + md(g.pay) + (g.pay < today ? ' 지급일 지남' : ' 지급 예정'), why: g.title + (g.vendorIn === '입금완료' ? '' : ' · 거래처 입금 「' + (g.vendorIn || '빈칸') + '」') });
      if (!g.done && g.ended && g.sales == null && diff(today, g.b) > SETTLE_DAYS) put({ id: 'gs|' + g.uid, lv: '긴급', menu: 'gongu', sub: 'settle', title: g.title + ' 정산서 기한 지남', why: md(g.b) + ' 종료 후 ' + diff(today, g.b) + '일째, 매출·정산액 빈칸 (기준 ' + SETTLE_DAYS + '일)' });
      if (g.a > today && diff(g.a, today) <= 10 && prep(g).length) put({ id: 'gp|' + g.uid, lv: diff(g.a, today) <= 3 ? '오늘' : '검토', menu: 'gongu', title: g.title + ' ' + md(g.a) + ' 시작 준비', why: prep(g).join(' · ') });
    });
    var fresh = G.filter(function (g) { return !g.off && !g.done && g.ended && g.sales == null && diff(today, g.b) <= SETTLE_DAYS; }), blank = G.filter(function (g) { return g.done && g.sales == null; });
    if (fresh.length) put({ id: 'gsnew', menu: 'gongu', sub: 'settle', title: '끝난 공구 ' + fresh.length + '건 매출 입력 전', why: '가장 빠른 기한 ' + md(fresh.map(function (g) { return add(g.b, SETTLE_DAYS); }).sort()[0]) + ' · ' + fresh.slice(0, 3).map(function (g) { return g.title; }).join(', ') });
    if (blank.length) put({ id: 'gsdone', menu: 'gongu', sub: 'settle', title: '「진행완료」인데 매출이 빈 공구 ' + blank.length + '건', why: blank.slice(-3).map(function (g) { return g.title; }).join(', ') });
    // 원가
    if (!bad(T, 'ledger')) uniq([ym].concat(yms(store, 'cost'))).forEach(function (m) { var pm = pnl(pick(L, m + '-01', monthEnd(m), SEL)); if (pm.unknownSales > 0) put({ id: 'cost|' + m, menu: 'goods', sub: 'cost', amt: pm.unknownSales, title: '셀렉트인 ' + +m.slice(5) + '월 매출의 ' + Math.round(100 * pm.unknownSales / pm.sales) + '%는 이익 계산 불가', why: '원가나 정산액이 없거나 일부만 있음. 매출판에는 정산액 전체가 이익으로 잡힐 수 있음' }); });
    if (!bad(T, 'products')) { var P = goods(T); [GEN, SEL].forEach(function (c) { var f = function (X) { return X.filter(function (p) { return p.corp === c; }); }, a = f(P.noCost), b = f(P.loss), m = f(P.minus), z = { corp: c, owner: own(c), menu: 'goods', sub: 'cost' }; if (a.length) put(Object.assign({ id: 'pcost|' + c, title: c + ' 재고 있는 상품 ' + a.length + '개 원가 없음', why: '재고 ' + won(sum(a, function (p) { return p.stock; })) + '개' }, z)); if (b.length) put(Object.assign({ id: 'ploss|' + c, title: c + ' 판매가가 원가보다 낮은 상품 ' + b.length + '개', why: b.slice(0, 2).map(function (p) { return p.name; }).join(', ') }, z)); if (m.length) put(Object.assign({ id: 'pminus|' + c, title: c + ' 재고가 마이너스인 상품 ' + m.length + '개', why: m.map(function (p) { return p.sku + ' (' + p.stock + ')'; }).join(', ') }, z)); }); }
    var R = resell(T); [GEN, SEL].forEach(function (c) { var w = R.poizon.filter(function (x) { return x.corp === c && x.tab === 'WAIT_SHIPPING'; }); if (w.length) put({ id: 'ship|' + c, lv: '오늘', corp: c, owner: own(c), menu: 'sales', sub: 'resell', title: c + ' 포이즌 발송 대기 ' + w.length + '건', why: w.slice(0, 2).map(function (x) { return x.name; }).join(', ') }); });
    uniq([prevYm(ym)].concat(yms(store, 'close'))).forEach(function (pv) { var sent = String(cfg['mc_sent_' + pv] || ''); if (/가마감/.test(sent)) put({ id: 'close|' + pv, corp: '전체', menu: 'sales', sub: 'check', title: +pv.slice(5) + '월 마감이 「가마감」 상태예요', why: '메일로 보낸 값 ' + won(num((sent.match(/[\d,]{6,}/) || [0])[0])) + '원, 지금 장부 ' + won(pnl(pick(L, pv + '-01', monthEnd(pv))).sales) + '원' }); });
    return Object.keys(out).map(function (k) { return out[k]; });
  }
  var LV = { '긴급': 0, '오늘': 1, '검토': 2 }, GAP_MIN = 100000;
  /* 근거로 쓰는 원본. 하나라도 못 읽거나 행이 급감했으면 해결 여부를 판단하지 않는다 */
  var DEP = { resell: ['ledger', 'kream', 'config'], st: ['settle', 'bank'], nobank: ['settle', 'bank'], bankpick: ['settle', 'bank'], estcheck: ['ledger', 'settle', 'poizon', 'kream'], nodate: ['ledger'], resellna: ['ledger', 'kream', 'config', 'settle'], ar1: ['ledger', 'settle', 'bank'], basis: ['poizon', 'ledger'], bookpart: ['ledger'], booktwice: ['ledger'], nosettle: ['ledger', 'settle'], hole: ['ledger', 'today'], pay: ['events'], gs: ['events'], gp: ['events'], gsnew: ['events'], gsdone: ['events'], cost: ['ledger'], pcost: ['products'], ploss: ['products'], pminus: ['products'], ship: ['poizon', 'config'], sync: ['config'], sbnold: ['sbn'], bankold: ['bank'], aiold: ['aiReport'], close: ['config', 'ledger'] };
  /* 목록에서 사라진 알림의 판정: fixed(해결 조건을 원본에서 확인) · over(기간 지남·조건 변경, 해결 아님) · unknown(판단 보류) */
  function verdict(T, today, id, s, sh, store) {
    var p = id.split('|'), k = p[0], rest = id.slice(k.length + 1); sh = sh || [];
    if (k === 'shrink') return bad(T, rest) ? 'unknown' : 'over';
    if (/^(src|col|cell)$/.test(k)) return !T[rest] || (k !== 'src' && T[rest].err) ? 'unknown' : 'fixed';
    if (!DEP[k] || DEP[k].some(function (x) { return bad(T, x) || sh.indexOf(x) >= 0; })) return 'unknown';
    var L, x, g;
    if (k === 'resell') { L = ledger(T); g = resellGap(T, L, [p[1]]).filter(function (y) { return y.corp === p[2] && y.pf === '크림'; })[0]; return g && g.src > 0 && g.gap != null && Math.abs(g.gap) <= GAP_MIN ? 'fixed' : 'unknown'; }
    if (k === 'resellna') { g = resellGap(T, ledger(T), [p[1]]).filter(function (y) { return y.corp === p[2] && y.pf === '크림'; })[0]; return g && g.gap != null ? 'fixed' : 'unknown'; }
    if (k === 'basis') { g = resellGap(T, ledger(T), [prevYm(today.slice(0, 7)), today.slice(0, 7)]).filter(function (y) { return y.corp === p[2] && y.pf === p[1]; }); return g.length && g.every(function (y) { return y.gap != null; }) ? 'fixed' : 'unknown'; }
    if (k === 'bookpart' || k === 'booktwice') { x = books(ledger(T))[rest]; return !x ? 'unknown' : k === 'booktwice' ? 'fixed' : s.ref && x.cnt >= +s.ref ? 'fixed' : 'unknown'; }
    if (k === 'ar1') { x = ledger(T).filter(function (y) { return [y.corp, String(y.shop).trim(), y.d, y.row].join('|') === rest; })[0]; return x && x.paid ? 'fixed' : 'unknown'; }
    if (k === 'cost') { x = pnl(pick(ledger(T), p[1] + '-01', monthEnd(p[1]), SEL)); return x.sales > 0 && x.unknownSales <= 0 ? 'fixed' : 'unknown'; }
    if (k === 'close') { x = String(syncAt(T)['mc_sent_' + p[1]] || ''); return /확정/.test(x) && !/가마감/.test(x) ? 'fixed' : 'unknown'; }
    if (k === 'hole') { L = ledger(T); return L.concat(live(T, L, today).rows).some(function (r) { return r.d === p[1] && r.grp === p[2] && (p[3] === '전체' || r.corp === p[3]); }) ? 'fixed' : 'unknown'; }
    if (k === 'st') { x = settlements(T, today, store).rows.filter(function (y) { return y.key === rest; })[0]; return !x ? 'unknown' : x.done ? 'fixed' : x.corp === SEL && x.future && x.amt != null ? 'over' : 'unknown'; }
    if (k === 'pay' || k === 'gs' || k === 'gp') {
      g = gongu(T, today).filter(function (y) { return y.uid === rest; })[0]; if (!g) return 'unknown'; if (g.off) return 'over';
      if (k === 'gs') return g.sales != null ? 'fixed' : 'unknown';
      if (k === 'gp') return !prep(g).length ? 'fixed' : g.ended ? 'over' : 'unknown';
      return /완료|제외/.test(g.sellerOut) ? 'fixed' : g.sellerAmt != null && g.pay && diff(g.pay, today) > 3 ? 'over' : 'unknown';
    }
    if (/^(pcost|ploss|pminus)$/.test(k)) return goods(T).all.some(function (y) { return y.corp === rest; }) ? 'fixed' : 'unknown';
    if (k === 'ship') { x = ymd(syncAt(T)['pzn_synced_' + rest]); return x && x > (s.first || '') ? 'fixed' : 'unknown'; }
    if (/^(sync|sbnold|bankold|aiold)$/.test(k)) return 'fixed';           // 날짜가 없으면 위에서 다시 알림이 뜨므로, 여기 왔다면 새 날짜를 읽은 것
    return 'over';                                                          // 묶음 안내(gsnew·gsdone·nobank·nosettle)는 개별 항목이 따로 판정됨
  }
  /* 예전 번호(late|·ar|)를 새 번호로 옮겨 확인 표시를 잃지 않게 한다 */
  function migrate(st) { Object.keys(st).forEach(function (id) { var m = id.match(/^(late|ar)\|(.+)$/); if (m) { if (!st['st|' + m[2]]) st['st|' + m[2]] = st[id]; delete st[id]; } }); return st; }
  function merge(A, store, today, T) {
    var st = migrate(JSON.parse(JSON.stringify(store || {}))), seen = {}, list = A.map(function (a) {
      seen[a.id] = 1; var s = st[a.id] || (st[a.id] = { first: today });
      if (s.gone) { st[a.id] = s = { first: today, again: 1 }; }                 // 끝났던 문제가 다시 생기면 새 문제로 띄운다(예전 확인 표시는 쓰지 않음)
      if (s.ack && LV[a.lv] < LV[s.lv]) { delete s.ack; s.again = 1; }           // 확인 뒤 더 급해지면 다시 띄움
      s.lv = a.lv; if (a.ref != null) s.ref = String(a.ref); s.title = a.title; s.menu = a.menu; s.owner = a.owner;
      return Object.assign({}, a, { first: s.first, ack: s.ack || '', again: !!s.again, state: s.ack ? '확인함 · 미해결' : '확인 전' });
    }).sort(function (x, y) { return (x.ack ? 1 : 0) - (y.ack ? 1 : 0) || LV[x.lv] - LV[y.lv] || (/^(src|hole)/.test(y.id) ? 1 : 0) - (/^(src|hole)/.test(x.id) ? 1 : 0) || y.amt - x.amt || (x.id < y.id ? -1 : 1); });
    var held = [], solved = [], over = [], sh = T ? shrunk(T, st) : [];
    Object.keys(st).forEach(function (id) {
      if (seen[id] || id.charAt(0) === '#') return; var s = st[id], b = { id: id, title: s.title, owner: s.owner, menu: s.menu, lv: s.lv || '검토', first: s.first, ack: s.ack || '' };
      if (!s.gone) { var v = T ? verdict(T, today, id, s, sh, st) : 'unknown'; if (v === 'unknown') { held.push(Object.assign(b, { state: '확인 불가' })); return; } s.gone = today; s.res = v; }
      if (diff(today, s.gone) > 30) { delete st[id]; return; }
      (s.res === 'over' ? over : solved).push(Object.assign(b, { gone: s.gone, state: s.res === 'over' ? '기간 지남·조건 변경' : '해결됨' }));
    });
    if (T) { WATCH.forEach(function (k) { if (!bad(T, k) && sh.indexOf(k) < 0) st['#n|' + k] = { title: String(T[k].n) }; }); Object.keys(T).forEach(function (k) { if (T[k]) st['#v|' + k] = { title: T[k].err ? '실패' : T[k].n + '행' + (T[k].missing && T[k].missing.length ? ' · 열 ' + T[k].missing.length + '개 없음' : '') + (T[k].cellErr ? ' · 오류 칸 ' + T[k].cellErr : '') }; }); }
    return { list: list, held: held, solved: solved, over: over, store: st };
  }
  /* 확인사항 칸 나누기. 긴급은 확인했든 보류든 접지 않는다: show(펼침) · hot(확인한 긴급) · heldHot(보류 중 긴급) / fold · rest · heldRest(접음) */
  function board(list, held, n) {
    var u = function (a) { return a.lv === '긴급'; }, nu = function (a) { return !u(a); }, open = list.filter(function (a) { return !a.ack; }), seen = list.filter(function (a) { return a.ack; }), cut = Math.max(n, open.filter(u).length);
    open = open.filter(u).concat(open.filter(nu)); return { open: open, show: open.slice(0, cut), fold: open.slice(cut), hot: seen.filter(u), rest: seen.filter(nu), heldHot: held.filter(u), heldRest: held.filter(nu) };
  }
  function ack(store, id, on, when) { var st = JSON.parse(JSON.stringify(store || {})); st[id] = st[id] || {}; if (on) { st[id].ack = when; delete st[id].again; } else delete st[id].ack; return st; }

  /* ---------- 통합 캘린더 ---------- */
  function calendar(T, today, links) {
    var S = settlements(T, today, links), G = gongu(T, today), out = []; out.err = []; out.off = 0; G.forEach(function (g) { if (g.dateErr && !g.off) out.err.push({ corp: SEL, title: g.title, why: g.dateErr, row: g.row }); });
    S.rows.forEach(function (s) { if (s.d) out.push({ a: s.d, b: s.d, t: s.ar ? '거래처 입금' : '플랫폼 정산', corp: s.corp, title: s.who, amt: s.amt, st: s.done ? '입금 확인' : s.paid ? '지급완료 · ' + s.cash : s.st, menu: s.ar ? 'b2b' : 'sales' }); });
    G.forEach(function (g) { if (g.a && !g.off) out.push({ a: g.a, b: g.b, t: '공동구매', corp: SEL, title: g.title, st: g.st || '미확정', menu: 'gongu' }); if (g.pay && g.sellerAmt > 0 && !g.off) out.push({ a: g.pay, b: g.pay, t: '셀러 지급', corp: SEL, title: g.seller, amt: g.sellerAmt, st: g.sellerOut || '미확인', menu: 'gongu' }); });
    [['b2cG', GEN, '취합마감'], ['b2cS', SEL, '행사취합마감일자']].forEach(function (k) { objs(T, k[0]).forEach(function (r) { var has = function (c) { return String(r[c] == null ? '' : r[c]).trim() !== ''; }, a = ymd(r['시작']), b = has('종료') ? ymd(r['종료']) : a, dl = ymd(r[k[2]]), bw; if (!r['채널']) return; if (/취소|미진행|불참|반려|보류/.test(r['상태'])) { out.off++; return; } bw = !has('시작') && !has('종료') ? '' : !a ? '시작일을 읽지 못함' : !b ? '종료일을 읽지 못함' : b < a ? '종료일이 시작일보다 빠름' : has(k[2]) && !dl ? '취합 마감일을 읽지 못함' : ''; if (bw) out.err.push({ corp: k[1], title: r['채널'] + ' · ' + String(r['행사명']).replace(/\s+/g, ' ').trim(), why: bw, row: r._row }); if (!a || !b || b < a) return; out.push({ a: a, b: b, t: '플랫폼 행사', corp: k[1], title: r['채널'] + ' · ' + String(r['행사명']).replace(/\s+/g, ' ').trim(), st: r['상태'], menu: 'sales' }); if (dl) out.push({ a: dl, b: dl, t: '행사 마감', corp: k[1], title: r['채널'] + ' 취합 마감', st: r['상태'], menu: 'sales' }); }); });
    return out.sort(function (x, y) { return x.a < y.a ? -1 : x.a > y.a ? 1 : 0; });
  }

  /* 도매·B2B 거래처: 세금계산서 발행 기준 */
  function partners(L, today) {
    var by = group(L.filter(function (r) { return /도소매|공동구매/.test(r.grp); }), function (r) { return r.corp + '|' + String(r.shop).replace(/주식회사|\(주\)|\s/g, ''); });
    return Object.keys(by).map(function (k) { var X = by[k].sort(function (a, b) { return a.d < b.d ? 1 : -1; }), y = today.slice(0, 7); return { name: X[0].shop, corp: X[0].corp, grp: X[0].grp, n: X.length, amt: sum(X, function (r) { return r.amt; }), mon: sum(X.filter(function (r) { return r.d.slice(0, 7) === y; }), function (r) { return r.amt; }), last: X[0].d, unpaid: sum(X.filter(function (r) { return !r.paid && r.settle > 0; }), function (r) { return r.settle; }), blank: X.filter(function (r) { return !r.paid && r.settle == null; }).length, memo: (X[0].note.split('/').slice(2).join('/') || '').trim() }; }).sort(function (a, b) { return b.amt - a.amt; });
  }

  /* ---------- 연간 대사 (검증용, 확정 손익 아님) ----------
   * 매출 합계는 원장 한 곳에서만 만든다(yearly). 월마감·크림·포이즌·공구·통장은 옆에 놓고 비교만 하고 어디에도 더하지 않는다.
   * 판정은 정해진 말만 쓴다:
   *  일치       양쪽이 다 모였다는 근거가 있고 금액이 같음
   *  실제 0원   행이 있고 금액이 0으로 적혀 있음 (행이 없는 것과 다름)
   *  실제 누락  양쪽이 다 모인 기간에서 원장에 없는 금액이 확인됨
   *  누락 후보  빠졌다고 볼 근거는 있으나 원본을 열어 봐야 함
   *  초과 후보  원장이 더 많거나 두 번 적혔을 수 있음. 지우지 않는다
   *  기준 차이  날짜·금액을 세는 기준이 달라 다르게 나오는 것이 정상
   *  미확인     자료가 없거나 불완전해 어느 쪽인지 말할 수 없음 */
  var AUD = ['실제 누락', '누락 후보', '초과 후보', '미확인', '기준 차이', '실제 0원', '일치'];
  function audit(T, L, S, year, today) {
    var Y = yearly(T, L, year, today, S), R = [], M = Y.months.filter(function (m) { return m.st !== '수집 전'; }), ends = Y.ends;
    var put = function (area, ym, corp, what, st, o) { o = o || {}; R.push({ area: area, ym: ym, corp: corp, what: what, st: st, base: o.base == null ? null : o.base, book: o.nil || o.book == null ? null : o.book, nil: !!o.nil, amt: o.amt == null ? null : o.amt, src: o.src || '', span: o.span || '', why: o.why || '', next: o.next || '', rows: o.rows || [], size: Math.abs(o.amt || o.size || 0) }); }, one = function (v) { return Math.abs(v) >= 1; }, LED = '매출판 「일별입력」';
    var out = { year: year, Y: Y, rows: R, bad: Y.bad, grid: [], cand: [], n: {} }; if (Y.bad) return out;
    /* 1. 원장 자체 */
    Y.lost.rows.forEach(function (r) { put('원장', '', r.corp, r.pf || '채널 모름', '미확인', { amt: r.amt, src: LED, rows: [r.row], why: '날짜를 읽지 못해 어느 달에도 넣지 못함', next: r.row + '행의 날짜를 확인' }); });
    Y.ahead.rows.forEach(function (r) { put('원장', '', r.corp, r.pf || '채널 모름', '미확인', { amt: r.amt, src: LED, rows: [r.row], why: '오늘보다 뒤 날짜(' + r.raw + ')로 적힘', next: r.row + '행의 날짜를 확인' }); });
    M.forEach(function (m) {
      var X = m.rows, no = X.filter(function (r) { return r.amt == null; }); var g = group(no, function (r) { return r.corp + '|' + r.pf; });
      Object.keys(g).forEach(function (k) { put('원장', m.ym, g[k][0].corp, g[k][0].pf, '미확인', { src: LED, rows: g[k].map(function (r) { return r.row; }), why: '매출액이 빈 행 ' + g[k].length + '개. 0원인지 아직 안 적은 것인지 모름', next: '원본 금액을 찾아 채우거나 실제 0원이면 0으로 적기' }); });
      if (m.etc.n) put('원장', m.ym, '확인필요', '법인 모름', '미확인', { amt: m.etc.known, src: LED, rows: X.filter(function (r) { return r.corp !== SEL && r.corp !== GEN; }).map(function (r) { return r.row; }), why: '법인을 알 수 없는 행 ' + m.etc.n + '개', next: '쇼핑몰ID로 법인을 확인' });
      [['sel', SEL], ['gen', GEN]].forEach(function (k) { var c = m[k[0]]; if (!c.n && c.st !== '수집 전') put('원장', m.ym, k[1], '전체', '미확인', { src: LED, span: m.ym, why: '이 달 행이 하나도 없음. 매출이 없던 것인지 안 적은 것인지 모름', next: '이 달 판매가 있었는지 확인' }); else if (c.n && c.amt === 0 && !c.negN) put('원장', m.ym, k[1], '전체', '실제 0원', { book: 0, src: LED, why: '행 ' + c.n + '개가 모두 0으로 적혀 있음' }); });
      var gap = X.some(function (r) { return r.grp === '사방넷'; }) ? m.gap : []; if (gap.length) put('원장', m.ym, '전체', '사방넷', '누락 후보', { src: LED, span: spans(gap), why: '사방넷 행이 하나도 없는 날 ' + gap.length + '일', next: '사방넷 관리자에서 그날 주문이 있었는지 확인' });
    });
    Y.ch.forEach(function (c) {
      var U = c.m.filter(Boolean), avg = U.length ? c.known / U.length : 0, nm = c.pf + (c.id ? ' (' + c.id + ')' : ''), inv = /도소매|공동구매/.test(c.grp); if (inv || avg < 1 || c.pf.indexOf('크림') >= 0 || c.pf.indexOf('포이즌') >= 0) return;      // 세금계산서는 달마다 있는 것이 아니라 빈 달을 누락으로 보지 않는다. 크림·포이즌은 판매 원본과 직접 비교하는 표에서 본다
      /* 이어서 팔리던 채널만 누락 후보. 절반 넘게 비는 채널은 원래 드문드문 팔린 것인지 알 수 없어 한 줄로 묶어 미확인 */
      if (c.holes.length && U.length <= c.holes.length) { put('원장', year + '-' + p2(c.holes[0]), c.corp, nm, '미확인', { src: LED, size: avg, span: c.holes.join('·') + '월', why: '행이 있는 달 ' + U.length + '개, 사이에 빈 달 ' + c.holes.length + '개. 드문드문 팔린 채널인지 빠진 것인지 모름', next: '필요하면 판매처 관리자에서 확인' }); return; }
      c.holes.forEach(function (i) { put('원장', year + '-' + p2(i), c.corp, nm, '누락 후보', { src: LED, size: avg, span: i + '월 전체', why: '앞뒤 달에는 있는데 이 달만 행이 없음 (평소 월 ' + man(avg) + '원)', next: '판매처 관리자에서 ' + i + '월 매출을 확인' }); });
      if (c.stop && U.length >= 3) put('원장', year + '-' + p2(Math.min(12, c.cut || c.stop)), c.corp, nm, '누락 후보', { src: LED, size: avg, span: md(c.last) + ' 뒤', why: '이어지던 기록이 ' + md(c.last) + '에 끊김 (평소 월 ' + man(avg) + '원)', next: '판매를 멈춘 것인지 수집이 멈춘 것인지 확인' });
    });
    /* 겹쳐 보이는 행. 수정 세금계산서는 한 거래에 여러 장이 정상이므로 승인번호로 확인하기 전에는 지우지 않는다 */
    Y.dup.forEach(function (d) { put('원장', d.d.slice(0, 7), d.corp, d.pf, '초과 후보', { amt: d.amt, src: LED, rows: d.rows, span: d.d, why: '날짜·계정·금액·건수(계산서는 승인번호)가 같은 행 ' + d.rows.length + '개', next: '원본 주문이나 계산서를 열어 같은 거래인지 확인. 확인 전에는 지우지 않기' }); });
    var inv = [].concat.apply([], M.map(function (m) { return m.rows; })).filter(function (r) { return /도소매|공동구매/.test(r.grp) && r.amt; }), ig = group(inv, function (r) { return [r.corp, coreName(r.shop), Math.abs(r.amt)].join('|'); });
    Object.keys(ig).forEach(function (k) { var Q = ig[k]; if (Q.length < 2 || !coreName(Q[0].shop)) return; var no = Q.map(function (r) { var v = invoice(r.note); return v ? v.no : ''; }), miss = no.filter(function (x) { return !x; }).length, uniq = no.filter(function (x, i) { return x && no.indexOf(x) === i; }).length, neg = Q.filter(function (r) { return r.amt < 0; }).length; if (!miss && uniq === Q.length) return; if (!miss && !neg) return;      // 번호가 모두 다르면 서로 다른 계산서. 같은 번호는 위의 「겹쳐 보이는 행」에서 이미 알린다
      put('원장', Q[0].d.slice(0, 7), Q[0].corp, Q[0].shop, '미확인', { amt: Math.abs(Q[0].amt), src: LED, rows: Q.map(function (r) { return r.row; }), span: Q.map(function (r) { return r.d; }).sort().filter(function (d, i, A) { return A.indexOf(d) === i; }).map(md).join('·'), why: '같은 거래처·같은 금액 계산서 ' + Q.length + '장' + (neg ? ' (수정분 음수 ' + neg + '장)' : '') + ', 승인번호 없는 것 ' + miss + '장', next: '홈택스에서 승인번호를 확인. 서로 다른 번호면 모두 정상, 확인 전에는 지우지 않기' }); });
    /* 2. 월마감 */
    var CL = {}; Y.closing.forEach(function (c) { CL[c.ym] = 1; [['sel', SEL], ['gen', GEN]].forEach(function (k) {
      var o = c[k[0]], why = c.why.filter(function (q) { return q.corp === k[1]; }).map(function (q) { return q.mall + ' ' + (q.amt > 0 ? '+' : '') + won(q.amt) + ' ' + q.name; }).join(' · '), x = { base: o.close, book: o.book, amt: o.diff, src: '셀렉트인 OPS DB 「월마감이력」', span: c.note };
      if (o.close == null && o.book != null) { x.why = '월마감 기록에 이 법인 금액이 비어 있음'; x.next = '그 달 마감 메일에서 금액을 확인'; put('월마감', c.ym, k[1], '합계', '미확인', x); return; }
      if (o.diff == null) { x.why = o.miss.join(' · ') || '비교할 값이 비어 있음'; x.next = '원장의 빈 곳을 먼저 채우기'; put('월마감', c.ym, k[1], '합계', '미확인', x); return; }
      if (!one(o.diff)) { if (c.gap) { x.why = '금액은 같지만 사방넷 행이 없는 날 ' + c.gap + '일이 있음'; x.next = '빈 날의 주문을 확인'; } put('월마감', c.ym, k[1], '합계', c.gap ? '미확인' : o.book === 0 ? '실제 0원' : '일치', x); return; }
      if (one(o.fix)) put('월마감', c.ym, k[1], '마감 뒤 바뀐 분', '기준 차이', { base: o.close, book: o.book, amt: o.fix, src: x.src, span: x.span, why: why, next: '마감 뒤 반영분이라 조치 없음. 확정본이 필요하면 다시 마감' });
      if (one(o.unk)) put('월마감', c.ym, k[1], '원인 모름', '미확인', { base: o.close, book: o.book, amt: o.unk, src: x.src, span: x.span, why: '차이의 원인을 자료에서 찾지 못함' + (c.noMall ? ' (채널별 마감값 없음)' : c.malls.length ? '. 채널별로는 ' + c.malls.filter(function (q) { return q.amt != null; }).sort(function (a, b) { return Math.abs(b.amt) - Math.abs(a.amt); }).slice(0, 4).map(function (q) { return q.mall + ' ' + (q.amt > 0 ? '+' : '') + won(q.amt); }).join(', ') : ''), next: '차이가 큰 채널부터 마감 때 자료와 지금 원장을 맞춰 보기' });
    }); });
    M.forEach(function (m) { if (!CL[m.ym] && m.rows.length) put('월마감', m.ym, '전체', '합계', '미확인', { book: m.all.amt, src: '셀렉트인 OPS DB 「월마감이력」', why: '이 달의 월마감 기록이 없음', next: m.ym === today.slice(0, 7) || monthEnd(m.ym) >= add(today, -8) ? '월마감 뒤 다시 확인' : 'OPS 월 마감 기능이 생기기 전이면 원장만 기준으로 사용' }); });
    /* 3·4. 크림 구매확정(정산일), 포이즌 */
    Y.resell.forEach(function (g) {
      var kr = g.pf === '크림', x = { base: g.src, book: g.book, amt: g.gap, src: '셀렉트인 OPS DB 「' + (kr ? '크림' : '포이즌') + '판매」', span: g.asOf ? md(g.ym + '-01') + '~' + md(g.asOf) : '', why: g.why || g.basis.join(' · ') }, a = g.pf;
      var has = L.some(function (r) { return r.grp === '리셀' && r.corp === g.corp && r.pf.indexOf(a) >= 0 && r.d.slice(0, 7) === g.ym; }); x.nil = !has && !/장부를 읽지/.test(g.why);      // 원장에 행이 없는 것은 0원이 아니다
      if (!kr && x.base == null) x.base = g.ops != null ? g.ops : g.opsKnown;
      if (!has && x.base > 0 && !/장부를 읽지/.test(g.why) && g.gap == null && !g.sure) { x.book = null; x.amt = x.base; x.why = '판매 원본에는 판매가 있는데 원장에는 이 달 ' + a + ' 행이 하나도 없음' + (kr ? '' : '. 원본은 주문일 기준이라 금액은 달라질 수 있음'); x.next = '원장에 ' + a + ' 매출을 적어야 하는지 확인'; put(a, g.ym, g.corp, '판매', '누락 후보', x); return; }
      if (g.st === '비교 보류') { x.next = kr ? '원장의 크림 날짜 기준을 확인' : '장부는 주문일, 정산은 거래성공일이라 금액이 달라도 누락이 아님. 거래성공일을 모은 뒤 비교'; x.amt = null; put(a, g.ym, g.corp, '판매', '기준 차이', x); return; }
      if (g.gap != null) { x.next = one(g.gap) ? g.gap > 0 ? '원장에 이 금액을 추가할지 확인' : '원장에 두 번 적혔거나 취소된 주문이 남았는지 확인' : ''; put(a, g.ym, g.corp, '판매', !one(g.gap) ? g.src === 0 && g.book === 0 ? '실제 0원' : '일치' : g.gap > 0 ? '실제 누락' : '초과 후보', x); return; }
      if (g.sure && one(g.sure.gap)) put(a, g.ym, g.corp, '판매', g.sure.gap > 0 ? '실제 누락' : '초과 후보', { base: g.sure.src, book: g.sure.book, nil: x.nil, amt: g.sure.gap, src: x.src, span: md(g.ym + '-01') + '~' + md(g.sure.to), why: '이 기간은 원본이 다 모인 것이 확인됨', next: g.sure.gap > 0 ? '원장에 이 금액을 추가할지 확인' : '원장에 두 번 적혔는지 확인' });
      var more = g.src != null && g.book != null ? g.src - g.book - (g.sure ? g.sure.gap : 0) : null, none = g.src > 0 && (g.bookN === 0 || g.book == null && !/장부/.test(g.why));
      if (g.sure) { x.base = x.book = null; x.span = md(add(g.sure.to, 1)) + '부터'; } x.amt = none ? g.src : more; x.next = none ? '원장에 이 달 ' + a + ' 행이 있어야 하는지 확인' : a + ' 판매자센터를 다시 동기화한 뒤 비교'; if (more != null && !one(more)) { x.why = '금액은 같음. ' + x.why; x.next = ''; } put(a, g.ym, g.corp, g.sure ? '나머지 기간' : '판매', none || (more != null && more >= 1) ? '누락 후보' : '미확인', x);
    });
    Y.kb.length && M.forEach(function (m) { if (!m.rows.length) return; [SEL, GEN].forEach(function (c) { var b = kreamBasis(T, m.ym, c); if (!b.sd.all.n && !b.pd.all.n) return; if (b.sd.all.amt != null && b.pd.all.amt != null && one(b.sd.all.amt - b.pd.all.amt)) put('크림', m.ym, c, '정산일 ↔ 지급예정일', '기준 차이', { base: b.pd.all.amt, book: b.sd.all.amt, amt: b.sd.all.amt - b.pd.all.amt, src: '셀렉트인 OPS DB 「크림판매」', why: '구매확정된 달과 돈이 나가는 달이 다름. 원장은 구매확정(정산일) 기준', next: '조치 없음' }); }); });
    /* 5. 공구: 일정시트의 매출은 총 판매액, 원장은 세금계산서(정산 금액)라 금액끼리 빼지 않는다 */
    var GS = '공구 일정시트 「일정」'; if (bad(T, 'events')) put('공구', '', SEL, '전체', '미확인', { src: GS, why: '일정시트를 읽지 못함', next: '연결을 확인' });
    else { var G = gongu(T, today).filter(function (g) { return !g.off && g.b && g.b < today && eventState(g.st) === 'ok'; }); M.forEach(function (m) {
      var Q = G.filter(function (g) { return g.b.slice(0, 7) === m.ym; }), B = m.rows.filter(function (r) { return r.grp === '공동구매'; }), nx = M[m.i] ? M[m.i].rows.filter(function (r) { return r.grp === '공동구매'; }).length : 0, blank = Q.filter(function (g) { return g.sales == null; }); if (!Q.length && !B.length) return;
      var x = { base: Q.length ? sum(Q, function (g) { return g.sales; }) : null, book: B.length ? cell(B).amt : null, src: GS, span: '끝난 공구 ' + Q.length + '건 · 원장 계산서 ' + B.length + '장' };
      if (Q.length && !B.length && !nx) { x.why = '끝난 공구가 있는데 이 달과 다음 달 원장에 공동구매 계산서가 없음'; x.next = '거래처 세금계산서가 발행됐는지, 원장에 적혔는지 확인'; put('공구', m.ym, SEL, '계산서', '누락 후보', x); }
      else { x.why = '일정시트는 총 판매액, 원장은 세금계산서 금액이라 서로 빼지 않음'; x.next = '공구별 계산서를 하나씩 연결해야 비교할 수 있음'; put('공구', m.ym, SEL, '금액', '기준 차이', x); }
      if (blank.length) { var old = blank.filter(function (g) { return diff(today, g.b) > 14; }); put('공구', m.ym, SEL, '매출 빈칸', old.length ? '누락 후보' : '미확인', { src: GS, rows: blank.map(function (g) { return g.row; }), why: '끝났는데 매출이 빈 공구 ' + blank.length + '건', next: '셀러나 거래처에서 판매액을 받아 일정시트에 적기' }); }
    }); }
    /* 6. 통장: 정산일정(플랫폼이 알려준 지급) ↔ 통장 입금. 매출과는 비교하지 않는다 */
    var BS = '셀렉트인 OPS DB 「정산일정」·「통장내역」', B2 = S && S.bank, sr = S ? S.rows.filter(function (s) { return !s.ar; }) : [];
    if (!S || bad(T, 'settle') || bad(T, 'bank')) put('통장', '', '전체', '전체', '미확인', { src: BS, why: '정산일정이나 통장내역을 읽지 못함', next: '연결을 확인' });
    else M.forEach(function (m) { [SEL, GEN].forEach(function (c) {
      var k = c === SEL ? 'sel' : 'gen', Q = sr.filter(function (s) { return s.corp === c && s.d.slice(0, 7) === m.ym; }); if (!Q.length && !m[k].n) return;
      if (c === GEN) { put('통장', m.ym, c, '입금', '미확인', { base: Q.length && Q.every(function (s) { return s.amt != null; }) ? sum(Q, function (s) { return s.amt; }) : null, src: BS, why: '겐더샵 통장은 조회 권한이 없음', next: '통장 거래내역 엑셀을 받으면 비교 가능' }); return; }
      if (!Q.length) { put('통장', m.ym, c, '입금', '미확인', { src: BS, why: '이 달에 지급된 정산 기록이 없음. 0원이라는 뜻이 아님', next: '플랫폼별 정산 내역을 정산일정에 모으기' }); return; }
      var by = group(Q, function (s) { return s.cash; }); Object.keys(by).forEach(function (q) { var Z = by[q], all = Z.every(function (s) { return s.amt != null; }), amt = all ? sum(Z, function (s) { return s.amt; }) : null, x = { base: amt, src: BS, rows: Z.map(function (s) { return s.row; }), span: Z.map(function (s) { return s.ch + ' ' + md(s.d); }).join(', ') };
        if (q === '입금 확인') { x.book = sum(Z, function (s) { return s.bank; }); x.amt = x.book - amt; x.why = Z.length + '건 통장에서 확인' + (one(x.amt) ? '. 차이는 이체 수수료로 봄' : ''); put('통장', m.ym, c, q, '일치', x); return; }
        x.why = Z.length + '건 · ' + (Z.map(function (s) { return s.maybe; }).filter(function (v, i, A) { return v && A.indexOf(v) === i; }).slice(0, 2).join(' / ') || { '입금 미확인': '지급일이 지났는데 통장에서 찾지 못함', '통장자료 없음': '통장내역이 이 날짜까지 없음' + (B2.to ? ' (마지막 ' + md(B2.to) + ')' : ''), '지급 전': '아직 지급일 전', '금액 미등록': '정산 금액이 비어 있음' }[q] || q); x.amt = q === '입금 미확인' ? amt : null;
        x.next = { '입금 미확인': '통장과 플랫폼 정산 내역을 함께 열어 확인', '통장자료 없음': '통장 거래내역을 최신까지 올리기', '입금 후보': '이 입금이 맞는지 직접 고르기', '확인 필요': '연결된 입금을 다시 고르기', '금액 미등록': '정산일정에 금액 적기' }[q] || ''; put('통장', m.ym, c, q, q === '입금 미확인' ? '누락 후보' : '미확인', x); });
    }); });
    /* 월별 판정판: 칸마다 가장 급한 판정 하나 */
    var AR = ['원장', '월마감', '크림', '포이즌', '공구', '통장']; out.areas = AR;
    out.grid = M.map(function (m) { var o = { ym: m.ym, i: m.i, c: {} }; AR.forEach(function (a) { [SEL, GEN].forEach(function (c) { var Q = R.filter(function (r) { return r.area === a && r.ym === m.ym && (r.corp === c || (r.corp !== SEL && r.corp !== GEN)); }).map(function (r) { return AUD.indexOf(r.st); }).sort(function (x, y) { return x - y; }); o.c[a + '|' + c] = Q.length ? AUD[Q[0]] : a === '원장' && m.rows.length ? '특이 없음' : ''; }); }); return o; });
    AUD.forEach(function (s) { out.n[s] = R.filter(function (r) { return r.st === s; }).length; });
    out.cand = R.filter(function (r) { return /누락|후보/.test(r.st); }).sort(function (a, b) { return AUD.indexOf(a.st) - AUD.indexOf(b.st) || b.size - a.size || (a.ym < b.ym ? -1 : 1); });
    /* 이익: 원가·정산액이 모든 행에 있을 때만 확정. 아니면 얼마만큼 확인됐는지만 말한다 */
    out.pl = ['sel', 'gen', 'all'].reduce(function (o, k) { o[k] = M.map(function (m) { var p = Y.pl[k].m[m.i - 1], Q = m.rows.filter(function (r) { return k === 'all' || r.corp === (k === 'sel' ? SEL : GEN); }), ok = Q.length > 0 && Q.every(canProfit) && !Y.lost.n; return { ym: m.ym, i: m.i, n: p.n, sales: p.noAmt ? null : p.sales, known: p.known, cover: p.cover, profit: ok ? p.profit : null, no: Q.filter(function (r) { return !canProfit(r); }).length }; }); return o; }, {});
    return out;
  }
  function spans(D) { var o = [], a = '', b = ''; D.concat(['']).forEach(function (d) { if (b && d && add(b, 1) === d) { b = d; return; } if (a) o.push(a === b ? md(a) : md(a) + '~' + md(b)); a = b = d; }); return o.join(', '); }

  /* ---------- 교차 검증표 ---------- */
  /* 검산. 한쪽이라도 비었거나 못 읽었으면 「일치」가 아니라 「확인 불가」 */
  function checks(T, today) {
    var L = ledger(T), D = {}, out = [], no = bad(T, 'ledger') || !L.length, lost = no ? 0 : lostRows(T).length, end = L.map(function (r) { return r.d; }).sort().pop() || '', hole = function (p) { return p.noAmt ? '매출액이 빈 행 ' + p.noAmt + '개라 합계를 확정할 수 없음' : lost ? '날짜를 읽지 못한 장부 행 ' + lost + '개가 있어 확정할 수 없음' : ''; };
    var put = function (name, a, b, note, why, unit) { var u = why || (no ? '장부를 읽지 못했거나 비어 있음' : a == null || b == null ? '비교할 값이 비어 있음' : ''); out.push({ name: name, a: a, b: no ? null : b, st: u ? '확인 불가' : Math.abs(a - b) < 1 ? '일치' : '차이', ok: !u && Math.abs(a - b) < 1, note: u || note, unit: unit }); };
    ((T.dash && T.dash.raw) || []).forEach(function (r) { D[String(r[0]).trim()] = r[1]; });
    var a = ymd(D['월초']), b = ymd(D['기준일(확정)']), M = a && b ? pick(L, a, b) : [], P = pnl(M), w1 = bad(T, 'dash') ? '매출판 대시보드를 읽지 못함' : !a || !b ? '매출판 대시보드의 기준일이 비어 있음' : !M.length ? '이 기간의 장부가 비어 있음' : '';
    var miss = P.noAmt ? ' · 매출액이 빈 행 ' + P.noAmt + '개' : '';
    put('월누적 매출: 매출판 대시보드 ↔ OPS 2.0 재계산', nul(D['월누적 매출']), w1 ? null : P.sales, a + ' ~ ' + b, w1 || hole(P));
    put('월누적 이익: 매출판 표시 ↔ 원가 확인분만', nul(D['월누적 이익']), w1 ? null : P.profit, '원가가 없거나 일부만 있는 매출 ' + won(P.unknownSales) + '원이 매출판에서는 이익으로 잡힘' + miss, w1 || hole(P) || (M.every(canProfit) ? '' : '원가나 정산액이 없는 행 ' + M.filter(function (r) { return !canProfit(r); }).length + '개(매출 ' + won(P.unknownSales) + '원)가 있어 확인분만 계산함. 매출판에서는 이익으로 잡힘'));
    if (bad(T, 'closing')) put('월마감 이력 ↔ 지금 장부', null, null, '', '월마감 이력을 읽지 못함');
    objs(T, 'closing').forEach(function (r) { var X = L.filter(function (x) { return x.d.slice(0, 7) === r['월']; }); var p = pnl(X), ym = String(r['월'] || '').trim(); put(r['월'] + ' 월마감 이력 ↔ 지금 장부', nul(r['합계']), X.length ? p.sales : null, r['기록'], X.length ? hole(p) || (/^\d{4}-\d{2}$/.test(ym) && end < monthEnd(ym) ? '장부가 ' + md(end) + '까지만 있음' : '') : '장부에 이 달 행이 없음'); });
    var can = L.filter(function (r) { return canProfit(r) && r.profit != null; }), off = can.filter(function (r) { return Math.abs(r.settle - r.cost - r.etc - r.profit) > 1; }), skip = L.length - can.length;
    put('장부 행 계산식 (정산액 − 원가 − 기타 = 이익)', can.length || null, can.length ? can.length - off.length : null, (off.length ? '어긋난 행 ' + off.slice(0, 5).map(function (r) { return r.row; }).join(', ') : '계산할 수 있는 행 전체 일치') + (skip ? ' · 값이 비어 계산 못 한 행 ' + won(skip) + '개' : ''), skip && !off.length && can.length ? '원가·정산액 등이 비어 계산 못 한 행 ' + won(skip) + '개. 계산한 ' + won(can.length) + '행은 일치' : '', '행');
    return out;
  }

  return { SEL: SEL, GEN: GEN, JIN: JIN, KIM: KIM, num: num, nul: nul, canProfit: canProfit, ymd: ymd, add: add, diff: diff, md: md, biz: biz, monthEnd: monthEnd, prevYm: prevYm, won: won, man: man, sum: sum, group: group, objs: objs, bad: bad, ledger: ledger, pnl: pnl, pick: pick, live: live, feeds: feeds, holes: holes, accounts: accounts, unit: unit, resell: resell, resellGap: resellGap, resellSale: resellSale, seasonPlan: seasonPlan, leadPlan: leadPlan, LEADS: LEADS, kindOf: kindOf, eventsOf: eventsOf, igHandle: igHandle, postState: postState, rawState: rawState, eventState: eventState, sellerIds: sellerIds, sellerReport: sellerReport, brandKey: brandKey, catOf: catOf, rangeOf: rangeOf, dayBasis: dayBasis, resellDay: resellDay, yearly: yearly, sureGap: sureGap, kreamBasis: kreamBasis, lostRows: lostRows, sdate: sdate, invoice: invoice, syncAt: syncAt, settlements: settlements, receivables: receivables, estFuture: estFuture, channel: channel, link: link, gongu: gongu, sellers: sellers, goods: goods, turnover: turnover, monitor: monitor, overseas: overseas, alerts: alerts, merge: merge, verdict: verdict, board: board, ack: ack, calendar: calendar, checks: checks, audit: audit, AUD: AUD, partners: partners };
});
