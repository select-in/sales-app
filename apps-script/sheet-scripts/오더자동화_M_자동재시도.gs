// 사본(검토용) — 원본은 Apps Script 「오더자동화_M」 Code.gs 맨 아래
// 원래 본문은 이름만 바꿔 그대로 둠: syncFolderToMaster → syncFolderToMasterOnce_ , syncStockAndOrderRequest → syncStockAndOrderRequestOnce_
// 시간 트리거와 메뉴는 기존 함수 이름을 그대로 부르므로 손대지 않음

/**
 * 구글 일시 오류 자동 재시도 (2026-12-23)
 * - 구글 쪽 일시 오류일 때만 20초·40초 쉬고 최대 3번까지 시도합니다.
 * - 제목 행·중복 파일명 같은 자료 오류는 재시도 없이 바로 알립니다.
 * - 시작 후 2분이 지났으면 재시도하지 않습니다 (다음 정시 실행이 처리).
 */
function runWithRetry_(label, job) {
  const started = Date.now();
  const transient = /server error occurred|Service error|Service Spreadsheets failed|rate limit exceeded|error preparing the response|Service unavailable|Internal error|서버 오류|서비스 오류/i;
  for (let attempt = 1; ; attempt++) {
    try {
      return job();
    } catch (error) {
      const message = String((error && error.message) || error);
      if (attempt >= 3 || !transient.test(message) ||
          Date.now() - started > 120000) {
        throw error;
      }
      console.warn(label + ' 재시도 ' + attempt + '회: ' + message);
      Utilities.sleep(20000 * attempt);
    }
  }
}

function syncFolderToMaster() {
  return runWithRetry_('입고자료', syncFolderToMasterOnce_);
}

function syncStockAndOrderRequest() {
  return runWithRetry_('실재고·오더요청', syncStockAndOrderRequestOnce_);
}
