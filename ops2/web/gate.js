// 자동 생성 — contract.json / server/Gate.gs 를 고친 뒤 node ops2/tools/build.mjs
/* OPS 2.0 — 원본 표를 「필요한 열만」 잘라내는 규칙. Apps Script와 Node 테스트가 같은 파일을 쓴다.
 * 열 번호를 쓰지 않고 머리글 이름으로만 찾는다(AGENTS.md 10항). 필수 머리글이 없거나 겹치면 값을 추측하지 않고 오류로 돌려준다. */
var OPS2_GATE = (function () {
  function key(v) { return String(v == null ? '' : v).replace(/\s+/g, ''); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,\s원₩]/g, '')); return isFinite(n) ? n : 0; }
  var CELL_ERR = /^#(REF!|N\/A|ERROR!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)|^Loading\.\.\./;   // 시트 수식 오류·계산 중 → 값이 아니라 「없음」
  function acct(v) { return String(v == null ? '' : v).replace(/^'/, '').trim().toLowerCase(); }
  function head(values, need, scan) {
    scan = scan || 10;
    for (var i = 0; i < Math.min(scan, values.length); i++) {
      var seen = {}, idx = {}, cnt = {};
      (values[i] || []).forEach(function (c, j) {
        var k = key(c); if (!k) return;
        cnt[k] = (cnt[k] || 0) + 1; idx[cnt[k] === 1 ? k : k + '#' + cnt[k]] = j;
      });
      if (need.every(function (k) { return idx[k] != null; })) {
        var dup = need.filter(function (k) { return cnt[k] > 1; });
        if (dup.length) throw new Error('머리글 중복: ' + dup.join(', '));
        return { row: i, idx: idx };
      }
    }
    var first = {}; values.slice(0, scan).forEach(function (r) { (r || []).forEach(function (c) { first[key(c)] = 1; }); });
    throw new Error('머리글 없음: ' + need.filter(function (k) { return !first[k]; }).join(', '));
  }
  /* 통장 적요: 회사·정산 입금만 이름을 남기고 개인 이름은 가린다 */
  function bankMemo(v) {
    var t = String(v || '').trim();
    if (/정산|주식회사|\(주\)|유한|KREAM|poizon|에이블리|퀸잇|옥션|지마켓|롯데온|쿠팡|컴퍼니|커머스/i.test(t)) return t.split(/\s+/).slice(0, /^주식회사|^\(주\)$/.test(t) ? 2 : 1).join(' ');
    return '개인·기타';
  }
  /* ctx.skip = 이중 수집이라 빼야 하는 계정 목록. 저장소에 적지 않고 서버 설정에서 받는다. 설정이 없으면 겹쳐 셀 수 있으므로 실패로 돌려준다 */
  function project(src, values, ctx) {
    values = values || [];
    if (src.raw) {
      var lim = src.raw.match(/([A-Z])(\d+)$/);
      return { raw: values.slice(0, +lim[2]).map(function (r) { return (r || []).slice(0, lim[1].charCodeAt(0) - 64).map(function (c) { return CELL_ERR.test(String(c)) ? '' : c; }); }), n: values.length };
    }
    var skip = src.skip ? ctx && ctx.skip : [];
    if (!Array.isArray(skip)) throw new Error('이중 수집 제외 계정 설정 없음');
    skip = skip.map(acct);
    var h = head(values, src.need, src.scan), missing = src.cols.filter(function (c) { return h.idx[c] == null && (src.opt || []).indexOf(c) < 0; });
    /* 판단에 쓰는 열의 머리글이 두 개 이상이면 어느 쪽이 맞는지 모른다 → 첫 칸을 고르지 않고 비워 두고 알린다. 두 번째 열까지 계약에 적힌 표(최종정산액#2 등)와 twinOk 는 예외 */
    var twins = src.cols.filter(function (c) { return c.indexOf('#') < 0 && h.idx[c + '#2'] != null && src.cols.indexOf(c + '#2') < 0 && (src.twinOk || []).indexOf(c) < 0; }); twins.forEach(function (c) { h.idx[c] = null; });
    var body = values.slice(h.row + 1), allow = src.rowsAllow ? new RegExp(src.rowsAllow) : null, rows = [], total = 0, cellErr = 0, skipped = 0, blank = 0;
    body.forEach(function (r, i) {
      if (!r || !r.some(function (x) { return x !== '' && x != null; })) return;
      total++;
      if (allow && !allow.test(String(r[h.idx[src.cols[0]]]))) return;
      if (src.skip && r[h.idx[src.skip.when[0]]] === src.skip.when[1] && skip.indexOf(acct(r[h.idx[src.skip.col]])) >= 0) { skipped++; return; }
      if (src.rowsWhere === 'goods') {
        /* 재고가 빈칸·수식 오류·글자면 0개가 아니라 「재고 미확인」이라 남긴다. 숫자 0만 뺀다. 거르는 기준 칸 자체가 오류여도 남긴다 */
        var g = function (k) { var v = h.idx[k] == null ? '' : r[h.idx[k]]; return v == null ? '' : v; }, err = function (k) { return CELL_ERR.test(String(g(k))); }, q = String(g('재고')).replace(/[,\s]/g, '');
        var live = (g('재고관리') === 'Y' || err('재고관리')) && (!g('연결원본') || err('연결원본')) && !(/^[-+]?\d+(\.\d+)?$/.test(q) && Number(q) === 0); if (live && !/^[-+]?\d+(\.\d+)?$/.test(q)) blank++;
        if (!live && g('사방넷상태') !== '사방넷없음') return;
      }
      var out = src.cols.map(function (c) { var v = h.idx[c] == null ? '' : r[h.idx[c]]; if (v == null) return ''; if (CELL_ERR.test(String(v))) { cellErr++; return ''; } return v; });
      if (src.mask === 'bank') out[src.cols.indexOf('적요')] = bankMemo(out[src.cols.indexOf('적요')]);
      out.push(h.row + 2 + i); rows.push(out);           // 마지막 칸 = 시트 행 번호 (근거 표시용)
    });
    if (src.must && !total) throw new Error('표가 비어 있음 (0행)');   // 0원이 아니라 수집 실패로 본다
    return { cols: src.cols.concat(['_row']), rows: rows, n: total, missing: missing, cellErr: cellErr, skipped: skipped, twins: twins, blank: blank };
  }
  return { key: key, num: num, acct: acct, head: head, project: project, bankMemo: bankMemo };
})();
if (typeof module !== 'undefined') module.exports = OPS2_GATE;
