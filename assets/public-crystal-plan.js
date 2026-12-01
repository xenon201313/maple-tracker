/* 이번 주 결정석을 넣으면 판매 한도 안에서 무엇을 팔지 보여 줍니다. 입력을 저장하거나 서버로 보내지 않습니다. */
(() => {
  'use strict';
  const form = document.getElementById('crystal-plan-form');
  const data = globalThis.MapleCrystalPriceData, core = globalThis.MapleCrystalPlan;
  if (!form || !data || !core) return;
  const list = form.querySelector('[data-plan-rows]');
  const stats = document.querySelector('[data-plan-stats]');
  const message = form.querySelector('[data-plan-message]');
  const actions = form.querySelector('[data-plan-actions]');
  const addButton = form.querySelector('[data-plan-add]');
  const format = new Intl.NumberFormat('ko-KR');
  const bosses = new Map(data.bosses.map(boss => [boss.id, boss]));
  const kinds = [['w', '주간 보스'], ['m', '월간 보스'], ['d', '일간 보스']];
  const maxRows = 40, maxCount = 999;
  // 새 줄은 가격이 확정된 결정석으로 시작합니다. 참고값인 결정석은 고를 때 표시가 붙습니다.
  const firstBoss = data.bosses.find(boss => !boss.ref) || data.bosses[0];
  // 같은 글자를 다시 쓰지 않습니다. 화면 낭독기가 바뀌지 않은 결과를 되풀이해 읽지 않습니다.
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  function korean(value) {
    let rest = BigInt(value);
    if (rest === 0n) return '0';
    const units = ['', '만', '억', '조'], parts = [];
    for (let index = 0; rest > 0n; index++) {
      const group = rest % 10000n;
      if (group) parts.unshift(format.format(Number(group)) + units[index]);
      rest /= 10000n;
    }
    return parts.join(' ');
  }
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function fillParty(select, boss, wanted) {
    select.replaceChildren();
    for (let size = 1; size <= boss.partyMax; size++) {
      const option = element('option', '', size === 1 ? '솔플' : size + '인');
      option.value = String(size);
      select.append(option);
    }
    select.value = String(Math.min(Math.max(1, wanted || 1), boss.partyMax));
  }

  function addRow(id, party, count) {
    const boss = bosses.get(id) || firstBoss;
    const row = element('div', 'plan-row'); row.setAttribute('role', 'listitem');
    const pick = element('select'); pick.dataset.role = 'boss'; pick.setAttribute('aria-label', '결정석');
    for (const [kind, title] of kinds) {
      const group = document.createElement('optgroup'); group.label = title;
      for (const item of data.bosses) {
        if (item.kind !== kind) continue;
        const option = element('option', '', item.base + ' (' + item.diff + ') · ' + korean(item.price) + (item.ref ? ' (참고값)' : ''));
        option.value = item.id;
        group.append(option);
      }
      if (group.children.length) pick.append(group);
    }
    pick.value = boss.id;
    const size = element('select'); size.dataset.role = 'party'; size.setAttribute('aria-label', '파티 인원');
    fillParty(size, boss, party);
    const amount = element('input'); amount.dataset.role = 'count'; amount.type = 'number'; amount.inputMode = 'numeric';
    amount.min = '0'; amount.max = String(maxCount); amount.step = '1'; amount.value = String(count); amount.setAttribute('aria-label', '이번 주 개수');
    const value = element('span', 'plan-value'), state = element('span', 'plan-state');
    const remove = element('button', 'plan-remove', '삭제'); remove.type = 'button'; remove.dataset.role = 'remove';
    pick.addEventListener('change', () => fillParty(size, bosses.get(pick.value), Number(size.value)));
    row.append(pick, size, amount, value, state, remove);
    list.append(row);
    return row;
  }

  function readRows() {
    let invalid = 0;
    const rows = [...list.children].map(row => {
      const input = row.querySelector('[data-role=count]');
      const count = input.value.trim() === '' ? 0 : Number(input.value);
      // 숫자로 읽을 수 없는 글자는 브라우저가 빈 값으로 돌려주므로, 빈칸과 구분해 잘못된 입력으로 알립니다.
      const ok = !input.validity.badInput && Number.isInteger(count) && count >= 0 && count <= maxCount;
      input.setAttribute('aria-invalid', String(!ok));
      if (!ok) invalid++;
      return { row, id: row.querySelector('[data-role=boss]').value, party: Number(row.querySelector('[data-role=party]').value), count: ok ? count : 0 };
    });
    return { rows, invalid };
  }

  function calculate() {
    const { rows, invalid } = readRows();
    const result = core.plan(rows, data.bosses, data.limit);
    // 같은 결정석을 여러 줄에 나눠 적은 경우 위에 있는 줄부터 판매로 채웁니다.
    const left = new Map(result.items.map(item => [item.key, item.sell]));
    for (const entry of rows) {
      const boss = bosses.get(entry.id), key = entry.id + '|' + entry.party;
      const sell = Math.min(entry.count, left.get(key) || 0);
      left.set(key, (left.get(key) || 0) - sell);
      const state = !entry.count ? 'empty' : sell === entry.count ? 'all' : sell ? 'part' : 'none';
      const value = entry.row.querySelector('.plan-value');
      entry.row.dataset.state = state;
      setText(value, korean(Math.floor(boss.price / entry.party)));
      value.toggleAttribute('data-ref', !!boss.ref);
      setText(entry.row.querySelector('.plan-state'), state === 'empty' ? '—' : state === 'all' ? '전부 판매' : state === 'part' ? sell + '개만 판매' : '한도 밖');
      entry.row.querySelector('[data-role=remove]').setAttribute('aria-label', boss.base + ' (' + boss.diff + ') 줄 삭제');
    }
    const tiles = [
      ['판매', result.sold + ' / ' + result.limit + '개'],
      ['주간 수입', korean(result.income) + ' 메소'],
      ['한도 밖', result.lostCount ? result.lostCount + '개 · ' + korean(result.lostValue) + ' 메소' : '없음'],
      ['판매 기준선', result.lostCount ? korean(result.floor) + ' 메소' : '여유 ' + result.left + '개']
    ];
    const cells = stats.querySelectorAll('dd');
    if (cells.length === tiles.length) tiles.forEach(([, value], index) => setText(cells[index], value));
    else stats.replaceChildren(...tiles.map(([name, value]) => {
      const tile = element('div'); tile.append(element('dt', '', name), element('dd', '', value)); return tile;
    }));
    stats.dataset.over = String(result.lostCount > 0);
    setText(message, invalid ? '개수는 0부터 ' + maxCount + '까지의 정수로 입력해 주세요.' : '');
    addButton.disabled = rows.length >= maxRows;
  }

  // 계산과 같은 순서(값이 높은 순, 같으면 가격·id·인원)로 줄을 늘어놓습니다.
  function sortRows() {
    const key = row => {
      const boss = bosses.get(row.querySelector('[data-role=boss]').value), party = Number(row.querySelector('[data-role=party]').value);
      return { value: Math.floor(boss.price / party), price: boss.price, id: boss.id, party };
    };
    const ordered = [...list.children].map(row => ({ row, ...key(row) }))
      .sort((a, b) => b.value - a.value || b.price - a.price || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.party - b.party));
    for (const entry of ordered) list.append(entry.row);
  }

  function load(entries) {
    list.replaceChildren();
    for (const [id, party, count] of entries) addRow(id, party, count);
    sortRows();
    calculate();
  }

  list.addEventListener('input', calculate);
  list.addEventListener('change', calculate);
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-role=remove]');
    if (!button) return;
    const row = button.closest('.plan-row'), next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    calculate();
    (next ? next.querySelector('[data-role=boss]') : addButton).focus();
  });
  addButton.addEventListener('click', () => {
    if (list.children.length >= maxRows) return;
    addRow(firstBoss.id, 1, 1).querySelector('[data-role=boss]').focus();
    calculate();
  });
  form.querySelector('[data-plan-sort]').addEventListener('click', () => { sortRows(); calculate(); });
  form.querySelector('[data-plan-example]').addEventListener('click', () => load(data.example));
  form.querySelector('[data-plan-clear]').addEventListener('click', () => { load([]); addButton.focus(); });
  form.addEventListener('submit', event => event.preventDefault());
  load(data.example);
  actions.hidden = false;
})();
