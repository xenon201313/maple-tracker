/* 한 번도 쓰지 않은 장부에서만 첫 화면 안내를 보여 줍니다. 장부를 읽기만 하고 저장소에는 쓰지 않습니다. */
(() => {
  'use strict';
  const root = document.documentElement;
  // index.html 머리말의 첫 그리기 전 확인과 같은 기준입니다.
  // 기록·캐릭터·손익·강화 내역·계획이 있는 장부, 그리고 모두 지웠더라도 자동 보관본이나 삭제 표식이 남은 장부는 쓰던 장부로 봅니다.
  function hasRecords() {
    const planner = db.planner || {};
    return (db.backupSnapshots || []).length > 0
      || MaplePlannerState.sections.some(key => (planner[key] || []).length > 0)
      || hasTrackerDataForBackup(db);
  }
  function update() {
    let filled;
    try { filled = hasRecords(); } catch { return; }
    root.classList.toggle('ledger-has-records', filled);
  }
  // 저장·계정 장부 전환·화면 이동 뒤에는 항상 다시 그리므로 그때 함께 확인합니다.
  document.addEventListener('workspace:render', update);
  document.addEventListener('workspace:page', update);
  update();
})();
