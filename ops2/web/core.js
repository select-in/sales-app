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
  function ymd(v) { var m = String(v || '').match(/(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/); return m ? m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) : ''; }
  function add(d, k) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((Date.parse(a) - Date.parse(b)) / 864e5); }
  function md(d) { return d ? +d.slice(5, 7) + '/' + +d.slice(8, 10) : ''; }
  function monthEnd(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10); }
  function prevYm(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 2, 1)).toISOString().slice(0, 7); }
  function biz(d) { for (var i = 0; i < 12; i++) { var w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w !== 6 && HOL.indexOf(d) < 0) return d; d = add(d, 1); } return d; }
  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function man(n) { var a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e8 ? s + (a / 1e8).toFixed(2) + '억' : a >= 1e4 ? s + Math.round(a / 1e4).toLocaleString('ko-KR') + '만' : s + won(a); }
  function sum(L, f) { return L.reduce(function (t, x) { return t + (f(x) || 0); }, 0); }
  function group(L, f) { var o = {}; L.forEach(function (x) { var k = f(x); (o[k] = o[k] || []).push(x); }); return o; }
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
      return { d: ymd(r['날짜']), corp: r['법인'] || '확인필요', ch: r['채널'], grp: grp, pf: pf, shop: r['쇼핑몰'], id: acct(r['쇼핑몰ID']), cnt: num(r['주문건수']), amt: nul(r['매출액']),
        cost: plus(r['매입원가']), part: !!part && num(part[1]) < num(part[2]), etc: num(r['기타비용']), fee: nul(r['수수료']), feeReal: String(r['실제수수료(선택)'] || '') !== '', settle: nul(r['정산예정액']), profit: nul(r['이익']), pay: ymd(r['입금예정일']), paid: String(r['입금확인(Y)']).trim().toUpperCase() === 'Y', note: note, row: r._row };
    }).filter(function (r) { return r.d && r.corp !== '제외'; });
  }
  /* 이익은 원가가 전부 있고 정산액도 있는 행만. 하나라도 비면 0으로 채우지 않고 「계산 못 함」으로 뺀다 */
  function canProfit(r) { return r.cost != null && !r.part && r.settle != null && r.amt != null; }
  function pnl(L) {
    var known = L.filter(canProfit), S = function (X, k) { return sum(X, function (r) { return r[k]; }); }, sales = S(L, 'amt'), ks = S(known, 'amt'), ns = L.filter(function (r) { return r.settle == null; });
    return { sales: sales, orders: S(L, 'cnt'), fee: S(L, 'fee'), settle: ns.length === L.length && L.length ? null : S(L, 'settle'), noSettle: ns.length, noSettleSales: S(ns, 'amt'), noAmt: L.filter(function (r) { return r.amt == null; }).length, cost: known.length ? S(known, 'cost') : null,
      profit: known.length ? sum(known, function (r) { return r.settle - r.cost - r.etc; }) : null, knownSales: ks, unknownSales: sales - ks, partSales: S(L.filter(function (r) { return r.part; }), 'amt'), cover: sales ? ks / sales : null, sheetProfit: S(L, 'profit') };
  }
  function pick(L, a, b, corp) { return L.filter(function (r) { return r.d >= a && r.d <= b && inCorp(r, corp); }); }

  /* 실시간(오늘현황) + 장부(일별입력) 합치기. 같은 주문을 가리키는 단위 = 날짜·채널그룹·법인·플랫폼·판매계정
   *  - 장부에 같은 단위가 있으면 장부 값만 쓴다(이중 합산 방지). 다른 법인·계정 행이 있다는 이유로 빼지 않는다(누락 방지)
   *  - 실시간에 같은 단위가 두 번 있으면 가장 늦게 갱신된 것 하나만
   *  - 날짜는 표 윗줄의 「오늘」이 아니라 행마다 적힌 주문일 */
  function hm(v) { var m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? p2(m[1]) + ':' + m[2] : ''; }      // 9:05 와 10:00 을 글자로 비교하면 순서가 뒤집혀 자릿수를 맞춘다
  function unit(r) { return [r.d, r.grp, r.corp, r.pf, r.id].join('|'); }
  function live(T, L, today) {
    var book = {}, best = {}, dup = 0, out = [], differ = [];
    L.forEach(function (r) { var k = unit(r), b = book[k] || (book[k] = { amt: 0, cnt: 0 }); b.amt += r.amt || 0; b.cnt += r.cnt; });
    objs(T, 'today').forEach(function (r) {
      var d = ymd(r['날짜']); if (r['기준'] !== '주문' || !d || d > today || r['법인'] === '제외') return;
      var x = { d: d, corp: r['법인'] || '확인필요', grp: r['채널'] === '사방넷' ? '사방넷' : '스마트스토어', pf: String(r['플랫폼'] || '').trim(), id: acct(r['쇼핑몰ID']), cnt: num(r['건수']), amt: nul(r['매출']), at: hm(r['갱신시각']), row: r._row }, k = unit(x), o = best[k];
      if (o) dup++; if (!o || x.at > o.at || (x.at === o.at && x.row > o.row)) best[k] = x;
    });
    Object.keys(best).forEach(function (k) { var x = best[k], b = book[k]; if (!b) out.push(x); else if (x.amt != null && Math.abs(b.amt - x.amt) >= 1) differ.push({ d: x.d, corp: x.corp, pf: x.pf, id: x.id, live: x.amt, book: b.amt }); });
    return { rows: out, dup: dup, differ: differ, date: out.map(function (r) { return r.d; }).sort().pop() || '' };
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
    var corpOf = {}, amt = {}; L.concat(V.rows).forEach(function (r) { if (!r.id) return; corpOf[r.id] = r.corp; if (r.d === d) amt[r.pf + '|' + r.id] = (amt[r.pf + '|' + r.id] || 0) + (r.amt || 0); });
    return objs(T, 'sbn').map(function (r) {
      var id = acct(r['로그인ID']), k = r['쇼핑몰'] + '|' + id, o = ymd(r['마지막주문수집']), chk = ymd(r['동기화']), msg = String(r['메시지'] || '').trim(), res = String(r['주문수집결과'] || '').trim();
      return { mall: r['쇼핑몰'], id: id, corp: corpOf[id] || '확인필요', last: r['마지막주문수집'] || '', chk: r['동기화'] || '', amt: amt[k] != null ? amt[k] : null, msg: msg,
        st: amt[k] != null ? '매출 있음' : !chk || chk < d ? '확인 불가' : msg || (o && res && res !== '1') ? '수집 실패' : !o ? '수집 기록 없음' : o < d ? '갱신 지연' : o === d && d < T0 ? '일부 시간만 수집' : '실제 0원' };
    });
  }

  /* ---------- 크림·포이즌 ---------- */
  function resell(T) {
    var K = objs(T, 'kream').map(function (r) { return { pf: '크림', corp: r['계정'], no: r['주문번호'], st: r['상태'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['옵션'], amt: plus(r['판매가']), fee: nul(r['수수료']), pay: plus(r['정산액']), od: ymd(r['주문일']), sd: ymd(r['정산일']), pd: ymd(r['지급예정일']) }; });
    var P = objs(T, 'poizon').map(function (r) { return { pf: '포이즌', corp: r['계정'], no: r['주문번호'], st: r['상태'], tab: r['탭'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['사이즈'], amt: plus(r['판매가']), fee: nul(r['수수료']), pay: plus(r['정산액']), od: ymd(r['주문일']), due: ymd(r['발송기한']) }; });
    return { kream: K, poizon: P };
  }
  /* 매출로 세는 기준: 크림 = 정산일 기준 「정산 대기+지급완료」(10월까지 장부와 원 단위 일치로 확인), 포이즌 = 주문일 기준 「거래 성공」(장부와 기준이 달라 참고값) */
  function resellSale(x) { return x.pf === '크림' ? /정산 대기|지급완료/.test(x.st) && x.sd : x.st === '거래 성공' && x.od; }
  function resellDay(x) { return x.pf === '크림' ? x.sd : x.od; }
  function resellGap(T, L, yms) {
    var R = resell(T), all = R.kream.concat(R.poizon).filter(resellSale), out = [];
    yms.forEach(function (ym) { [GEN, SEL].forEach(function (corp) { ['크림', '포이즌'].forEach(function (pf) {
      var src = all.filter(function (x) { return x.pf === pf && x.corp === corp && resellDay(x).slice(0, 7) === ym; }), book = L.filter(function (r) { return r.grp === '리셀' && r.corp === corp && r.pf.indexOf(pf) >= 0 && r.d.slice(0, 7) === ym; });
      var s = sum(src, function (x) { return x.amt; }), b = sum(book, function (x) { return x.amt; });
      if (s || b) out.push({ ym: ym, corp: corp, pf: pf, src: s, book: b, gap: s - b, n: src.length, exact: pf === '크림' });
    }); }); });
    return out;
  }
  function syncAt(T) {
    var o = {}; objs(T, 'config').forEach(function (r) { o[r['키']] = r['값']; });
    return o;
  }

  /* ---------- 정산: 예정 / 확정 / 실입금을 따로 ---------- */
  var BANK_KEY = [[/크림/, /kream|크림/i], [/포이즌/, /poizon|포이즌/i], [/에이블리/, /에이블리/], [/퀸잇/, /퀸잇/], [/롯데온/, /롯데온/], [/쿠팡/, /쿠팡/], [/스마트스토어|네이버/, /스마트스토어|네이버/], [/크로켓/, /크로켓/], [/옥션/, /옥션/], [/지마켓/, /지마켓/], [/카카오|지그재그/, /카카오|지그재그/], [/토스/, /토스쇼핑/], [/떠리몰/, /떠리몰/], [/T ?deal/i, /t ?deal|티딜/i]];
  var PLATFORM = /크림|포이즌|에이블리|퀸잇|롯데온|쿠팡|스마트스토어|네이버|크로켓|옥션|지마켓|카카오|지그재그|떠리몰|T ?deal|토스|댄블|브랜디|하프클럽|패션플러스|룩핀|셀러허브|머스트잇|쇼핑엔티|SK스토아|GS ?shop|홈&쇼핑|알파쇼핑|11번가/i;   // 이 목록에 없는 이름은 거래처로 본다
  var FEE_MAX = 1000;                                    // 이체 수수료로 볼 수 있는 최대 차이(입금이 더 적을 때만)
  function coreName(v) { return String(v || '').replace(/\(주\)|㈜|주식회사|유한회사|\s/g, '').toLowerCase(); }
  function bank(T) {
    var seen = {}, B = objs(T, 'bank').map(function (r) { return { id: String(r['ID'] || ''), corp: r['법인'], d: ymd(r['일자']), in: num(r['입금']), out: num(r['출금']), memo: String(r['적요'] || ''), mark: String(r['매칭'] || '').trim(), row: r._row }; })
      .filter(function (b) { if (!b.d || (b.id && seen[b.id])) return false; if (b.id) seen[b.id] = 1; return true; });
    var ds = B.map(function (b) { return b.d; }).sort(); return { rows: B, from: ds[0] || '', to: ds[ds.length - 1] || '' };
  }
  /* 정산 ↔ 통장. 「서로에게 후보가 하나뿐」일 때만 입금 확인으로 본다. 후보가 여럿이거나 이름을 알 수 없으면 확정하지 않고 확인 필요로 남긴다 */
  function match(L, B) {
    var S = L.filter(function (s) { return s.corp === SEL && s.d && s.amt > 0; }), free = B.rows.filter(function (b) { return b.in > 0 && b.corp === SEL && !b.mark; }), E = [];
    S.forEach(function (s) {
      var kw = null; BANK_KEY.forEach(function (k) { if (!kw && k[0].test(s.ch)) kw = k[1]; }); var nm = coreName(s.who);
      free.forEach(function (b) {
        if (b.d < add(s.d, -1) || b.d > add(biz(s.d), 5)) return; var gap = s.amt - b.in, named = kw ? kw.test(b.memo) : nm.length >= 2 && coreName(b.memo).indexOf(nm) >= 0;
        if (named && gap === 0) E.push({ s: s, b: b, k: 0 }); else if (named && kw && gap > 0 && gap <= FEE_MAX) E.push({ s: s, b: b, k: 1 }); else if (!named && gap === 0) E.push({ s: s, b: b, k: 2 });
      });
    });
    var open = function (e) { return !e.s.bank && !e.b.used; };
    [0, 1].forEach(function (k) {
      for (var moved = true; moved;) {
        moved = false; var X = E.filter(function (e) { return e.k === k && open(e); });
        X.forEach(function (e) { if (!open(e)) return; if (X.filter(function (y) { return open(y) && y.s === e.s; }).length === 1 && X.filter(function (y) { return open(y) && y.b === e.b; }).length === 1) { e.s.bank = e.b.in; e.s.bankD = e.b.d; e.b.used = 1; moved = true; } });
      }
      E.filter(function (e) { return e.k === k && open(e); }).forEach(function (e) { e.s.maybe = '금액이 같은 입금·정산이 여러 건이라 어느 것인지 정하지 못함'; });
    });
    E.filter(function (e) { return e.k === 2 && open(e) && !e.s.maybe; }).forEach(function (e) { e.s.maybe = '금액은 같지만 입금자 이름이 달라 확정하지 않음'; });
  }
  function settlements(T, today) {
    var B = bank(T), L = objs(T, 'settle').map(function (r) {
      var ch = String(r['채널'] || ''), note = String(r['비고'] || ''), ar = !PLATFORM.test(ch);
      return { key: r['키'] || [r['법인'], ch, r['지급일'] || '미정', r['대상시작'] || ''].join('|'), corp: r['법인'], ch: ch, who: ar && /^공동구매$|^도소매$/.test(ch) ? note.split('·')[0].trim() : ch, d: ymd(r['지급일']), amt: nul(r['정산금액']), st: r['상태'], note: note, at: r['수집일시'], from: ymd(r['대상시작']), to: ymd(r['대상종료']), ar: ar, row: r._row };
    });
    match(L, B);
    L.forEach(function (s) {
      var end = s.d && add(biz(s.d), 2);                                // 이 날짜까지 통장자료가 있어야 「미확인」이라 말할 수 있다
      s.cash = s.corp !== SEL ? '권한 없음' : s.amt == null ? '금액 미등록' : s.bank ? (s.bank === s.amt ? '입금 확인' : '입금 확인 (수수료 차이)') : !s.d ? '날짜 미정' : s.maybe ? '확인 필요' : s.d > today ? '지급 전' : (!B.from || s.d < B.from || B.to < end) ? '통장자료 없음' : '입금 미확인';
      s.done = /^입금 확인/.test(s.cash); s.paid = s.st === '지급완료';
      s.late = !s.paid && !!s.d && biz(s.d) < today && !s.done;
      s.future = !s.paid && !s.done && !s.late;
    });
    return { rows: L, bank: B };
  }
  /* 거래처 미수금: 세금계산서를 발행했는데 입금확인이 안 된 도소매·공동구매. 금액이 비어 있어도 빼지 않는다 */
  function receivables(L, S, today) {
    return L.filter(function (r) { return /도소매|공동구매/.test(r.grp) && !r.paid && (r.settle == null || r.settle > 0); }).map(function (r) {
      var nm = String(r.shop).trim(), core = coreName(nm);
      var plan = S.rows.filter(function (s) { return core && s.ar && !s.paid && coreName(s.who).replace(/\d+차$/, '') === core; }).map(function (s) { return { d: s.d, amt: s.amt, st: s.st }; });
      return { corp: r.corp, name: nm, issued: r.d, due: r.pay, amt: r.settle, plan: plan, planSum: sum(plan, function (p) { return p.amt; }), late: r.pay && r.pay < today, row: r.row };
    });
  }
  /* 실제 정산자료가 아직 없는 판매분의 앞으로 들어올 금액(추정).
   * 채널 이름이 정산일정에 한 번 있다고 통째로 빼지 않고, 그 정산이 덮는 「판매 기간」 안의 매출만 뺀다 */
  function estFuture(T, L, S, today, corp) {
    var cov = function (r) { return S.rows.some(function (s) { return s.corp === r.corp && s.ch === r.pf && s.from && s.to && r.d >= s.from && r.d <= s.to; }); };
    var X = L.filter(function (r) { return inCorp(r, corp) && !r.paid && !/도소매|공동구매|리셀/.test(r.grp) && r.amt !== 0 && !cov(r); });
    var F = X.filter(function (r) { return r.settle != null && r.pay >= today; }), past = X.filter(function (r) { return r.settle != null && r.pay && r.pay < today && r.pay >= add(today, -30); }), hole = X.filter(function (r) { return (r.settle == null || !r.pay) && r.d >= add(today, -60); });
    var R = resell(T); [GEN, SEL].filter(function (c) { return inCorp({ corp: c }, corp); }).forEach(function (c) {
      var mine = function (ch) { return S.rows.filter(function (s) { return s.corp === c && s.ch === ch; }); }, last = mine('포이즌').map(function (s) { return s.to; }).sort().pop() || '';
      R.poizon.filter(function (x) { return x.corp === c && x.st === '거래 성공' && x.od > last && x.od >= add(today, -45); }).forEach(function (x) { (x.pay == null ? hole : F).push({ corp: c, pf: '포이즌', d: x.od, amt: x.amt, settle: x.pay, pay: '' }); });
      if (!mine('크림').some(function (s) { return !s.paid; })) R.kream.filter(function (x) { return x.corp === c && x.st === '정산 대기'; }).forEach(function (x) { (x.pay == null ? hole : F).push({ corp: c, pf: '크림', d: x.sd, amt: x.amt, settle: x.pay, pay: x.pd }); });
    });
    var amt = function (Y, k) { return sum(Y, function (r) { return r[k]; }); };
    return { amt: amt(F, 'settle'), rows: F, pastAmt: amt(past, 'settle'), past: past, hole: hole, holeSales: amt(hole, 'amt') };
  }

  /* ---------- 공동구매 ---------- */
  function gongu(T, today) {
    var G = objs(T, 'events').map(function (r) {
      var ym = String(r['년/월']).trim(), m = String(r['시작일-종료일']).replace(/\s/g, '').match(/^(\d{2})(\d{2})-(?:(\d{2})(\d{2}))?$/), title = String(r['셀러명(벤더사명)제품명(업체명)'] || '').replace(/\s+/g, ' ').trim();
      if (!title) return null;
      var a = '', b = '';
      if (/^\d{6}$/.test(ym) && m) { var y = +ym.slice(0, 4), mm = +ym.slice(4), sm = +m[1], em = m[3] ? +m[3] : sm, sy = y + (sm - mm > 6 ? -1 : mm - sm > 6 ? 1 : 0); a = sy + '-' + m[1] + '-' + m[2]; b = m[3] ? (sy + (em < sm ? 1 : 0)) + '-' + m[3] + '-' + m[4] : a; }
      var q = num(r['수량']), s = plus(r['매출']), ext = q >= 100000 && q > (s || 0), st = String(r['확정구분'] || '').trim(), pm = String(r['정산일'] || '').match(/^(\d{1,2})\/(\d{1,2})$/), pd = '';
      if (pm && b) { pd = b.slice(0, 4) + '-' + p2(pm[1]) + '-' + p2(pm[2]); if (pd < b && diff(b, pd) > 180) pd = (+b.slice(0, 4) + 1) + pd.slice(4); }
      var seller = String(r['셀러명'] || '').trim();
      return { uid: String(r['고유ID'] || '').trim() || a + '~' + title, corp: SEL, ym: ym, a: a, b: b, st: st, kind: r['진행구분'], title: title, seller: seller, sk: seller.replace(/\(.*?\)/g, '').replace(/\s/g, ''), link: /^https?:/.test(r['셀러링크']) ? r['셀러링크'] : '', brand: r['브랜드업체명'], feeT: r['통수수료'], feeS: r['셀러수수료'], sample: String(r['샘플여부'] || '').trim(),
        sales: ext ? q : s, our: nul(r['셀렉트인최종매출']), vendorIn: String(r['거래처입금'] || '').trim(), sellerOut: String(r['셀러입금'] || '').trim(), sellerAmt: nul(r['최종정산액#2']), pay: pd, check: r['내부정산체크'], row: r._row,
        off: /취소|매출x/.test(st), done: st === '진행완료', ended: !!b && b < today, on: !!a && a <= today && b >= today && !/취소|매출x/.test(st) };
    }).filter(Boolean), n = {};
    G.forEach(function (g) { (n[g.uid] = n[g.uid] || {})[g.a + g.title] = 1; });
    G.forEach(function (g) { if (Object.keys(n[g.uid]).length > 1) g.uid += '~' + g.a + '~' + g.title; });   // 행을 복사해 고유ID가 겹치면 서로 다른 공구로 본다
    return G;
  }
  function sellers(G, today) {
    var by = group(G.filter(function (g) { return g.sk && !/^(아소부|바크)$/.test(g.sk); }), function (g) { return g.sk; });
    return Object.keys(by).map(function (k) {
      var L = by[k], ok = L.filter(function (g) { return !g.off && g.a; }), past = ok.filter(function (g) { return g.ended; }), sold = past.filter(function (g) { return g.sales > 0; }), next = ok.filter(function (g) { return g.b >= today; }).sort(function (x, y) { return x.a < y.a ? -1 : 1; })[0], last = past.sort(function (x, y) { return x.b < y.b ? 1 : -1; })[0];
      var s = { name: L[0].seller.replace(/\(.*?\)/g, '').trim(), n: past.length, cancel: L.filter(function (g) { return g.off; }).length, sales: sum(sold, function (g) { return g.sales; }), soldN: sold.length, our: sum(past, function (g) { return g.our; }), last: last ? last.b : '', next: next ? next.a : '', link: (L.filter(function (g) { return g.link; })[0] || {}).link || '', brands: Object.keys(group(past, function (g) { return g.brand; })).slice(0, 4).join(' · ') };
      s.owed = L.some(function (g) { return !g.off && g.vendorIn === '입금예정'; }); s.avg = s.soldN ? s.sales / s.soldN : 0; s.idle = s.last ? diff(today, s.last) : null; s.rerun = !!(s.soldN && !s.next && s.idle >= 21 && s.idle <= 120 && s.avg >= 1e6 && !s.owed);
      return s;
    }).sort(function (a, b) { return b.sales - a.sales; });
  }

  /* ---------- 상품 ---------- */
  function goods(T) {
    var P = objs(T, 'products').map(function (r) { return { sku: r['SKU'], bar: r['바코드'], name: r['상품명'], opt: r['옵션'], corp: r['법인'], type: r['구분'], cost: plus(r['원가']), price: plus(r['판매가']), stock: num(r['재고']), safe: num(r['안전재고']), prd: String(r['사방넷상품코드']), st: r['사방넷상태'], owner: r['담당자'], row: r._row }; });
    var L = P.filter(function (p) { return p.stock !== 0; }), pos = L.filter(function (p) { return p.stock > 0; }), bars = group(pos.filter(function (p) { return p.bar; }), function (p) { return p.bar; });
    var ok = function (p) { return p.cost > 0; };
    return { all: P, pos: pos, qty: sum(pos, function (p) { return p.stock; }), value: sum(pos.filter(ok), function (p) { return p.stock * p.cost; }), noCost: pos.filter(function (p) { return !ok(p); }), loss: pos.filter(function (p) { return ok(p) && p.price > 0 && p.price < p.cost; }), minus: L.filter(function (p) { return p.stock < 0; }), dupBar: Object.keys(bars).filter(function (k) { return bars[k].length > 1; }).map(function (k) { return bars[k]; }), lost: P.filter(function (p) { return p.st === '사방넷없음'; }) };
  }
  /* 회전·추가 사입: 월마감RAW(사방넷 주문) 기간의 판매수량 ÷ 일수 → 지금 재고로 며칠. 회수(반품) 행은 뺀다 */
  function turnover(T, G) {
    var R = objs(T, 'raw').filter(function (r) { return /^주문/.test(r['상태구분']); }), ds = R.map(function (r) { return String(r['주문일']); }).filter(function (d) { return /^\d{8}$/.test(d); }).sort(); if (!ds.length) return { rows: [], from: '', to: '' };
    var f = function (d) { return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6); }, from = f(ds[0]), to = f(ds[ds.length - 1]), days = diff(to, from) + 1, st = group(G.pos, function (p) { return p.prd; });
    var by = group(R.filter(function (r) { return r['품번']; }), function (r) { return String(r['품번']); });
    var rows = Object.keys(by).map(function (k) {
      var L = by[k], S = st[k] || [], q = sum(L, function (r) { return num(r['수량']); }), stock = S.length ? sum(S, function (p) { return p.stock; }) : null, opt = group(L, function (r) { return r['옵션']; });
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
    var out = {}, L = ledger(T), S = settlements(T, today), G = gongu(T, today), cfg = syncAt(T), ym = today.slice(0, 7), V = live(T, L, today);
    function put(a) { if (!out[a.id]) out[a.id] = Object.assign({ lv: '검토', owner: JIN, corp: SEL, amt: 0 }, a); }
    // 원본 상태: 실패 / 머리글 변경 / 수식 오류 / 행 급감
    Object.keys(T).forEach(function (k) {
      var t = T[k]; if (!t) return; var nm = t.tab || k;
      if (t.err) put({ id: 'src|' + k, lv: '긴급', corp: '전체', menu: 'system', title: '원본을 읽지 못했어요: ' + nm, why: t.err });
      else { if (t.missing && t.missing.length) put({ id: 'col|' + k, corp: '전체', menu: 'system', title: '시트 머리글이 바뀐 것 같아요: ' + nm, why: '못 찾은 열 ' + t.missing.join(', ') }); if (t.cellErr) put({ id: 'cell|' + k, lv: '오늘', corp: '전체', menu: 'system', title: nm + ' 시트에 수식 오류 ' + t.cellErr + '칸', why: '오류 칸은 0이 아니라 미등록으로 처리함' }); }
    });
    shrunk(T, store).forEach(function (k) { put({ id: 'shrink|' + k, lv: '긴급', corp: '전체', menu: 'system', title: (T[k].tab || k) + ' 행이 갑자기 줄었어요', why: '전에는 ' + won(num(store['#n|' + k].title)) + '행, 지금 ' + won(T[k].n) + '행. 맞으면 「확인」을 누르세요. 그 전까지 해결 판단을 멈춤' }); });
    // 수집: 비어 있는 날, 점검표·통장·동기화·보고 최신성
    holes(T, L, V, today).forEach(function (h) { put({ id: 'hole|' + h.d + '|' + h.grp + '|' + h.corp, lv: h.sure ? '긴급' : '오늘', corp: h.corp, owner: h.corp === '전체' ? JIN : own(h.corp), menu: 'system', title: (h.corp === '전체' ? '' : h.corp + ' ') + md(h.d) + ' ' + h.grp + ' 매출이 비어 있어요', why: h.sure ? '장부에도 실시간에도 없음. 0원이 아니라 수집 누락' : '평소 매일 있던 법인의 주문이 이날만 없음. 실제 0원인지 확인 필요' }); });
    if (!bad(T, 'sbn')) { var chk = objs(T, 'sbn').map(function (r) { return ymd(r['동기화']); }).sort().pop() || ''; if (!chk || diff(today, chk) >= 2) put({ id: 'sbnold', corp: '전체', menu: 'system', title: '사방넷 수집 점검표가 ' + (chk ? diff(today, chk) + '일째' : '계속') + ' 갱신 안 됨', why: '마지막 ' + (chk || '기록 없음') + '. 계정별 0원이 실제인지 판단할 수 없음' }); }
    if (!bad(T, 'config')) [GEN, SEL].forEach(function (c) { [['krm_synced_', '크림'], ['pzn_synced_', '포이즌']].forEach(function (k) { var d = ymd(cfg[k[0] + c]), n = d ? diff(today, d) : 999; if (n >= 3) put({ id: 'sync|' + k[0] + c, lv: n >= 14 ? '긴급' : '검토', corp: c, owner: own(c), menu: 'system', title: c + ' ' + k[1] + (d ? ' 자료가 ' + n + '일째 갱신 안 됨' : ' 갱신 기록이 없어요'), why: '마지막 갱신 ' + (d || '기록 없음') }); }); });
    if (!bad(T, 'bank') && diff(today, S.bank.to) >= 3) put({ id: 'bankold', lv: '오늘', menu: 'system', title: '셀렉트인 통장 자료가 ' + md(S.bank.to) + '까지만 있어요', why: '그 뒤 입금은 확인할 수 없음' });
    if (!bad(T, 'aiReport')) { var ai = T.aiReport.raw && T.aiReport.raw[1] ? ymd(T.aiReport.raw[1][1]) : ''; if (!ai || diff(today, ai) >= 2) put({ id: 'aiold', corp: '전체', menu: 'work', sub: 'ai', title: ai ? 'ChatGPT 운영보고가 ' + diff(today, ai) + '일째 멈춰 있어요' : 'ChatGPT 운영보고 날짜를 읽지 못했어요', why: '마지막 보고 ' + (ai || '확인 불가') }); }
    // 크림·포이즌 매출 누락 (지난달·이번 달 + 아직 해결 안 된 예전 달)
    if (!bad(T, 'ledger')) { var gb = group(resellGap(T, L, uniq([prevYm(ym), ym].concat(yms(store, 'resell')))).filter(function (g) { return g.gap > GAP_MIN; }), function (g) { return g.ym + '|' + g.corp; });
      Object.keys(gb).forEach(function (k) { var X = gb[k], c = X[0].corp; put({ id: 'resell|' + k, lv: '긴급', owner: own(c), corp: c, menu: 'sales', sub: 'check', amt: sum(X, function (g) { return g.gap; }), title: c + ' ' + +X[0].ym.slice(5) + '월 크림·포이즌 매출이 장부에 빠져 있어요', why: X.map(function (g) { return g.pf + ' ' + won(g.gap) + '원'; }).join(', ') + ' — 판매 원본에는 있고 매출판 「일별입력」에는 없음' }); }); }
    // 정산: 정산 한 건 = 알림 한 건(st|키). 예정→지남→지급완료 후 미입금까지 같은 번호로 따라간다
    S.rows.forEach(function (s) {
      var nm = s.corp + ' ' + s.who, a = { id: 'st|' + s.key, corp: s.corp, owner: own(s.corp), menu: s.ar ? 'b2b' : 'sales', sub: s.ar ? 'ar' : 'settle', amt: s.amt || 0 };
      if (s.amt == null) return put(Object.assign(a, { lv: '오늘', title: nm + ' 정산 금액이 비어 있어요', why: (s.d ? md(s.d) + ' ' : '') + s.st + ' · 0원으로 계산하지 않음' }));
      if (s.corp !== SEL) { if (s.late) put(Object.assign(a, { lv: '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금 확인 필요', why: '겐더샵 통장은 조회 권한이 없어 김승현 대표 확인이 필요' })); return; }
      if (s.done) return;
      if (s.paid) { if (s.cash === '입금 미확인') put(Object.assign(a, { lv: '긴급', title: nm + ' ' + md(s.d) + ' 지급완료인데 통장에 없어요', why: '플랫폼은 지급완료, 통장에는 맞는 입금이 없음' })); else if (s.cash === '확인 필요') put(Object.assign(a, { lv: '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금을 골라 주세요', why: s.maybe })); return; }
      if (s.late) put(Object.assign(a, { lv: s.amt >= 1e6 ? '긴급' : '오늘', title: nm + ' ' + md(s.d) + ' 지급분 입금 확인 필요', why: s.cash === '확인 필요' ? s.maybe : s.cash === '통장자료 없음' ? '통장 자료가 ' + (S.bank.to ? md(S.bank.to) : '-') + '까지만 있음' : '통장에서 맞는 입금을 찾지 못함' }));
      else if (s.ar && s.d && diff(s.d, today) <= 3) put(Object.assign(a, { lv: s.d <= today ? '긴급' : '오늘', title: s.who + ' ' + md(s.d) + ' 입금 예정', why: s.note }));
    });
    var pw = S.rows.filter(function (s) { return s.paid && s.corp === SEL && /통장자료 없음|날짜 미정/.test(s.cash); }), pg = S.rows.filter(function (s) { return s.paid && s.corp === GEN; });
    if (pw.length) put({ id: 'nobank|' + SEL, menu: 'sales', sub: 'settle', amt: sum(pw, function (s) { return s.amt; }), title: '지급완료 ' + pw.length + '건은 통장자료가 없어 입금 확인 전', why: '통장자료 ' + (S.bank.from ? md(S.bank.from) + '~' + md(S.bank.to) : '없음') + ' 밖의 지급분' });
    if (pg.length) put({ id: 'nobank|' + GEN, corp: GEN, owner: KIM, menu: 'sales', sub: 'settle', amt: sum(pg, function (s) { return s.amt; }), title: '겐더샵 지급완료 ' + pg.length + '건 실입금 확인 필요', why: '플랫폼 지급완료 자료만 있고 통장은 조회 권한이 없음' });
    // 앞으로 들어올 정산인데 금액·날짜가 비어 있는 매출
    if (!bad(T, 'ledger') && !bad(T, 'settle')) [GEN, SEL].forEach(function (c) { var e = estFuture(T, L, S, today, c); if (e.hole.length) put({ id: 'nosettle|' + c, corp: c, owner: own(c), menu: 'sales', sub: 'settle', amt: e.holeSales, title: c + ' 매출 ' + e.hole.length + '건에 정산액·입금예정일이 없어요', why: '금액은 매출 기준. 정산 예정 합계에 들어가지 않음' }); });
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
  var DEP = { resell: ['ledger', 'kream', 'poizon'], st: ['settle', 'bank'], nobank: ['settle', 'bank'], nosettle: ['ledger', 'settle'], hole: ['ledger', 'today'], pay: ['events'], gs: ['events'], gp: ['events'], gsnew: ['events'], gsdone: ['events'], cost: ['ledger'], pcost: ['products'], ploss: ['products'], pminus: ['products'], ship: ['poizon', 'config'], sync: ['config'], sbnold: ['sbn'], bankold: ['bank'], aiold: ['aiReport'], close: ['config', 'ledger'] };
  /* 목록에서 사라진 알림의 판정: fixed(해결 조건을 원본에서 확인) · over(기간 지남·조건 변경, 해결 아님) · unknown(판단 보류) */
  function verdict(T, today, id, s, sh) {
    var p = id.split('|'), k = p[0], rest = id.slice(k.length + 1); sh = sh || [];
    if (k === 'shrink') return bad(T, rest) ? 'unknown' : 'over';
    if (/^(src|col|cell)$/.test(k)) return !T[rest] || (k !== 'src' && T[rest].err) ? 'unknown' : 'fixed';
    if (!DEP[k] || DEP[k].some(function (x) { return bad(T, x) || sh.indexOf(x) >= 0; })) return 'unknown';
    var L, x, g;
    if (k === 'resell') { L = ledger(T); g = resellGap(T, L, [p[1]]).filter(function (y) { return y.corp === p[2]; }); return g.some(function (y) { return y.src > 0; }) && g.every(function (y) { return y.gap <= GAP_MIN; }) ? 'fixed' : 'unknown'; }
    if (k === 'cost') { x = pnl(pick(ledger(T), p[1] + '-01', monthEnd(p[1]), SEL)); return x.sales > 0 && x.unknownSales <= 0 ? 'fixed' : 'unknown'; }
    if (k === 'close') { x = String(syncAt(T)['mc_sent_' + p[1]] || ''); return /확정/.test(x) && !/가마감/.test(x) ? 'fixed' : 'unknown'; }
    if (k === 'hole') { L = ledger(T); return L.concat(live(T, L, today).rows).some(function (r) { return r.d === p[1] && r.grp === p[2] && (p[3] === '전체' || r.corp === p[3]); }) ? 'fixed' : 'unknown'; }
    if (k === 'st') { x = settlements(T, today).rows.filter(function (y) { return y.key === rest; })[0]; return !x ? 'unknown' : x.done ? 'fixed' : x.corp === SEL && x.future && x.amt != null ? 'over' : 'unknown'; }
    if (k === 'pay' || k === 'gs' || k === 'gp') {
      g = gongu(T, today).filter(function (y) { return y.uid === rest; })[0]; if (!g) return 'unknown'; if (g.off) return 'over';
      if (k === 'gs') return g.sales != null ? 'fixed' : 'unknown';
      if (k === 'gp') return !prep(g).length ? 'fixed' : 'over';
      return /완료|제외/.test(g.sellerOut) ? 'fixed' : g.sellerAmt != null && g.pay && diff(g.pay, today) > 3 ? 'over' : 'unknown';
    }
    if (/^(pcost|ploss|pminus)$/.test(k)) return goods(T).all.some(function (y) { return y.corp === rest; }) ? 'fixed' : 'unknown';
    if (k === 'ship') { x = ymd(syncAt(T)['pzn_synced_' + rest]); return x && x >= (s.first || '') ? 'fixed' : 'unknown'; }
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
      s.lv = a.lv; s.title = a.title; s.menu = a.menu; s.owner = a.owner;
      return Object.assign({}, a, { first: s.first, ack: s.ack || '', again: !!s.again, state: s.ack ? '확인함 · 미해결' : '확인 전' });
    }).sort(function (x, y) { return (x.ack ? 1 : 0) - (y.ack ? 1 : 0) || LV[x.lv] - LV[y.lv] || (/^(src|hole)/.test(y.id) ? 1 : 0) - (/^(src|hole)/.test(x.id) ? 1 : 0) || y.amt - x.amt || (x.id < y.id ? -1 : 1); });
    var held = [], solved = [], over = [], sh = T ? shrunk(T, st) : [];
    Object.keys(st).forEach(function (id) {
      if (seen[id] || id.charAt(0) === '#') return; var s = st[id], b = { id: id, title: s.title, owner: s.owner, menu: s.menu, first: s.first, ack: s.ack || '' };
      if (!s.gone) { var v = T ? verdict(T, today, id, s, sh) : 'unknown'; if (v === 'unknown') { held.push(Object.assign(b, { state: '확인 불가' })); return; } s.gone = today; s.res = v; }
      if (diff(today, s.gone) > 30) { delete st[id]; return; }
      (s.res === 'over' ? over : solved).push(Object.assign(b, { gone: s.gone, state: s.res === 'over' ? '기간 지남·조건 변경' : '해결됨' }));
    });
    if (T) { WATCH.forEach(function (k) { if (!bad(T, k) && sh.indexOf(k) < 0) st['#n|' + k] = { title: String(T[k].n) }; }); }
    return { list: list, held: held, solved: solved, over: over, store: st };
  }
  function ack(store, id, on, when) { var st = JSON.parse(JSON.stringify(store || {})); st[id] = st[id] || {}; if (on) { st[id].ack = when; delete st[id].again; } else delete st[id].ack; return st; }

  /* ---------- 통합 캘린더 ---------- */
  function calendar(T, today) {
    var S = settlements(T, today), G = gongu(T, today), out = [];
    S.rows.forEach(function (s) { if (s.d) out.push({ a: s.d, b: s.d, t: s.ar ? '거래처 입금' : '플랫폼 정산', corp: s.corp, title: s.who, amt: s.amt, st: s.done ? '입금 확인' : s.paid ? '지급완료 · ' + s.cash : s.st, menu: s.ar ? 'b2b' : 'sales' }); });
    G.forEach(function (g) { if (g.a && !g.off) out.push({ a: g.a, b: g.b, t: '공동구매', corp: SEL, title: g.title, st: g.st || '미확정', menu: 'gongu' }); if (g.pay && g.sellerAmt > 0 && !g.off) out.push({ a: g.pay, b: g.pay, t: '셀러 지급', corp: SEL, title: g.seller, amt: g.sellerAmt, st: g.sellerOut || '미확인', menu: 'gongu' }); });
    [['b2cG', GEN, '취합마감'], ['b2cS', SEL, '행사취합마감일자']].forEach(function (k) { objs(T, k[0]).forEach(function (r) { var a = ymd(r['시작']), b = ymd(r['종료']) || a, dl = ymd(r[k[2]]); if (!r['채널'] || !a) return; out.push({ a: a, b: b < a ? a : b, t: '플랫폼 행사', corp: k[1], title: r['채널'] + ' · ' + String(r['행사명']).replace(/\s+/g, ' ').trim(), st: r['상태'], menu: 'sales' }); if (dl) out.push({ a: dl, b: dl, t: '행사 마감', corp: k[1], title: r['채널'] + ' 취합 마감', st: r['상태'], menu: 'sales' }); }); });
    return out.sort(function (x, y) { return x.a < y.a ? -1 : x.a > y.a ? 1 : 0; });
  }

  /* 도매·B2B 거래처: 세금계산서 발행 기준 */
  function partners(L, today) {
    var by = group(L.filter(function (r) { return /도소매|공동구매/.test(r.grp); }), function (r) { return r.corp + '|' + String(r.shop).replace(/주식회사|\(주\)|\s/g, ''); });
    return Object.keys(by).map(function (k) { var X = by[k].sort(function (a, b) { return a.d < b.d ? 1 : -1; }), y = today.slice(0, 7); return { name: X[0].shop, corp: X[0].corp, grp: X[0].grp, n: X.length, amt: sum(X, function (r) { return r.amt; }), mon: sum(X.filter(function (r) { return r.d.slice(0, 7) === y; }), function (r) { return r.amt; }), last: X[0].d, unpaid: sum(X.filter(function (r) { return !r.paid && r.settle > 0; }), function (r) { return r.settle; }), blank: X.filter(function (r) { return !r.paid && r.settle == null; }).length, memo: (X[0].note.split('/').slice(2).join('/') || '').trim() }; }).sort(function (a, b) { return b.amt - a.amt; });
  }

  /* ---------- 교차 검증표 ---------- */
  function checks(T, today) {
    var L = ledger(T), D = {}, out = [];
    ((T.dash && T.dash.raw) || []).forEach(function (r) { D[String(r[0]).trim()] = r[1]; });
    var a = ymd(D['월초']), b = ymd(D['기준일(확정)']);
    if (a && b) { var P = pnl(pick(L, a, b)); out.push({ name: '월누적 매출: 매출판 대시보드 ↔ OPS 2.0 재계산', a: num(D['월누적 매출']), b: P.sales, ok: Math.abs(num(D['월누적 매출']) - P.sales) < 1, note: a + ' ~ ' + b });
      out.push({ name: '월누적 이익: 매출판 표시 ↔ 원가 확인분만', a: num(D['월누적 이익']), b: P.profit || 0, ok: Math.abs(num(D['월누적 이익']) - (P.profit || 0)) < 1, note: '원가가 없거나 일부만 있는 매출 ' + won(P.unknownSales) + '원이 매출판에서는 이익으로 잡힘' }); }
    objs(T, 'closing').forEach(function (r) { var t = num(r['합계']); if (!t) return; var s = pnl(L.filter(function (x) { return x.d.slice(0, 7) === r['월']; })).sales; out.push({ name: r['월'] + ' 월마감 이력 ↔ 지금 장부', a: t, b: s, ok: Math.abs(t - s) < 1, note: r['기록'] }); });
    var calc = L.filter(function (r) { return r.settle != null && r.profit != null && Math.abs(r.settle - (r.cost || 0) - r.etc - r.profit) > 1; }); out.push({ name: '장부 행 계산식 (정산액 − 원가 − 기타 = 이익)', a: L.length, b: L.length - calc.length, ok: !calc.length, unit: '행', note: calc.length ? '어긋난 행 ' + calc.slice(0, 5).map(function (r) { return r.row; }).join(', ') : '전체 일치' });
    return out;
  }

  return { SEL: SEL, GEN: GEN, JIN: JIN, KIM: KIM, num: num, nul: nul, canProfit: canProfit, ymd: ymd, add: add, diff: diff, md: md, biz: biz, monthEnd: monthEnd, prevYm: prevYm, won: won, man: man, sum: sum, group: group, objs: objs, bad: bad, ledger: ledger, pnl: pnl, pick: pick, live: live, feeds: feeds, holes: holes, accounts: accounts, unit: unit, resell: resell, resellGap: resellGap, resellSale: resellSale, resellDay: resellDay, syncAt: syncAt, settlements: settlements, receivables: receivables, estFuture: estFuture, gongu: gongu, sellers: sellers, goods: goods, turnover: turnover, monitor: monitor, overseas: overseas, alerts: alerts, merge: merge, verdict: verdict, ack: ack, calendar: calendar, checks: checks, partners: partners };
});
