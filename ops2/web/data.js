/* 자료 가져오기 — 네 가지 통로, 결과 모양은 같다.
 *  api      : ops.select-in.com 배포판. 로그인(Cloudflare Access) 뒤의 /api 만 부른다. 시트 ID·키는 브라우저에 없다.
 *  gas      : 구글 로그인 웹앱(gas/App.gs). 같은 프로젝트의 함수만 google.script.run 으로 부른다. 시트 ID는 브라우저에 없다.
 *  artifact : claude.ai 비공개 검증판. 보는 사람 본인의 Google Sheets 연결로 읽기 도구(get_values)만 부른다.
 *             시트 연결 정보는 화면 파일이 아니라 비공개 저장소(ops/config)에서 읽는다. 실데이터를 화면 묶음에 넣지 않는다. 화면이 공유돼도 보는 사람의 시트 권한으로만 읽힌다.
 *  snapshot : 개발용. 내 컴퓨터(localhost)에서만 저장본(tables.json)을 읽는다. */
var OPS2_DATA = (function () {
  var SERVER = 'Google Sheets', LS = 'ops2.ack', mode = '', mcp = null, db = null, books = null, build = '';
  function wait(p, ms) { return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); })]); }
  function json(u, o) { return fetch(u, Object.assign({ redirect: 'manual' }, o)).then(function (r) { if (r.type === 'opaqueredirect') throw Object.assign(new Error('로그인 만료'), { status: 401 }); if (!r.ok) throw Object.assign(new Error('응답 ' + r.status), { status: r.status }); return r.json(); }); }
  function colName(i) { var s = ''; i++; while (i) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function values(book, range) {
    return mcp.callTool(SERVER, 'get_values', { spreadsheetId: books[book], range: range }).then(function (r) { var p = r.payload; if (typeof p === 'string') p = JSON.parse(p); return (p && p.values) || []; });
  }
  /* 큰 표는 머리글을 먼저 읽고 필요한 열만 세로로 받아 합친다 */
  function wide(s) {
    var q = "'" + s.tab + "'!";
    return values(s.book, q + 'A1:BZ10').then(function (h) {
      var H = OPS2_GATE.head(h, s.need, s.scan), cs = s.cols.filter(function (c) { return H.idx[c] != null; });
      return Promise.all(cs.map(function (c) { var L = colName(H.idx[c]); return values(s.book, q + L + (H.row + 1) + ':' + L); })).then(function (C) {
        var n = Math.max.apply(null, C.map(function (x) { return x.length; })), rows = [];
        for (var i = 0; i < n; i++) rows.push(C.map(function (x) { return x[i] && x[i][0] != null ? x[i][0] : ''; }));
        var t = OPS2_GATE.project(s, rows, ctx()); t.rows.forEach(function (r) { r[r.length - 1] += H.row; }); return t;
      });
    });
  }
  function ctx() { return { skip: books && Array.isArray(books._skip) ? books._skip : null }; }
  function one(id) {
    var s = OPS2_CONTRACT.sources[id];
    var p = s.raw ? values(s.book, "'" + s.tab + "'!" + s.raw).then(function (v) { return OPS2_GATE.project(s, v, ctx()); }) : id === 'products' ? wide(s) : values(s.book, "'" + s.tab + "'!" + (s.range || 'A1:AZ')).then(function (v) { return OPS2_GATE.project(s, v, ctx()); });
    return p.catch(function (e) { return { err: e && e.code ? '연결 오류 (' + e.code + ')' : String(e && e.message || e).slice(0, 120) }; }).then(function (t) { t.tab = s.tab; return t; });
  }
  function gas(f, a) { return new Promise(function (ok, no) { google.script.run.withSuccessHandler(function (t) { try { ok(JSON.parse(t)); } catch (e) { no(new Error('자료 서버 응답 없음')); } }).withFailureHandler(function (e) { no(/denied/.test(e && e.message) ? Object.assign(new Error('접근할 수 없는 계정이에요'), { status: 403 }) : new Error('구글 서버에서 읽지 못했어요')); })[f](a); }); }
  function init() {
    if (window.google && google.script && google.script.run) { mode = 'gas'; return Promise.resolve(mode); }
    var c = window.claude;
    if (!c || !c.use) { mode = /^(localhost|127\.|$)/.test(location.hostname) ? 'snapshot' : 'api'; return Promise.resolve(mode); }
    mode = 'artifact'; return connect();
  }
  function connect() {
    var c = window.claude;
    return Promise.all([wait(c.use('mcp').catch(function () { return null; }), 15000), wait(c.use('db').catch(function () { return null; }), 15000)]).then(function (r) {
      mcp = r[0]; db = r[1]; if (!db) return mode;
      return wait(db.doc('ops/config').get(), 10000).then(function (s) { books = s && s.exists ? s.data().books || null : null; }).catch(function () {}).then(function () { return mode; });
    });
  }
  function snapshot() { return mode === 'snapshot' ? json('tables.json') : Promise.resolve(null); }
  /* 원본별로 하나씩 갱신. 실패한 원본은 err로 표시하고, 다른 원본은 계속 */
  function live(onPart) { return mode === 'artifact' && (!mcp || !books) ? connect().then(function () { return read(onPart); }) : read(onPart); }      // 연결이 늦게 허용돼도 「새로 불러오기」로 다시 붙는다
  function read(onPart) {
    if (mode === 'api' || mode === 'gas') {
      var fail = [], G = ['core', 'goods', 'gongu', 'source'];
      return Promise.all(G.map(function (g) {
        return (mode === 'gas' ? gas('ops2Tables', g) : json('/api/tables?g=' + g, { credentials: 'same-origin' })).then(function (j) { if (j && j.off) throw Object.assign(new Error('off'), { off: true }); if (!j || !j.tables) throw new Error('자료 서버 응답 없음'); onPart(j.tables); }).catch(function (e) {
          fail.push(e); var o = {}; Object.keys(OPS2_CONTRACT.sources).forEach(function (k) { if (OPS2_CONTRACT.sources[k].group === g) o[k] = { err: '자료 서버에서 읽지 못함', tab: OPS2_CONTRACT.sources[k].tab }; }); onPart(o);      // 묶음 하나가 실패해도 나머지는 보여주고, 실패한 원본은 「확인 불가」
        });
      })).then(function () { var no = fail.filter(function (e) { return e.off || e.status === 401 || e.status === 403; })[0]; if (no) throw no; if (fail.length === G.length) throw fail[0]; });
    }
    if (!mcp || !books) return Promise.reject(new Error(!mcp ? '미연동: 이 화면에서 구글시트 연결을 쓸 수 없어요' : '미연동: 시트 연결 정보를 읽지 못했어요'));
    var ids = Object.keys(OPS2_CONTRACT.sources), bad = 0;
    function work() { var id = ids.shift(); if (!id) return Promise.resolve(); return one(id).then(function (t) { var o = {}; o[id] = t; if (t.err) bad++; onPart(o); return bad > 6 ? null : work(); }); }
    return Promise.all([work(), work(), work(), work()]).then(function () { if (bad > 6) throw new Error('구글시트에서 읽지 못했어요'); });
  }
  /* 확인 기록을 읽지 못했으면 { ro: true }. 이때 저장하면 기존 기록을 빈 값으로 덮어쓰게 되므로 저장을 막는다 */
  function isMap(x) { return !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(function (k) { return x[k] && typeof x[k] === 'object'; }); }
  function loadAck() {
    var ls = function () { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
    if (mode === 'gas') return gas('ops2State').then(function (j) { build = j.build || ''; return isMap(j.store) && !j.broken ? { store: j.store, demo: j.demo === true } : { store: {}, ro: true, demo: j.demo === true }; }).catch(function () { return { store: {}, ro: true }; });
    if (mode === 'api') return json('/api/state').then(function (j) { if (!j || !isMap(j.store)) return { store: {}, ro: true }; return { store: j.store }; }).catch(function () { return { store: {}, ro: true }; });
    if (mode === 'artifact') return db ? wait(db.doc('ops/alerts').get(), 10000).then(function (s) { if (!s || (!s.exists && s.metadata && s.metadata.fromCache)) return { store: ls(), ro: true }; if (!s.exists) return { store: {} }; var t = JSON.parse(s.data().json); return isMap(t) ? { store: t } : { store: ls(), ro: true }; }).catch(function () { return { store: ls(), ro: true }; }) : Promise.resolve({ store: ls(), ro: true });
    return Promise.resolve({ store: ls() });
  }
  function saveAck(store) {
    if (mode === 'gas') return gas('ops2Save', JSON.stringify(store)).then(function (j) { if (!j || !j.ok) throw new Error('저장 실패'); });
    if (mode === 'api') return json('/api/state', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-ops2': '1' }, body: JSON.stringify({ store: store }) });
    try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) {}
    return db ? db.doc('ops/alerts').set({ json: JSON.stringify(store) }) : Promise.resolve();
  }
  return { init: init, snapshot: snapshot, live: live, loadAck: loadAck, saveAck: saveAck, mode: function () { return mode; }, canLive: function () { return mode === 'api' || mode === 'gas' || !!(mcp && books); }, power: function (on) { return gas('ops2Live', on); }, build: function () { return build; } };
})();
