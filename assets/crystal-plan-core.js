/* 주간 판매 한도 안에서 값이 높은 결정석부터 파는 계산입니다. 화면·저장소와 무관한 순수 함수입니다. */
(function (root) {
  'use strict';
  // rows: [{id, party, count}], bosses: [{id, base, diff, kind, partyMax, price}]
  function plan(rows, bosses, limit) {
    const byId = new Map(bosses.map(boss => [boss.id, boss]));
    const merged = new Map();
    for (const row of rows || []) {
      const boss = byId.get(row.id), count = Number(row.count);
      if (!boss || !Number.isInteger(count) || count < 1) continue;
      const party = Math.min(Math.max(1, Math.trunc(Number(row.party)) || 1), boss.partyMax);
      const key = boss.id + '|' + party;
      const item = merged.get(key) || { key, id: boss.id, kind: boss.kind, name: boss.base + ' (' + boss.diff + ')', party, price: boss.price, value: Math.floor(boss.price / party), count: 0 };
      item.count += count;
      merged.set(key, item);
    }
    // 같은 값이면 결과가 실행 환경에 따라 달라지지 않도록 id와 인원으로 순서를 정합니다.
    const items = [...merged.values()].sort((a, b) => b.value - a.value || b.price - a.price || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.party - b.party));
    let left = limit, sold = 0, income = 0, lostCount = 0, lostValue = 0, floor = null;
    for (const item of items) {
      item.sell = Math.min(item.count, left);
      item.skip = item.count - item.sell;
      left -= item.sell;
      sold += item.sell;
      income += item.value * item.sell;
      lostCount += item.skip;
      lostValue += item.value * item.skip;
      if (item.sell) floor = item.value;
    }
    return { items, limit, sold, income, lostCount, lostValue, floor, left };
  }
  const api = { plan };
  root.MapleCrystalPlan = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
