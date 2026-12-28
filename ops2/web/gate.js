// 자동 생성 — contract.json / server/Gate.gs 를 고친 뒤 node ops2/tools/build.mjs
/* OPS 2.0 — 원본 표를 「필요한 열만」 잘라내는 규칙. Apps Script와 Node 테스트가 같은 파일을 쓴다.
 * 열 번호를 쓰지 않고 머리글 이름으로만 찾는다(AGENTS.md 10항). 필수 머리글이 없거나 겹치면 값을 추측하지 않고 오류로 돌려준다. */
var OPS2_GATE = (function () {
  function key(v) { return String(v == null ? '' : v).replace(/\s+/g, ''); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,\s원₩]/g, '')); return isFinite(n) ? n : 0; }
  function head(values, need) {
    for (var i = 0; i < Math.min(10, values.length); i++) {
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
    var first = {}; values.slice(0, 10).forEach(function (r) { (r || []).forEach(function (c) { first[key(c)] = 1; }); });
    throw new Error('머리글 없음: ' + need.filter(function (k) { return !first[k]; }).join(', '));
  }
  /* 통장 적요: 회사·정산 입금만 이름을 남기고 개인 이름은 가린다 */
  function bankMemo(v) {
    var t = String(v || '').trim();
    if (/정산|주식회사|\(주\)|유한|KREAM|poizon|에이블리|퀸잇|옥션|지마켓|롯데온|쿠팡|컴퍼니|커머스/i.test(t)) return t.split(/\s+/).slice(0, /^주식회사|^\(주\)$/.test(t) ? 2 : 1).join(' ');
    return '개인·기타';
  }
  function project(src, values) {
    values = values || [];
    if (src.raw) return { raw: values.map(function (r) { return (r || []).slice(0, 9).map(function (c, j) { return src.tab === '오늘현황' && j === 4 && r[1] === '사방넷' ? '' : c; }); }), n: values.length };
    var h = head(values, src.need), missing = src.cols.filter(function (c) { return h.idx[c] == null; });
    var body = values.slice(h.row + 1), allow = src.rowsAllow ? new RegExp(src.rowsAllow) : null, rows = [], total = 0;
    body.forEach(function (r, i) {
      if (!r || !r.some(function (x) { return x !== '' && x != null; })) return;
      total++;
      if (allow && !allow.test(String(r[h.idx[src.cols[0]]]))) return;
      if (src.rowsWhere === 'goods') {
        var g = function (k) { return r[h.idx[k]]; };
        var live = g('재고관리') === 'Y' && !g('연결원본') && num(g('재고')) !== 0;
        if (!live && g('사방넷상태') !== '사방넷없음') return;
      }
      var out = src.cols.map(function (c) { var v = h.idx[c] == null ? '' : r[h.idx[c]]; return v == null ? '' : v; });
      if (src.mask === 'bank') out[src.cols.indexOf('적요')] = bankMemo(out[src.cols.indexOf('적요')]);
      out.push(h.row + 2 + i); rows.push(out);           // 마지막 칸 = 시트 행 번호 (근거 표시용)
    });
    return { cols: src.cols.concat(['_row']), rows: rows, n: total, missing: missing };
  }
  return { key: key, num: num, head: head, project: project, bankMemo: bankMemo };
})();
if (typeof module !== 'undefined') module.exports = OPS2_GATE;
