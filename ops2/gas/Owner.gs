/* 들어온 계정 = 배포한 계정 = 승인된 대표 계정일 때만 통과. 이메일이 비었거나 읽지 못하면 거부한다 (gas/App.gs · gas/Test.gs 공용) */
function ops2Mail_(u) { try { return String(u.getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; } }
function ops2Owner_() {
  var ok = String(ops2Conf_('OWNER') || '').trim().toLowerCase(), me = ops2Mail_(Session.getActiveUser()), run = ops2Mail_(Session.getEffectiveUser());
  return /^[^@\s,]+@[^@\s,]+$/.test(ok) && me === ok && run === ok;
}
function ops2Need_() { if (!ops2Owner_()) throw new Error('denied'); }
