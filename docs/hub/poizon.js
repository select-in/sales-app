/* 셀렉트인 OPS — 포이즌 판매자센터 동기화 (북마크로 실행)
 * seller.poizon.com 에 로그인한 화면에서 실행 → 주문 관리 화면을 자동으로 넘겨 보며
 * 화면이 받아온 주문(발송 대기·발송 완료·거래 성공)을 모아 OPS 앱으로 보냄
 * - 로그인 정보·서명 값은 건드리지 않음. 포이즌 화면이 스스로 불러온 데이터만 읽음 (조회 전용)
 * - 창을 켜두면 10분마다 자동으로 다시 가져옴 */
(function () {
  if (!/(^|\.)seller\.poizon\.com$/.test(location.hostname)) { var adm = 'https://seller.poizon.com/main/bid/freely'; alert('포이즌 판매자센터 화면을 열게요.\n\n열린 화면에서 이 북마크를 한 번 더 누르면 동기화가 시작돼요.\n□ 겐더샵 로그인 → 동기화\n□ 셀렉트인 로그인 → 동기화\n두 계정 다 했는지 확인해 주세요.'); if (!window.open(adm, '_blank')) location.href = adm; return; }   // 다른 화면에서 누르면 포이즌 판매자센터를 새 탭으로 열어줌 (열린 뒤 한 번 더 누르면 동기화)
  if (window.__opsPzn) { window.__opsPzn.start(); return; }
  var HUB = 'https://select-in.github.io/sales-app/ops_work/', HUB_ORIGIN = 'https://select-in.github.io';
  var EVERY = 10 * 60 * 1000, hubWin = null, timer = null, busy = false;
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  var W = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- 화면이 받아온 주문 응답 모으기 ---------- */
  var CAP = [], waiters = [], bidWaiters = [];
  var of = window.fetch;
  window.fetch = function (u, opt) {
    var s = String(u && u.url || u), p = of.apply(this, arguments);
    if (/bidding\/query\/independent\/list/.test(s)) p.then(function (r) { r.clone().text().then(function (t) { var rec = { body: opt && opt.body, t: t, at: Date.now() }; bidWaiters.splice(0).forEach(function (w) { w(rec); }); }); }).catch(function () {});
    if (/orderPageList/.test(s)) p.then(function (r) { r.clone().text().then(function (t) { var rec = { body: opt && opt.body, t: t, at: Date.now() }; CAP.push(rec); waiters.splice(0).forEach(function (w) { w(rec); }); }); }).catch(function () {});
    return p;
  };
  function nextBid(ms) { return new Promise(function (ok) { var done = false; bidWaiters.push(function (r) { if (!done) { done = true; ok(r); } }); setTimeout(function () { if (!done) { done = true; ok(null); } }, ms || 15000); }); }
  function nextResp(ms) { return new Promise(function (ok) { var done = false; waiters.push(function (r) { if (!done) { done = true; ok(r); } }); setTimeout(function () { if (!done) { done = true; ok(null); } }, ms || 15000); }); }

  /* ---------- 화면 ---------- */
  var box = document.createElement('div');
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#fff;border:1px solid #d9e2dc;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.15);padding:14px 16px;width:300px;font:13px/1.5 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1b2a22';
  box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><b style="font-size:14px">OPS 포이즌 동기화</b><span id="opx" style="cursor:pointer;color:#888;font-size:16px">×</span></div>' +
    '<label style="display:flex;gap:8px;align-items:center;margin-bottom:6px">계정 <select id="opa" style="flex:1;padding:4px 6px;border:1px solid #ccc;border-radius:6px"><option>겐더샵</option><option>셀렉트인</option></select></label>' +
    '<label style="display:flex;gap:6px;align-items:center;margin-bottom:8px"><input type="checkbox" id="opauto" checked> 창 켜두면 10분마다 자동</label>' +
    '<div id="opchk" style="border:1px solid #e3c77a;background:#fff9e8;border-radius:8px;padding:8px;margin-bottom:8px;white-space:pre-line"></div>' +
    '<button id="opsw" style="display:none;margin-bottom:8px;width:100%;padding:7px;border:1px solid #1f7a52;border-radius:8px;background:#fff;color:#1f7a52;font-weight:600;cursor:pointer"></button>' +
    '<div id="opm" style="background:#f4f7f5;border-radius:8px;padding:8px;min-height:36px;white-space:pre-line">준비됐어요</div>' +
    '<button id="opgo" style="margin-top:8px;width:100%;padding:8px;border:0;border-radius:8px;background:#1f7a52;color:#fff;font-weight:600;cursor:pointer">지금 동기화</button>';
  document.body.appendChild(box);
  var $ = function (id) { return box.querySelector('#' + id); };
  var msg = function (t) { $('opm').textContent = t; };
  $('opx').onclick = function () { box.style.display = 'none'; };

  /* 겐더샵·셀렉트인 동기화 체크 — 이 PC에서 마지막으로 끝난 시각 (오늘 했으면 ✅) */
  function chk() {
    var td = new Date().toDateString(), left = [];
    var t = ['겐더샵', '셀렉트인'].map(function (a) {
      var v = Number(LS('opsPznAt_' + a) || 0), d = new Date(v), ok = v && d.toDateString() === td;
      if (!ok) left.push(a);
      return (ok ? '✅ ' : '⬜ ') + a + ' ' + (v ? (ok ? '오늘 ' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + d.toTimeString().slice(0, 5) : '기록 없음');
    }).join('\n');
    $('opchk').textContent = '오늘 동기화 체크 (이 PC 기준)\n' + t + (left.length ? '\n→ ' + left.join('·') + ' 로그인으로 동기화해 주세요' : '\n겐/셀 모두 완료');
  }
  chk();

  /* ---------- 주문 관리 화면 자동 넘기기 ---------- */
  function goOrders() {
    if (/\/main\/orders\/management/.test(location.pathname)) return Promise.resolve();
    history.pushState({}, '', '/main/orders/management'); dispatchEvent(new PopStateEvent('popstate', { state: {} }));
    return nextResp(20000).then(function () { return W(1500); });
  }
  function findTab(label) {
    var c = [].slice.call(document.querySelectorAll('div,span,li,button,a')).filter(function (e) { var t = (e.textContent || '').trim().replace(/\s+/g, ' '); return t === label || (t.indexOf(label) === 0 && /^\s*\(\s*[\d+,]+\s*\)\s*$/.test(t.slice(label.length))); });
    c = c.filter(function (e) { return !e.closest('table,.ant-table,.ant-select,.ant-menu'); });
    c.sort(function (a, b) { return a.querySelectorAll('*').length - b.querySelectorAll('*').length; });
    return c[0] || null;
  }
  function nextBtn() {   // 보이는 페이지네이션의 [다음] (비활성 아니면)
    var L = [].slice.call(document.querySelectorAll('.ant-pagination-next')).filter(function (n) { return n.getClientRects().length; });
    var n = L[L.length - 1]; if (!n || /disabled/.test(n.className) || n.getAttribute('aria-disabled') === 'true') return null;
    return n.querySelector('button,a') || n;
  }
  function click(el) { ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (t) { el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); }); }
  function pageRows(rec) {
    try { var j = JSON.parse(rec.t), P = j && j.data && j.data.pageOrderList; return { list: (P && P.dataList) || [], total: P && P.totalCount }; } catch (e) { return { list: [] }; }
  }
  function waitTab(label) {   // 화면이 다 그려질 때까지 (최대 20초)
    var n = 0;
    return new Promise(function (ok) { var t = setInterval(function () { var el = findTab(label); if (el || ++n > 40) { clearInterval(t); ok(el); } }, 500); });
  }
  function grab(label, maxPages) {
    var out = [];
    return waitTab(label).then(function (tab) {
    if (!tab) throw new Error('「' + label + '」 탭을 찾지 못했어요. 주문 관리 화면이 다 열린 뒤 다시 눌러 주세요');
    // 이미 선택된 탭을 누르면 화면이 다시 불러오지 않아서, 다른 탭(전체)을 먼저 눌러 둠
    var other = findTab('전체'), pre = other && other !== tab ? (function () { var q = nextResp(8000); click(other); return q; })() : Promise.resolve();
    return pre.then(function () { var p = nextResp(20000); click(tab); return p; }).then(function (rec) {
      if (!rec) throw new Error('「' + label + '」 목록 응답이 없었어요. 화면을 앞에 띄운 채 다시 눌러 주세요');
      var n = 1;
      var step = function (rec) {
        if (!rec) return out;
        out = out.concat(pageRows(rec).list);
        return W(900).then(function () {
        var nb = nextBtn();
        if (!nb || n >= maxPages) return out;
        n++; msg(label + ' 읽는 중… ' + n + '쪽');
        var q = nextResp(); click(nb); return q.then(step);
        });
      };
      return step(rec);
    });
    });
  }
  function money(v) { return v && v.money ? Number(v.money.amount) || 0 : (Number(v) || 0); }
  function row(o, tab) {
    var pi = o.productInfo || {}, tt = o.tradeTime || {};
    return {
      orderNo: String(o.orderNo || ''), status: o.orderItemStatusAdapter || '', tab: o.tabKey || tab, kind: (o.fulfillmentInfoResp && o.fulfillmentInfoResp.fulfillmentModeDesc) || '',
      style: pi.articleNumber || '', name: pi.spuTitle || '', brand: pi.brandName || '', option: pi.size || '',
      price: money(o.skuPrice), fee: o.poundageInfo ? money(o.poundageInfo.totalAmount) : '', payout: money(o.profitIncome),
      orderedAt: (tt.orderCreateTimeStr || '').replace(/\//g, '-'), deadline: (o.deliveryDeadlineStr || '').replace(/\//g, '-'), merchantId: String(o.merchantId || '')
    };
  }
  /* ---------- 입찰 중 (직접 입찰 → 일반 판매) ---------- */
  function bidRows(rec) {
    var out = [];
    try {
      var d = JSON.parse(rec.t).data || {};
      (d.contents || []).forEach(function (c) {
        var spec = String(c.saleSpec || '').split(','), inv = (c.skuInventoryInfoList || []).slice().sort(function (a, b) { return a.skuSort - b.skuSort; }), ex = {};
        (c.skuExtraInfoList || []).forEach(function (e) { ex[e.globalSkuId] = e; });
        var base = { style: c.articleNumber || '', name: c.spuTitle || '', brand: c.brandName || '', saleCount: Number(c.saleCount) || 0, cat: c.categoryName || '', spu: String(c.showSpuId || c.spuId || '') };
        if (!inv.length) inv = [{}];
        inv.forEach(function (v, i) {
          var e = ex[v.globalSkuId] || {}, bp = e.bidPrice && e.bidPrice.money ? Number(e.bidPrice.money.amount) || 0 : 0;
          out.push(Object.assign({}, base, { opt: String(spec.length === inv.length ? spec[i] : (inv.length === 1 ? c.saleSpec : '')).trim(), price: bp, cnt: Number(v.biddingRecord) || 0 }));
        });
      });
      return { list: out, total: d.total };
    } catch (e) { return { list: out }; }
  }
  function collectBids() {
    var out = [], n = 1, p0 = nextBid(20000);
    if (!/\/main\/bid\/freely/.test(location.pathname)) { history.pushState({}, '', '/main/bid/freely'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }
    else { var t = findTab('일반 판매'); if (t) click(t); }
    return p0.then(function (rec) {
      if (rec) return rec;
      // 화면이 목록을 다시 안 불러오면 [초기화]로 다시 불러오게 함
      var r = [].slice.call(document.querySelectorAll('a,button,span')).filter(function (e) { return (e.textContent || '').trim() === '초기화' && e.getClientRects().length; })[0];
      if (!r) return null; var q = nextBid(20000); click(r); return q;
    }).then(function (rec) {
      if (!rec) throw new Error('입찰 목록을 못 읽었어요');
      var step = function (rec) {
        if (!rec) return out;
        out = out.concat(bidRows(rec).list);
        return W(1200).then(function () {
          var nb = nextBtn(); if (!nb || n >= 40) return out;
          n++; msg('입찰 중 읽는 중… ' + n + '쪽'); var q = nextBid(); click(nb); return q.then(step);
        });
      };
      return step(rec);
    });
  }
  function collect() {
    var acct = $('opa').value, full = !LS('opsPznFull2_' + acct), res = { account: acct, rows: [], waitNos: [] };
    msg('주문 관리 화면 여는 중…');
    return goOrders().then(function () {
      msg('발송 대기 읽는 중…');
      return grab('발송 대기', 20);
    }).then(function (L) {
      var seen = {}; L.forEach(function (o) { var r = row(o, 'WAIT_SHIPPING'); if (seen[r.orderNo]) return; seen[r.orderNo] = 1; res.rows.push(r); res.waitNos.push(r.orderNo); });
      msg('발송 완료 읽는 중…'); return grab('발송 완료', 10);
    }).then(function (L) {
      L.forEach(function (o) { res.rows.push(row(o, 'SHIPPED')); });
      msg('거래 성공 읽는 중…' + (full ? ' (처음이라 여러 쪽)' : '')); return grab('거래 성공', full ? 15 : 3);
    }).then(function (L) {
      L.forEach(function (o) { res.rows.push(row(o, 'SUCCESS')); });
      res.full = full;
      msg('입찰 중 읽는 중…');
      return collectBids().then(function (B) { res.bids = B; }, function () { res.bids = null; });
    }).then(function () {
      var ids = {}; res.rows.forEach(function (r) { if (r.merchantId) ids[r.merchantId] = 1; }); ids = Object.keys(ids);
      if (ids.length > 1) throw new Error('읽는 도중 포이즌 로그인이 바뀌었어요. 저장하지 않았어요. 다시 [지금 동기화]를 눌러 주세요');
      res.merchantId = ids[0] || '';
      return res;
    });
  }

  /* ---------- 계정 고정 (포이즌 판매자 번호 ↔ 겐더샵/셀렉트인) ---------- */
  function acctMap() { try { return JSON.parse(LS('opsPznMap') || '{}'); } catch (e) { return {}; } }
  function checkAcct(res, ev) {
    var id = res.merchantId;   // 번호를 못 읽으면 어느 법인 로그인인지 알 수 없음 → 저장하지 않고 멈춤 (2026-12-30 대장 지시)
    if (!id) throw new Error('포이즌 판매자 번호를 읽지 못해 어느 법인인지 확인할 수 없어요. 저장하지 않았어요.' + (res.rows.length ? '\n다시 해도 같으면 알려 주세요' : '\n읽은 주문이 한 건도 없어요. 주문 관리 화면이 다 열린 뒤 다시 눌러 주세요'));
    var map = acctMap(), sel = res.account;   // 읽는 도중 선택이 바뀌어도 시작할 때 계정 기준
    if (want && map[id] && map[id] !== want) { setCur(map[id]); throw new Error('아직 「' + map[id] + '」 로그인이에요. 「' + want + '」 계정으로 로그인해 주세요'); }
    setCur(map[id] || '');
    if (map[id] && map[id] !== sel) {
      if (ev) throw new Error('이 포이즌 로그인은 「' + map[id] + '」 계정으로 연결돼 있어요. 계정을 바꿔 주세요');
      res.account = map[id]; $('opa').value = map[id];
    }
    if (!map[id]) {
      if (!ev) throw new Error('처음 보는 포이즌 로그인이에요. 계정을 확인하고 [지금 동기화]를 눌러 주세요');
      var used = Object.keys(map).filter(function (k) { return map[k] === sel; })[0];
      if (used && !confirm('「' + sel + '」은 다른 포이즌 로그인(번호 끝 ' + used.slice(-4) + ')에 연결돼 있어요.\n지금 로그인한 계정(번호 끝 ' + id.slice(-4) + ')도 「' + sel + '」로 저장할까요?')) throw new Error('취소했어요. 저장하지 않았어요');
      map[id] = sel; LS('opsPznMap', JSON.stringify(map));
    }
    return res;
  }

  /* ---------- OPS 앱으로 보내기 ---------- */
  function openHub() {
    if (!hubWin || hubWin.closed) hubWin = window.open(HUB + '#channel', 'opsHub');
    if (!hubWin) return Promise.reject(new Error('팝업이 막혔어요. 주소창 오른쪽에서 팝업 허용 후 [지금 동기화]를 눌러 주세요'));
    return new Promise(function (res, rej) {
      var n = 0, on = function (e) { if (e.origin === HUB_ORIGIN && e.data && e.data.type === 'hub_ready') { clearInterval(t); window.removeEventListener('message', on); res(hubWin); } };
      window.addEventListener('message', on);
      var ping = function () { try { hubWin.postMessage({ type: 'pzn_ping' }, HUB_ORIGIN); } catch (e) {} };
      var t = setInterval(function () { if (++n > 60) { clearInterval(t); window.removeEventListener('message', on); rej(new Error('OPS 앱이 열리지 않았어요 (OPS 로그인 확인)')); return; } ping(); }, 1000);
      ping();
    });
  }
  function send(res) {
    return openHub().then(function (w) {
      return new Promise(function (ok, bad) {
        var batch = Date.now();
        var on = function (e) {
          if (e.origin !== HUB_ORIGIN || !e.data || e.data.batch !== batch) return;
          window.removeEventListener('message', on);
          if (e.data.type === 'pzn_saved') ok(e.data); else bad(new Error(e.data.message || 'OPS 저장 실패'));
        };
        window.addEventListener('message', on);
        w.postMessage({ type: 'pzn_rows', batch: batch, account: res.account, rows: res.rows, waitNos: res.waitNos, waitOk: true, bids: res.bids || undefined }, HUB_ORIGIN);
        setTimeout(function () { window.removeEventListener('message', on); bad(new Error('OPS 저장 응답이 없어요')); }, 3 * 60 * 1000);
      });
    });
  }

  /* 포이즌 로그인 여부 · 로그아웃 (화면의 로그아웃 메뉴를 찾아 누름. 못 찾으면 직접 눌러 달라고 안내) */
  function vis(e) { return e.getClientRects().length > 0; }
  function isOut() { return !/^\/main/.test(location.pathname) && [].slice.call(document.querySelectorAll('input[type=password]')).some(vis); }
  var OUT_RE = /^(로그아웃|로그 아웃|log ?out|sign ?out|退出登录|退出登錄|退出|登出)$/i;
  function outItem() {
    var L = [].slice.call(document.querySelectorAll('li,a,button,div,span,p')).filter(function (e) { return !box.contains(e) && OUT_RE.test((e.textContent || '').trim()) && vis(e); });
    return L[L.length - 1] || null;   // 가장 안쪽 글자
  }
  function hover(e) { ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove'].forEach(function (t) { e.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); }); }
  function logout() {
    var trig = [].slice.call(document.querySelectorAll('.ant-dropdown-trigger,[class*="avatar" i],[class*="user" i],[class*="account" i]')).filter(function (e) { return !box.contains(e) && vis(e) && e.getBoundingClientRect().top < 90; }).slice(0, 12);
    var i = 0;
    var find = function () {
      var it = outItem(); if (it) return Promise.resolve(it);
      if (i >= trig.length * 2) return Promise.resolve(null);
      var t = trig[i % trig.length]; if (i++ < trig.length) hover(t); else if (/ant-dropdown-trigger/.test(String(t.className))) click(t); else return find();   // 마우스 올리기 → 안 되면 드롭다운만 클릭
      return W(500).then(find);
    };
    return find().then(function (it) {
      if (!it) return false;
      click(it);
      var n = 0;
      var wait = function () {
        return W(500).then(function () {
          if (isOut()) return true;
          var m = [].slice.call(document.querySelectorAll('.ant-modal,.ant-popover')).filter(function (e) { return vis(e) && /로그아웃|log ?out|sign ?out|退出|登出/i.test(e.textContent || ''); })[0];
          var ok = m && m.querySelector('.ant-btn-primary'); if (ok) click(ok);   // 「로그아웃할까요?」 확인창
          return ++n < 16 ? wait() : false;
        });
      };
      return wait();
    });
  }

  /* ---------- 겐더샵 ↔ 셀렉트인 전환: 로그아웃 → 로그인 화면 → 로그인되면 이어서 동기화 ----------
   * 비밀번호는 읽지도 저장하지도 않음 (로그인은 크롬 자동완성으로 직접) */
  var cur = '', want = '', queued = '', waitT = null;
  try { var nx = JSON.parse(LS('opsPznNext') || 'null'); if (nx && Date.now() - nx.at < 30 * 60 * 1000) want = nx.a; } catch (e) {}
  function setWant(a) { want = a; LS('opsPznNext', a ? JSON.stringify({ a: a, at: Date.now() }) : ''); }
  function setCur(a) { cur = a; swBtn(); }
  function swBtn() { var b = $('opsw'), to = cur === '겐더샵' ? '셀렉트인' : cur === '셀렉트인' ? '겐더샵' : ''; b.style.display = to && !waitT ? '' : 'none'; b.textContent = to + '으로 전환 (로그아웃 → 로그인)'; b.onclick = function () { ask(to); }; }
  function ask(to) {
    if (!cur || to === cur) return;
    if (!confirm('지금 「' + cur + '」 로그인을 로그아웃하고 「' + to + '」 계정으로 다시 로그인할까요?')) { $('opa').value = cur; return; }
    if (busy) { $('opa').value = cur; queued = to; msg('지금 동기화가 끝나면 「' + to + '」 전환을 위해 로그아웃할게요'); return; }
    $('opa').value = to; go(to);
  }
  function go(to) {
    queued = ''; setWant(to); msg('로그아웃하는 중…');
    logout().then(function (ok) { waitLogin(ok ? '' : '로그아웃 메뉴를 못 찾았어요. 화면에서 직접 로그아웃한 뒤 '); });
  }
  function waitLogin(pre) {   // 로그인될 때까지 기다렸다가 자동으로 동기화
    clearInterval(waitT); var seenOut = isOut(), n = 0;
    $('opa').value = want || $('opa').value;
    msg((pre || '') + '「' + $('opa').value + '」 계정으로 로그인해 주세요\n(이메일 칸을 누르면 크롬에 저장된 계정을 고를 수 있어요)\n로그인되면 자동으로 동기화돼요. 이 창이 사라지면 북마크를 한 번 더 눌러 주세요');
    waitT = setInterval(function () {
      if (isOut()) { seenOut = true; n = 0; return; }
      if (!seenOut || ++n < 3) return;
      clearInterval(waitT); waitT = null; cur = ''; swBtn(); run();
    }, 1500);
    swBtn();
  }
  function run(ev) {
    if (busy) return;
    if (isOut()) { if (!waitT) waitLogin(); return; }
    if (waitT) { if (!ev) return; clearInterval(waitT); waitT = null; }
    busy = true; $('opgo').disabled = true;
    if (ev && (!hubWin || hubWin.closed)) hubWin = window.open(HUB + '#channel', 'opsHub');
    var t0 = Date.now();
    collect().then(function (res) { return checkAcct(res, ev); }).then(function (res) {
      msg('OPS로 보내는 중… 주문 ' + res.rows.length + '건 (발송 대기 ' + res.waitNos.length + ')');
      return send(res).then(function (r) {
        if (res.full) LS('opsPznFull2_' + res.account, '1');
        LS('opsPznAcct', res.account); LS('opsPznAt_' + res.account, String(Date.now())); chk(); setWant(''); setCur(res.account);
        msg('완료 ' + new Date().toTimeString().slice(0, 5) + ' (' + Math.round((Date.now() - t0) / 1000) + '초)\n발송 대기 ' + res.waitNos.length + '건 · 추가 ' + (r.added || 0) + ' / 갱신 ' + (r.updated || 0) + (res.bids ? '\n입찰 중 ' + res.bids.length + '개 사이즈' : '\n입찰 목록은 이번엔 못 읽음') + ($('opauto').checked ? '\n다음 자동 동기화 10분 뒤' : ''));
      });
    }).catch(function (e) { msg('⚠ ' + (e && e.message || e)); })
      .then(function () { busy = false; $('opgo').disabled = false; swBtn(); if (queued) go(queued); });
  }
  var saved = LS('opsPznAcct'); if (saved) $('opa').value = saved;
  if (saved && Object.keys(acctMap()).some(function (k) { return acctMap()[k] === saved; })) setCur(saved);
  $('opgo').onclick = run;
  $('opauto').onchange = function () { clearInterval(timer); if (this.checked) timer = setInterval(run, EVERY); };
  timer = setInterval(run, EVERY);
  $('opa').addEventListener('change', function () { if (cur && this.value !== cur) ask(this.value); });   // 계정을 바꾸면 로그아웃 → 재로그인
  window.addEventListener('message', function (e) { if (e.origin === HUB_ORIGIN && e.data && e.data.type === 'pzn_run') { if (!hubWin || hubWin.closed) hubWin = e.source; run(); } });
  /* 북마크를 누르면 바로 동기화. 처음 쓰는 PC(계정 연결 전)만 계정 확인 후 버튼을 누름. OPS 창은 누른 순간에 열어야 팝업이 안 막힘 */
  function start() {
    box.style.display = ''; chk(); if (busy || waitT) return;
    if (isOut()) { waitLogin(); return; }
    if (want) $('opa').value = want;
    if (!LS('opsPznAcct')) { msg('처음 한 번만: 지금 로그인한 계정(겐더샵/셀렉트인)을 고르고 [지금 동기화]를 눌러 주세요'); return; }
    if (!hubWin || hubWin.closed) hubWin = window.open(HUB + '#channel', 'opsHub');
    run();
  }
  window.__opsPzn = { show: function () { box.style.display = ''; }, run: run, start: start };
  start();
})();
