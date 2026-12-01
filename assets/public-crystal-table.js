/* 가격표의 파티 인원 보기와 이름 찾기만 담당합니다. 저장소와 서버를 쓰지 않습니다. */
(() => {
  'use strict';
  const controls = document.getElementById('crystal-controls');
  // 주간·월간·일간 표를 함께 다룹니다. 1인 몫 칸이 없는 표는 이름 찾기만 따릅니다.
  const tables = [...document.querySelectorAll('table.crystal-table')].map(table => ({
    section: table.closest('.section'),
    head: table.querySelector('[data-share-head]'),
    rows: [...table.tBodies[0].rows]
  }));
  if (!controls || !tables.length) return;
  const party = controls.elements.party, query = controls.elements.query;
  const status = controls.querySelector('[data-crystal-status]');
  const format = new Intl.NumberFormat('ko-KR');
  // 띄어쓰기·괄호·가운뎃점을 빼고 비교합니다. "카링 (하드)"와 "카링하드"가 같은 줄을 찾습니다.
  // 한글을 입력하는 도중의 낱자(ㅋ 등)는 아직 글자가 아니므로 찾는 말에서 뺍니다.
  const fold = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[\s()·\u1100-\u11FF]+/g, '');

  function update() {
    const wanted = party.value === 'max' ? 0 : Number(party.value);
    const needle = fold(query.value);
    const counts = tables.map(table => {
      let visible = 0;
      for (const row of table.rows) {
        const cell = row.querySelector('[data-share]');
        if (cell) {
          const price = Number(row.dataset.price), max = Number(row.dataset.partyMax);
          const size = wanted ? Math.min(wanted, max) : max;
          const note = document.createElement('small');
          note.textContent = wanted && wanted > max ? '최대 ' + max + '인 파티' : size + '인 파티';
          cell.replaceChildren(format.format(Math.floor(price / size)), note);
        }
        row.hidden = !!needle && !fold(row.dataset.boss).includes(needle);
        if (!row.hidden) visible++;
      }
      if (table.head) table.head.textContent = wanted ? wanted + '인 파티 1인 몫' : '최대 인원 1인 몫';
      return visible;
    });
    const shown = counts.reduce((sum, count) => sum + count, 0);
    // 찾는 동안에는 맞는 줄이 없는 표를 구역째 접습니다. 어느 표에도 없으면 구역은 그대로 두어 화면이 출렁이지 않게 합니다.
    tables.forEach((table, index) => { if (table.section) table.section.hidden = !!needle && shown > 0 && !counts[index]; });
    const text = needle ? (shown ? shown + '종을 찾았습니다.' : '찾는 보스가 없습니다. 보스 이름이나 난이도를 짧게 입력해 보세요.') : '';
    if (status.textContent !== text) status.textContent = text;
  }

  // 찾는 동안 접힌 표로 가는 바로가기를 누르면 찾기를 지우고 그 표를 다시 폅니다.
  document.addEventListener('click', event => {
    const link = event.target.closest('.crystal-jump a[href^="#"]');
    const target = link && document.getElementById(link.getAttribute('href').slice(1));
    if (!target || !target.hidden) return;
    query.value = '';
    update();
  });
  controls.addEventListener('submit', event => event.preventDefault());
  controls.addEventListener('input', update);
  controls.addEventListener('change', update);
  controls.hidden = false;
  update();
})();
