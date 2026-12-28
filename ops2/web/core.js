/* OPS 2.0 계산 코어 — 화면(브라우저)과 테스트(Node)가 같은 파일을 쓴다. 외부 호출·저장 없음, 순수 계산만.
 * 원칙: ① 실제값·추정값·미검증을 섞지 않는다 ② 원가 없는 매출의 이익은 이익으로 세지 않는다
 *       ③ 정산은 예정/확정/실입금을 따로 두고 더하지 않는다 ④ 못 읽은 원본은 0이 아니라 「확인 불가」 */
(function (root, make) { if (typeof module !== 'undefined') module.exports = make(); else root.OPS2 = make(); })(this, function () {
  'use strict';
  var SEL = '셀렉트인', GEN = '겐더샵', JIN = '진금영', KIM = '김승현';
  var SKIP_ID = ['ncp_1p0lvc_01'];                       // 사방넷·스토어팜 이중 수집 계정 → 스토어팜 기준(기존 OPS와 같은 규칙)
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

  /* ---------- 읽기 ---------- */
  function ledger(T) {
    return objs(T, 'ledger').map(function (r) {
      var grp = r['채널그룹'] || '기타', pf = String(r['플랫폼(자동)'] || r['쇼핑몰'] || r['채널'] || grp).trim();
      return { d: ymd(r['날짜']), corp: r['법인'] || '확인필요', ch: r['채널'], grp: grp, pf: pf, shop: r['쇼핑몰'], id: String(r['쇼핑몰ID'] || '').replace(/^'/, ''), cnt: num(r['주문건수']), amt: num(r['매출액']),
        cost: num(r['매입원가']), etc: num(r['기타비용']), fee: num(r['수수료']), feeReal: String(r['실제수수료(선택)'] || '') !== '', settle: num(r['정산예정액']), profit: num(r['이익']), pay: ymd(r['입금예정일']), paid: String(r['입금확인(Y)']).toUpperCase() === 'Y', note: String(r['비고'] || ''), row: r._row };
    }).filter(function (r) { return r.d && r.corp !== '제외' && !(r.ch === '사방넷' && SKIP_ID.indexOf(r.id) >= 0); });
  }
  function pnl(L) {
    var known = L.filter(function (r) { return r.cost > 0; }), sales = sum(L, function (r) { return r.amt; }), ks = sum(known, function (r) { return r.amt; });
    return { sales: sales, orders: sum(L, function (r) { return r.cnt; }), fee: sum(L, function (r) { return r.fee; }), settle: sum(L, function (r) { return r.settle; }), cost: sum(known, function (r) { return r.cost; }),
      profit: sum(known, function (r) { return r.settle - r.cost - r.etc; }), knownSales: ks, unknownSales: sales - ks, cover: sales ? ks / sales : null, sheetProfit: sum(L, function (r) { return r.profit; }) };
  }
  function pick(L, a, b, corp) { return L.filter(function (r) { return r.d >= a && r.d <= b && inCorp(r, corp); }); }
  /* 오늘 실시간: 장부(일별입력)에 오늘 행이 없는 채널그룹만 (이중 합산 방지) */
  function live(T, L, today) {
    // 날짜는 표 윗줄의 「오늘」이 아니라 행마다 적힌 주문일을 쓴다 (자정이 지나면 윗줄만 먼저 바뀜)
    var raw = (T.today && T.today.raw) || [], have = {}, out = [], at = { sabang: '', store: '' };
    L.forEach(function (r) { have[r.d + '|' + r.grp] = 1; });
    raw.forEach(function (r) {
      var d = ymd(r[8]); if (r[0] !== '주문' || !d || d > today) return;
      var g = r[1] === '사방넷' ? '사방넷' : '스마트스토어', k = g === '사방넷' ? 'sabang' : 'store';
      if (String(r[7]) > at[k]) at[k] = String(r[7]);
      if (have[d + '|' + g]) return;
      out.push({ d: d, corp: r[2] || '확인필요', grp: g, pf: r[3], cnt: num(r[5]), amt: num(r[6]) });
    });
    return { rows: out, at: at, date: out.map(function (r) { return r.d; }).sort().pop() || '' };
  }

  /* ---------- 크림·포이즌 ---------- */
  function resell(T) {
    var K = objs(T, 'kream').map(function (r) { return { pf: '크림', corp: r['계정'], no: r['주문번호'], st: r['상태'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['옵션'], amt: num(r['판매가']), fee: num(r['수수료']), pay: num(r['정산액']), od: ymd(r['주문일']), sd: ymd(r['정산일']), pd: ymd(r['지급예정일']) }; });
    var P = objs(T, 'poizon').map(function (r) { return { pf: '포이즌', corp: r['계정'], no: r['주문번호'], st: r['상태'], tab: r['탭'], kind: r['구분'], style: r['품번'], name: r['상품명'], opt: r['사이즈'], amt: num(r['판매가']), fee: num(r['수수료']), pay: num(r['정산액']), od: ymd(r['주문일']), due: ymd(r['발송기한']) }; });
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
  var BANK_KEY = [[/크림/, /kream/i], [/포이즌/, /poizon/i], [/에이블리/, /에이블리/], [/퀸잇/, /퀸잇/], [/롯데온/, /롯데온/], [/쿠팡/, /쿠팡/], [/스마트스토어|네이버/, /스마트스토어|네이버/], [/크로켓/, /크로켓/]];
  var PLATFORM = /크림|포이즌|에이블리|퀸잇|롯데온|쿠팡|스마트스토어|네이버|크로켓|옥션|지마켓|카카오|지그재그|떠리몰|T ?deal|토스|댄블|브랜디|하프클럽|패션플러스|룩핀|셀러허브|머스트잇|쇼핑엔티|SK스토아|GS ?shop|홈&쇼핑|알파쇼핑|11번가/i;   // 이 목록에 없는 이름은 거래처로 본다
  function bank(T) {
    var B = objs(T, 'bank').map(function (r) { return { corp: r['법인'], d: ymd(r['일자']), in: num(r['입금']), out: num(r['출금']), memo: r['적요'], row: r._row }; }).filter(function (b) { return b.d; });
    var ds = B.map(function (b) { return b.d; }).sort(); return { rows: B, from: ds[0] || '', to: ds[ds.length - 1] || '' };
  }
  function settlements(T, today) {
    var B = bank(T), used = {};
    var L = objs(T, 'settle').map(function (r) {
      return { key: r['키'], corp: r['법인'], ch: r['채널'], d: ymd(r['지급일']), amt: num(r['정산금액']), st: r['상태'], note: String(r['비고'] || ''), at: r['수집일시'], from: ymd(r['대상시작']), to: ymd(r['대상종료']), ar: !PLATFORM.test(r['채널']), row: r._row };
    });
    // 큰 금액부터, 정확히 맞는 것부터 통장 입금과 1:1로 맞춘다 (한 입금을 두 정산에 쓰지 않음)
    [0, 1].forEach(function (loose) {
      L.slice().sort(function (a, b) { return b.amt - a.amt; }).forEach(function (s) {
        if (s.bank || s.corp !== SEL || !s.d || !B.from) return;
        var kw = null; BANK_KEY.forEach(function (k) { if (!kw && k[0].test(s.ch)) kw = k[1]; });
        var hit = B.rows.filter(function (b) {
          if (used[b.row] || !(b.in > 0) || b.corp !== s.corp || Math.abs(diff(b.d, s.d)) > 5) return false;
          if (kw ? !kw.test(b.memo) : loose) return false;
          return loose ? Math.abs(b.in - s.amt) <= Math.max(1000, s.amt * 0.015) : b.in === s.amt;
        }).sort(function (a, b) { return Math.abs(a.in - s.amt) - Math.abs(b.in - s.amt); })[0];
        if (hit) { used[hit.row] = 1; s.bank = hit.in; s.bankD = hit.d; }
      });
    });
    L.forEach(function (s) {
      s.cash = s.corp !== SEL ? '권한 없음' : s.bank ? '입금 확인' : !s.d ? '날짜 미정' : s.d > today ? '지급 전' : (!B.from || s.d > B.to || s.d < B.from) ? '통장자료 없음' : '입금 미확인';
      s.late = /예정|예상/.test(s.st) && s.d && biz(s.d) < today && s.cash !== '입금 확인';
    });
    return { rows: L, bank: B };
  }
  /* 거래처 미수금: 세금계산서를 발행했는데 입금확인이 안 된 도소매·공동구매 */
  function receivables(L, S, today) {
    return L.filter(function (r) { return /도소매|공동구매/.test(r.grp) && !r.paid && r.settle > 0; }).map(function (r) {
      var nm = String(r.shop).trim(), core = nm.replace(/\(주\)|주식회사|\s/g, '');
      var plan = S.rows.filter(function (s) { return s.ar && s.st !== '지급완료' && (s.ch.replace(/\s/g, '').indexOf(core) >= 0 || s.note.replace(/\s/g, '').indexOf(core) >= 0); }).map(function (s) { return { d: s.d, amt: s.amt, st: s.st }; });
      return { corp: r.corp, name: nm, issued: r.d, due: r.pay, amt: r.settle, plan: plan, planSum: sum(plan, function (p) { return p.amt; }), late: r.pay && r.pay < today, row: r.row };
    });
  }
  /* 사방넷 등 자료가 추정뿐인 채널의 앞으로 들어올 금액 (정산일정에 실제 자료가 있는 채널은 뺀다) */
  function estFuture(L, S, today, corp) {
    var cov = {}; S.rows.forEach(function (s) { cov[s.corp + '|' + s.ch] = 1; });
    var F = L.filter(function (r) { return r.pay >= today && !r.paid && inCorp(r, corp) && !/도소매|공동구매/.test(r.grp) && !cov[r.corp + '|' + r.pf]; });
    return { amt: sum(F, function (r) { return r.settle; }), rows: F };
  }

  /* ---------- 공동구매 ---------- */
  function gongu(T, today) {
    return objs(T, 'events').map(function (r) {
      var ym = String(r['년/월']).trim(), m = String(r['시작일-종료일']).replace(/\s/g, '').match(/^(\d{2})(\d{2})-(?:(\d{2})(\d{2}))?$/), title = String(r['셀러명(벤더사명)제품명(업체명)'] || '').replace(/\s+/g, ' ').trim();
      if (!title) return null;
      var a = '', b = '';
      if (/^\d{6}$/.test(ym) && m) { var y = +ym.slice(0, 4), mm = +ym.slice(4), sm = +m[1], em = m[3] ? +m[3] : sm, sy = y + (sm - mm > 6 ? -1 : mm - sm > 6 ? 1 : 0); a = sy + '-' + m[1] + '-' + m[2]; b = m[3] ? (sy + (em < sm ? 1 : 0)) + '-' + m[3] + '-' + m[4] : a; }
      var q = num(r['수량']), s = num(r['매출']), ext = q >= 100000 && q > s, st = String(r['확정구분'] || '').trim(), pm = String(r['정산일'] || '').match(/^(\d{1,2})\/(\d{1,2})$/), pd = '';
      if (pm && b) { pd = b.slice(0, 4) + '-' + p2(pm[1]) + '-' + p2(pm[2]); if (pd < b && diff(b, pd) > 180) pd = (+b.slice(0, 4) + 1) + pd.slice(4); }
      var seller = String(r['셀러명'] || '').trim();
      return { corp: SEL, ym: ym, a: a, b: b, st: st, kind: r['진행구분'], title: title, seller: seller, sk: seller.replace(/\(.*?\)/g, '').replace(/\s/g, ''), link: /^https?:/.test(r['셀러링크']) ? r['셀러링크'] : '', brand: r['브랜드업체명'], feeT: r['통수수료'], feeS: r['셀러수수료'], sample: String(r['샘플여부'] || '').trim(),
        sales: ext ? q : s, our: num(r['셀렉트인최종매출']), vendorIn: String(r['거래처입금'] || '').trim(), sellerOut: String(r['셀러입금'] || '').trim(), sellerAmt: num(r['최종정산액#2']), pay: pd, check: r['내부정산체크'], row: r._row,
        off: /취소|매출x/.test(st), done: st === '진행완료', ended: !!b && b < today, on: !!a && a <= today && b >= today && !/취소|매출x/.test(st) };
    }).filter(Boolean);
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
    var P = objs(T, 'products').map(function (r) { return { sku: r['SKU'], bar: r['바코드'], name: r['상품명'], opt: r['옵션'], corp: r['법인'], type: r['구분'], cost: num(r['원가']), price: num(r['판매가']), stock: num(r['재고']), safe: num(r['안전재고']), prd: String(r['사방넷상품코드']), st: r['사방넷상태'], owner: r['담당자'], row: r._row }; });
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
   * id는 「규칙|대상」 고정 문자열 → 같은 문제는 몇 번을 계산해도 하나. 해결 여부는 사람이 누르는 게 아니라
   * 원본에서 그 문제가 사라졌는지로 판단한다. 확인(ack)은 대표가 봤다는 표시일 뿐이다. */
  function alerts(T, today) {
    var out = {}, L = ledger(T), S = settlements(T, today), G = gongu(T, today), cfg = syncAt(T), ym = today.slice(0, 7);
    function put(a) { if (!out[a.id]) out[a.id] = Object.assign({ lv: '검토', owner: JIN, corp: SEL, amt: 0 }, a); }
    // 원본을 못 읽음
    Object.keys(T).forEach(function (k) { if (T[k] && T[k].err) put({ id: 'src|' + k, lv: '긴급', corp: '전체', menu: 'system', title: '원본을 읽지 못했어요: ' + (T[k].tab || k), why: T[k].err }); else if (T[k] && T[k].missing && T[k].missing.length) put({ id: 'col|' + k, corp: '전체', menu: 'system', title: '시트 머리글이 바뀐 것 같아요: ' + (T[k].tab || k), why: '못 찾은 열 ' + T[k].missing.join(', ') }); });
    // 매출 누락: 크림·포이즌 원본은 있는데 장부에 없음
    var gaps = resellGap(T, L, [prevYm(ym), ym]).filter(function (g) { return g.gap > 100000; });
    var gb = group(gaps, function (g) { return g.ym + '|' + g.corp; });
    Object.keys(gb).forEach(function (k) { var X = gb[k], t = sum(X, function (g) { return g.gap; }), c = X[0].corp, m = +X[0].ym.slice(5); put({ id: 'resell|' + k, lv: '긴급', owner: c === GEN ? KIM : JIN, corp: c, menu: 'sales', sub: 'check', amt: t, title: c + ' ' + m + '월 크림·포이즌 매출이 장부에 빠져 있어요', why: X.map(function (g) { return g.pf + ' ' + won(g.gap) + '원'; }).join(', ') + ' — 판매 원본에는 있고 매출판 「일별입력」에는 없음' }); });
    // 정산일 지난 입금 미확인
    S.rows.filter(function (s) { return s.late; }).forEach(function (s) { put({ id: 'late|' + s.key, lv: s.corp === SEL && s.amt >= 1e6 ? '긴급' : '오늘', owner: s.corp === GEN ? KIM : JIN, corp: s.corp, menu: s.ar ? 'b2b' : 'sales', sub: 'settle', amt: s.amt, title: s.corp + ' ' + s.ch + ' ' + md(s.d) + ' 지급분 입금 확인 필요', why: s.cash === '권한 없음' ? '겐더샵 통장은 조회 권한이 없어 김승현 대표 확인이 필요' : s.cash === '통장자료 없음' ? '통장 자료가 ' + (S.bank.to ? md(S.bank.to) : '-') + '까지만 있음' : '통장에서 맞는 입금을 찾지 못함' }); });
    // 거래처 입금 예정 (오늘~3일)
    S.rows.filter(function (s) { return s.ar && s.d && s.d >= today && diff(s.d, today) <= 3 && s.st !== '지급완료'; }).forEach(function (s) { put({ id: 'ar|' + s.key, lv: s.d === today ? '긴급' : '오늘', menu: 'b2b', amt: s.amt, title: (s.ch === '공동구매' ? s.note.split('·')[0].trim() : s.ch) + ' ' + md(s.d) + ' 입금 예정', why: s.note }); });
    // 셀러 지급
    G.filter(function (g) { return !g.off && g.sellerAmt > 0 && !/완료|제외/.test(g.sellerOut) && g.pay && diff(g.pay, today) <= 3; }).forEach(function (g) { put({ id: 'pay|' + g.a + '|' + g.title, lv: g.pay < today ? '긴급' : '오늘', menu: 'gongu', sub: 'settle', amt: g.sellerAmt, title: g.seller + ' 셀러 정산 ' + (g.pay < today ? md(g.pay) + ' 지급일 지남' : md(g.pay) + ' 지급 예정'), why: g.title + (g.vendorIn === '입금완료' ? '' : ' · 거래처 입금 「' + (g.vendorIn || '빈칸') + '」') }); });
    // 공구 정산서 지연·매출 미기재
    var W = G.filter(function (g) { return !g.off && !g.done && g.ended && !g.sales; }), fresh = W.filter(function (g) { return diff(today, g.b) <= SETTLE_DAYS; });
    W.forEach(function (g) { var k = diff(today, g.b); if (k > SETTLE_DAYS) put({ id: 'gs|' + g.a + '|' + g.title, lv: '긴급', menu: 'gongu', sub: 'settle', title: g.title + ' 정산서 기한 지남', why: md(g.b) + ' 종료 후 ' + k + '일째, 매출·정산액 빈칸 (기준 ' + SETTLE_DAYS + '일)' }); });
    if (fresh.length) put({ id: 'gsnew', menu: 'gongu', sub: 'settle', title: '끝난 공구 ' + fresh.length + '건 매출 입력 전', why: '가장 빠른 기한 ' + md(fresh.map(function (g) { return add(g.b, SETTLE_DAYS); }).sort()[0]) + ' · ' + fresh.slice(0, 3).map(function (g) { return g.title; }).join(', ') });
    // 곧 시작하는 공구 준비
    G.filter(function (g) { return !g.off && g.a > today && diff(g.a, today) <= 10; }).forEach(function (g) { var w = []; if (!g.sample) w.push('샘플 칸 빈칸'); if (/확인필요|필요/.test(g.sample)) w.push('샘플 「' + g.sample.slice(0, 20) + '」'); if (g.st !== '공구/확정') w.push('아직 ' + (g.st || '미확정')); if (!g.link) w.push('셀러 링크 없음'); if (w.length) put({ id: 'gp|' + g.a + '|' + g.title, lv: diff(g.a, today) <= 3 ? '오늘' : '검토', menu: 'gongu', title: g.title + ' ' + md(g.a) + ' 시작 준비', why: w.join(' · ') }); });
    // 원가
    var M = pick(L, ym + '-01', today, SEL), pm = pnl(M);
    if (pm.unknownSales > 0) put({ id: 'cost|' + ym, menu: 'goods', sub: 'cost', amt: pm.unknownSales, title: '셀렉트인 ' + (+ym.slice(5)) + '월 매출의 ' + Math.round(100 * pm.unknownSales / pm.sales) + '%가 원가 미등록', why: '이 매출의 이익은 계산할 수 없어요. 매출판에는 정산액 전체가 이익으로 잡혀 있음' });
    if (!bad(T, 'products')) { var P = goods(T); [GEN, SEL].forEach(function (c) { var o = c === GEN ? KIM : JIN, f = function (X) { return X.filter(function (p) { return p.corp === c; }); }, a = f(P.noCost), b = f(P.loss), m = f(P.minus); if (a.length) put({ id: 'pcost|' + c, corp: c, owner: o, menu: 'goods', sub: 'cost', title: c + ' 재고 있는 상품 ' + a.length + '개 원가 없음', why: '재고 ' + won(sum(a, function (p) { return p.stock; })) + '개' }); if (b.length) put({ id: 'ploss|' + c, corp: c, owner: o, menu: 'goods', sub: 'cost', title: c + ' 판매가가 원가보다 낮은 상품 ' + b.length + '개', why: b.slice(0, 2).map(function (p) { return p.name; }).join(', ') }); if (m.length) put({ id: 'pminus|' + c, corp: c, owner: o, menu: 'goods', sub: 'cost', title: c + ' 재고가 마이너스인 상품 ' + m.length + '개', why: m.map(function (p) { return p.sku + ' (' + p.stock + ')'; }).join(', ') }); }); }
    // 크림·포이즌 발송 대기 / 동기화
    var R = resell(T); [GEN, SEL].forEach(function (c) { var o = c === GEN ? KIM : JIN, w = R.poizon.filter(function (x) { return x.corp === c && x.tab === 'WAIT_SHIPPING'; }); if (w.length) put({ id: 'ship|pzn|' + c, lv: '오늘', corp: c, owner: o, menu: 'sales', sub: 'resell', title: c + ' 포이즌 발송 대기 ' + w.length + '건', why: w.slice(0, 2).map(function (x) { return x.name; }).join(', ') });
      [['krm_synced_', '크림'], ['pzn_synced_', '포이즌']].forEach(function (k) { var d = ymd(cfg[k[0] + c]); if (d && diff(today, d) >= 3) put({ id: 'sync|' + k[0] + c, lv: diff(today, d) >= 14 ? '긴급' : '검토', corp: c, owner: o, menu: 'system', title: c + ' ' + k[1] + ' 자료가 ' + diff(today, d) + '일째 갱신 안 됨', why: '마지막 갱신 ' + d }); }); });
    // 통장·AI보고 최신성
    if (S.bank.to && diff(today, S.bank.to) >= 3) put({ id: 'bankold', lv: '오늘', menu: 'system', title: '셀렉트인 통장 자료가 ' + md(S.bank.to) + '까지만 있어요', why: '그 뒤 입금은 확인할 수 없음' });
    var ai = T.aiReport && T.aiReport.raw && T.aiReport.raw[1] ? ymd(T.aiReport.raw[1][1]) : ''; if (ai && diff(today, ai) >= 2) put({ id: 'aiold', corp: '전체', menu: 'work', sub: 'ai', title: 'ChatGPT 운영보고가 ' + diff(today, ai) + '일째 멈춰 있어요', why: '마지막 보고 ' + ai + ' — Claude 교차검토도 대기 중' });
    // 월마감: 보낸 값과 지금 장부+누락분 비교
    var pv = prevYm(ym), sent = String(cfg['mc_sent_' + pv] || ''); if (/가마감/.test(sent)) put({ id: 'close|' + pv, corp: '전체', menu: 'sales', sub: 'check', title: (+pv.slice(5)) + '월 마감이 「가마감」 상태예요', why: '메일로 보낸 값 ' + won(num((sent.match(/[\d,]{6,}/) || [0])[0])) + '원, 지금 장부 ' + won(sum(L.filter(function (r) { return r.d.slice(0, 7) === pv; }), function (r) { return r.amt; })) + '원' });
    return Object.keys(out).map(function (k) { return out[k]; });
  }
  var LV = { '긴급': 0, '오늘': 1, '검토': 2 };
  /* 저장된 확인 기록과 합치기. store = { id: {ack, lv, title, first, gone} } — 고유 id 기준이라 중복이 생기지 않음 */
  var DEP = { resell: ['ledger', 'kream', 'poizon'], late: ['settle', 'bank'], ar: ['settle'], pay: ['events'], gs: ['events'], gsnew: ['events'], gp: ['events'], cost: ['ledger'], pcost: ['products'], ploss: ['products'], pminus: ['products'], ship: ['poizon'], sync: ['config'], bankold: ['bank'], aiold: ['aiReport'], close: ['config', 'ledger'] };
  function blind(T, id) { var k = id.split('|')[0]; return !!T && (DEP[k] || []).some(function (s) { return bad(T, s); }); }   // 근거 원본을 못 읽었으면 해결 여부를 판단하지 않는다
  function merge(A, store, today, T) {
    var st = JSON.parse(JSON.stringify(store || {})), seen = {}, list = A.map(function (a) {
      seen[a.id] = 1; var s = st[a.id] || (st[a.id] = { first: today }); delete s.gone;
      if (s.ack && LV[a.lv] < LV[s.lv]) { delete s.ack; s.again = 1; }        // 확인 뒤 더 급해지면 다시 띄움
      s.lv = a.lv; s.title = a.title; s.menu = a.menu; s.owner = a.owner;
      return Object.assign({}, a, { first: s.first, ack: s.ack || '', again: !!s.again, state: s.ack ? '확인함 · 미해결' : '확인 전' });
    }).sort(function (x, y) { return (x.ack ? 1 : 0) - (y.ack ? 1 : 0) || LV[x.lv] - LV[y.lv] || (/^src/.test(y.id) ? 1 : 0) - (/^src/.test(x.id) ? 1 : 0) || y.amt - x.amt || (x.id < y.id ? -1 : 1); });
    var held = Object.keys(st).filter(function (id) { return !seen[id] && !st[id].gone && blind(T, id); }).map(function (id) { var s = st[id]; return { id: id, title: s.title, owner: s.owner, menu: s.menu, state: '확인 불가', ack: s.ack || '' }; });
    var solved = Object.keys(st).filter(function (id) { return !seen[id] && (st[id].gone || !blind(T, id)); }).map(function (id) { var s = st[id]; if (!s.gone) s.gone = today; return { id: id, title: s.title, owner: s.owner, menu: s.menu, gone: s.gone, first: s.first, ack: s.ack || '', state: '해결됨' }; });
    solved.forEach(function (x) { if (diff(today, x.gone) > 30) delete st[x.id]; });
    return { list: list, held: held, solved: solved.filter(function (x) { return st[x.id]; }), store: st };
  }
  function ack(store, id, on, when) { var st = JSON.parse(JSON.stringify(store || {})); st[id] = st[id] || {}; if (on) { st[id].ack = when; delete st[id].again; } else delete st[id].ack; return st; }

  /* ---------- 통합 캘린더 ---------- */
  function calendar(T, today) {
    var S = settlements(T, today), G = gongu(T, today), out = [];
    S.rows.forEach(function (s) { if (s.d) out.push({ a: s.d, b: s.d, t: s.ar ? '거래처 입금' : '플랫폼 정산', corp: s.corp, title: s.ar && s.ch === '공동구매' ? s.note.split('·')[0].trim() : s.ch, amt: s.amt, st: s.cash === '입금 확인' ? '입금 확인' : s.st, menu: s.ar ? 'b2b' : 'sales' }); });
    G.forEach(function (g) { if (g.a && !g.off) out.push({ a: g.a, b: g.b, t: '공동구매', corp: SEL, title: g.title, st: g.st || '미확정', menu: 'gongu' }); if (g.pay && g.sellerAmt > 0 && !g.off) out.push({ a: g.pay, b: g.pay, t: '셀러 지급', corp: SEL, title: g.seller, amt: g.sellerAmt, st: g.sellerOut || '미확인', menu: 'gongu' }); });
    [['b2cG', GEN, '취합마감'], ['b2cS', SEL, '행사취합마감일자']].forEach(function (k) { objs(T, k[0]).forEach(function (r) { var a = ymd(r['시작']), b = ymd(r['종료']) || a, dl = ymd(r[k[2]]); if (!r['채널'] || !a) return; out.push({ a: a, b: b < a ? a : b, t: '플랫폼 행사', corp: k[1], title: r['채널'] + ' · ' + String(r['행사명']).replace(/\s+/g, ' ').trim(), st: r['상태'], menu: 'sales' }); if (dl) out.push({ a: dl, b: dl, t: '행사 마감', corp: k[1], title: r['채널'] + ' 취합 마감', st: r['상태'], menu: 'sales' }); }); });
    return out.sort(function (x, y) { return x.a < y.a ? -1 : x.a > y.a ? 1 : 0; });
  }

  /* 도매·B2B 거래처: 세금계산서 발행 기준 */
  function partners(L, today) {
    var by = group(L.filter(function (r) { return /도소매|공동구매/.test(r.grp); }), function (r) { return r.corp + '|' + String(r.shop).replace(/주식회사|\(주\)|\s/g, ''); });
    return Object.keys(by).map(function (k) { var X = by[k].sort(function (a, b) { return a.d < b.d ? 1 : -1; }), y = today.slice(0, 7); return { name: X[0].shop, corp: X[0].corp, grp: X[0].grp, n: X.length, amt: sum(X, function (r) { return r.amt; }), mon: sum(X.filter(function (r) { return r.d.slice(0, 7) === y; }), function (r) { return r.amt; }), last: X[0].d, unpaid: sum(X.filter(function (r) { return !r.paid && r.settle > 0; }), function (r) { return r.settle; }), memo: (X[0].note.split('/').slice(2).join('/') || '').trim() }; }).sort(function (a, b) { return b.amt - a.amt; });
  }

  /* ---------- 교차 검증표 ---------- */
  function checks(T, today) {
    var L = ledger(T), D = {}, out = [];
    ((T.dash && T.dash.raw) || []).forEach(function (r) { D[String(r[0]).trim()] = r[1]; });
    var a = ymd(D['월초']), b = ymd(D['기준일(확정)']);
    if (a && b) { var P = pnl(pick(L, a, b)); out.push({ name: '월누적 매출: 매출판 대시보드 ↔ OPS 2.0 재계산', a: num(D['월누적 매출']), b: P.sales, ok: Math.abs(num(D['월누적 매출']) - P.sales) < 1, note: a + ' ~ ' + b });
      out.push({ name: '월누적 이익: 매출판 표시 ↔ 원가 확인분만', a: num(D['월누적 이익']), b: P.profit, ok: Math.abs(num(D['월누적 이익']) - P.profit) < 1, note: '원가 없는 매출 ' + won(P.unknownSales) + '원이 매출판에서는 이익으로 잡힘' }); }
    objs(T, 'closing').forEach(function (r) { var t = num(r['합계']); if (!t) return; var s = pnl(L.filter(function (x) { return x.d.slice(0, 7) === r['월']; })).sales; out.push({ name: r['월'] + ' 월마감 이력 ↔ 지금 장부', a: t, b: s, ok: Math.abs(t - s) < 1, note: r['기록'] }); });
    var calc = L.filter(function (r) { return Math.abs(r.settle - r.cost - r.etc - r.profit) > 1; }); out.push({ name: '장부 행 계산식 (정산액 − 원가 − 기타 = 이익)', a: L.length, b: L.length - calc.length, ok: !calc.length, unit: '행', note: calc.length ? '어긋난 행 ' + calc.slice(0, 5).map(function (r) { return r.row; }).join(', ') : '전체 일치' });
    return out;
  }

  return { SEL: SEL, GEN: GEN, JIN: JIN, KIM: KIM, num: num, ymd: ymd, add: add, diff: diff, md: md, biz: biz, monthEnd: monthEnd, prevYm: prevYm, won: won, man: man, sum: sum, group: group, objs: objs, bad: bad, ledger: ledger, pnl: pnl, pick: pick, live: live, resell: resell, resellGap: resellGap, resellSale: resellSale, resellDay: resellDay, syncAt: syncAt, settlements: settlements, receivables: receivables, estFuture: estFuture, gongu: gongu, sellers: sellers, goods: goods, turnover: turnover, monitor: monitor, overseas: overseas, alerts: alerts, merge: merge, ack: ack, calendar: calendar, checks: checks, partners: partners };
});
