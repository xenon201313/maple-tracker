// 결정석 가격표와 주간 판매 계획 페이지를 검사합니다. 가상 입력만 사용하며 외부 요청과 저장소 접근을 막습니다.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { build, share, korean, examplePlan, upcomingNotice } = require('./build-crystal-pages.cjs');
const { initializePublicDemoAudit } = require('./helpers/public-demo-audit.cjs');

const root = path.resolve(__dirname, '..');
const origin = 'https://public-guide.test';
const number = value => Number(value).toLocaleString('ko-KR');

async function useLocalFiles(context) {
  await context.route('**/*', async route => {
    const request = new URL(route.request().url());
    assert.equal(request.origin, origin, '외부 요청');
    const file = path.resolve(root, '.' + request.pathname, request.pathname.endsWith('/') ? 'index.html' : '');
    assert.ok(file.startsWith(root + path.sep));
    await route.fulfill({ path: file });
  });
}

async function run() {
  // 1. 표와 계산 자료가 장부 가격·공식 검증 자료와 같은지 확인합니다.
  const { stale, view } = await build({ check: true });
  assert.deepEqual(stale, [], '가격 원본과 다른 생성 파일. node scripts/build-crystal-pages.cjs 로 다시 만드세요.');
  const bosses = new Map(view.bosses.map(boss => [boss.id, boss]));
  const limit = view.raw.limits.weeklySales;
  assert.ok(view.weekly.length >= 50 && view.daily.length >= 20 && view.monthly.length >= 1, '가격표 행 수');
  // 종료된 보스는 장부 원자료에는 남아 있어도 가격표와 계산 자료에는 넣지 않습니다.
  const locked = view.raw.weekly.concat(view.raw.monthly).filter(boss => boss.lock);
  for (const boss of locked) assert.ok(!bosses.has(boss.id), boss.name + ' 종료된 보스 제외');
  assert.equal(view.weekly.length, view.raw.weekly.length - view.raw.weekly.filter(boss => boss.lock).length, '주간 가격표 행 수');
  // 공식 표에서 확인하지 못한 가격입니다. 공식 가격이 확인되면 검증 자료와 함께 이 목록을 고칩니다.
  assert.deepEqual([...view.referenceOnly].sort(), ['xbal', 'xlimbo'], '참고값으로 표시하는 결정석');
  assert.deepEqual(view.bosses.filter(boss => boss.ref).map(boss => boss.id).sort(), ['xbal', 'xlimbo'], '계산 자료의 참고값 표시');
  // 시행일이 정해진 규칙이 있으면 다시 만들 날짜를 알립니다. 장부의 시각을 과거로 고정해, 실제 있었던 변경일을 하루 단위로 짚는지 확인합니다.
  const notice = upcomingNotice(view.raw.upcoming);
  if (notice) console.warn(notice);
  for (const [now, expected] of [['2026-09-30T12:00:00+09:00', '2026-10-01'], ['2026-10-20T12:00:00+09:00', '2026-10-22'], ['2026-10-22T12:00:00+09:00', '2026-10-23']]) {
    const past = await build({ dump: true, now });
    assert.equal(past.today, now.slice(0, 10), '고정한 장부 날짜');
    assert.equal(past.upcoming[0]?.date, expected, now.slice(0, 10) + ' 기준 다음 변경일');
    assert.match(upcomingNotice(past.upcoming), new RegExp('^알림: ' + expected + '부터'));
  }
  assert.equal(view.example.sold, limit, '예시 조합은 한도를 채움');
  assert.ok(view.example.lostCount > 0 && view.example.items.at(-1).kind === 'd', '예시에서 값이 가장 낮은 일간 결정석이 한도 밖');
  assert.equal(view.example.sold + view.example.lostCount, examplePlan.reduce((sum, row) => sum + row[2], 0));

  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  try {
    // JavaScript가 꺼져 있어도 표와 예시 결과를 읽을 수 있습니다. 켠 화면과 비교할 기준으로도 씁니다.
    const plain = await browser.newContext({ javaScriptEnabled: false });
    await useLocalFiles(plain);
    const plainPage = await plain.newPage();
    await plainPage.goto(origin + '/guide/crystal-prices/');
    assert.equal(await plainPage.locator('#crystal-controls').isVisible(), false);
    assert.equal(await plainPage.locator('#weekly-crystal-table tbody tr').count(), view.weekly.length);
    assert.equal(await plainPage.locator('#monthly table tbody tr').count(), view.monthly.length);
    assert.equal(await plainPage.locator('#daily table tbody tr').count(), view.daily.length);
    for (const boss of locked) assert.equal(await plainPage.locator(`tr[data-boss="${boss.base} ${boss.diff}"]`).count(), 0, boss.name + ' 표에서 제외');
    assert.equal(await plainPage.locator('#weekly-crystal-table thead th').count(), 3, '가격표는 현재 가격과 1인 몫만 표시');
    assert.equal(await plainPage.locator('#history li').count(), 4);
    await plainPage.goto(origin + '/guide/crystal-plan/');
    assert.equal(await plainPage.locator('[data-plan-actions]').isVisible(), false);
    const staticStats = await plainPage.locator('[data-plan-stats] dd').allInnerTexts();
    const staticRows = await plainPage.locator('.plan-row').evaluateAll(rows => rows.map(row => [...row.children].map(cell => cell.textContent.replace(/\s+/g, ' ').trim())));
    assert.equal(staticRows.length, examplePlan.length);
    assert.deepEqual(staticStats, [`${limit} / ${limit}개`, `${korean(view.example.income)} 메소`, `${view.example.lostCount}개 · ${korean(view.example.lostValue)} 메소`, `${korean(view.example.floor)} 메소`]);
    assert.match(await plainPage.locator('#rules').innerText(), /참고값 발드릭스 \(익스트림\), 림보 \(익스트림\)/, '판매 계획의 참고값 안내');
    await plain.close();

    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    await useLocalFiles(context);
    await initializePublicDemoAudit(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
    // 각 페이지를 떠나기 전에 그 페이지의 저장소·네트워크 접근 기록을 확인합니다.
    const assertNoAccess = async name => {
      const audit = await page.evaluate(() => window.__publicDemoAudit());
      assert.deepEqual(audit.calls, [], name + ' 저장소·네트워크 접근 금지');
      assert.deepEqual(audit.before, audit.after, name + ' 저장소 불변');
    };

    // 2. 가격표: 파티 인원 보기와 보스 찾기
    await page.goto(origin + '/guide/crystal-prices/');
    const table = page.locator('#weekly-crystal-table');
    const kaling = bosses.get('ekali');
    const row = table.locator('tbody tr[data-boss="카링 이지"]');
    assert.equal(await row.locator('td').nth(0).evaluate(cell => cell.firstChild.textContent), number(kaling.price), '표의 현재 가격');
    assert.equal(await row.locator('[data-share]').evaluate(cell => cell.firstChild.textContent), number(share(kaling.price, kaling.partyMax)), '최대 인원 1인 몫');
    // 좁은 화면에서도 주간 표가 스크롤 영역 안에 들어와 금액 끝자리가 잘리지 않습니다.
    assert.equal(await table.evaluate(node => node.scrollWidth <= node.parentElement.clientWidth + 1), true, '360px에서 주간 표 너비');
    const controls = page.locator('#crystal-controls');
    assert.equal(await controls.isVisible(), true, '가격표 보기 설정');
    await controls.locator('[name="party"]').selectOption('2');
    assert.equal(await row.locator('[data-share]').evaluate(cell => cell.firstChild.textContent), number(share(kaling.price, 2)), '2인 파티 1인 몫');
    assert.match(await table.locator('[data-share-head]').innerText(), /2인 파티/);
    // 월간 표도 같은 파티 인원을 따릅니다.
    const monthlyBoss = view.monthly[0];
    const monthlyRow = page.locator(`#monthly tbody tr[data-boss="${monthlyBoss.base} ${monthlyBoss.diff}"]`);
    assert.equal(await monthlyRow.locator('[data-share]').evaluate(cell => cell.firstChild.textContent), number(share(monthlyBoss.current, 2)), '월간 2인 파티 1인 몫');
    assert.match(await page.locator('#monthly [data-share-head]').innerText(), /2인 파티/);
    // 최대 인원보다 큰 값을 고르면 그 보스의 최대 인원으로 계산합니다.
    const suu = bosses.get('xsu');
    await controls.locator('[name="party"]').selectOption('6');
    const suuCell = table.locator('tbody tr[data-boss="스우 익스트림"] [data-share]');
    assert.equal(await suuCell.evaluate(cell => cell.firstChild.textContent), number(share(suu.price, suu.partyMax)));
    assert.match(await suuCell.innerText(), new RegExp('최대 ' + suu.partyMax + '인'));

    // 보스 찾기는 주간·월간·일간 표를 함께 찾고, 맞는 줄이 없는 표는 접습니다.
    const query = controls.locator('[name="query"]');
    const status = controls.locator('[data-crystal-status]');
    const visibleRows = () => page.locator('table.crystal-table tbody tr:visible').count();
    const total = view.weekly.length + view.monthly.length + view.daily.length;
    const named = (list, text) => list.filter(boss => boss.base.includes(text)).length;
    await query.fill('세 렌');
    assert.equal(await table.locator('tbody tr:visible').count(), named(view.weekly, '세렌'), '보스 찾기 결과');
    // 이 페이지와 장부가 쓰는 표기(괄호)로 찾아도 같은 줄이 나옵니다.
    for (const text of ['카링 (하드)', '카링(하드)', '카링 하드', '카링·하드', '카링（하드）']) {
      await query.fill(text);
      assert.equal(await visibleRows(), 1, text + ' 찾기');
      assert.equal(await table.locator('tbody tr[data-boss="카링 하드"]').isVisible(), true, text);
      assert.match(await status.innerText(), /1종을 찾았습니다/);
    }
    assert.equal(await page.locator('#monthly').isVisible(), false, '맞는 줄이 없는 월간 표 접기');
    assert.equal(await page.locator('#daily').isVisible(), false, '맞는 줄이 없는 일간 표 접기');
    // 월간·일간 보스도 찾습니다.
    await query.fill(monthlyBoss.base);
    assert.equal(await page.locator('#monthly tbody tr:visible').count(), named(view.monthly, monthlyBoss.base), '월간 보스 찾기');
    assert.equal(await visibleRows(), named(view.weekly, monthlyBoss.base) + named(view.monthly, monthlyBoss.base) + named(view.daily, monthlyBoss.base));
    assert.equal(await page.locator('#weekly').isVisible(), named(view.weekly, monthlyBoss.base) > 0);
    const dailyBoss = view.daily.find(boss => !named(view.weekly, boss.base) && !named(view.monthly, boss.base));
    assert.ok(dailyBoss, '일간에만 있는 보스');
    await query.fill(dailyBoss.base);
    assert.equal(await page.locator('#daily tbody tr:visible').count(), named(view.daily, dailyBoss.base), '일간 보스 찾기');
    assert.equal(await page.locator('#weekly').isVisible(), false);
    assert.equal(await controls.isVisible(), true, '찾는 동안에도 보기 설정은 남음');
    await query.fill('<img src=x onerror=alert(1)>');
    assert.equal(await visibleRows(), 0);
    assert.match(await status.innerText(), /찾는 보스가 없습니다/);
    // 어느 표에도 없으면 구역은 접지 않습니다. 글자를 치는 도중에 화면 높이가 출렁이지 않습니다.
    for (const id of ['weekly', 'monthly', 'daily']) assert.equal(await page.locator('#' + id).isVisible(), true, id + ' 구역 유지');
    await query.fill('');
    assert.equal(await visibleRows(), total);
    for (const id of ['weekly', 'monthly', 'daily', 'history']) assert.equal(await page.locator('#' + id).isVisible(), true, id + ' 다시 표시');
    assert.equal(await status.innerText(), '');
    // 한글을 입력하는 도중의 낱자만으로는 찾지 않습니다.
    await query.fill('ㅋ');
    assert.equal(await visibleRows(), total, '낱자만 입력한 상태');
    assert.equal(await status.innerText(), '');
    // 찾기 결과 문구는 비어 있어도 그려 두고, 결과가 같으면 다시 쓰지 않습니다.
    await query.fill('카링');
    assert.equal(await status.evaluate(node => getComputedStyle(node).display !== 'none'), true);
    const statusRewrites = await page.evaluate(() => new Promise(resolve => {
      let count = 0;
      const observer = new MutationObserver(list => { count += list.length; });
      observer.observe(document.querySelector('[data-crystal-status]'), { childList: true, characterData: true, subtree: true });
      const party = document.querySelector('#crystal-controls [name=party]');
      party.value = '3';
      party.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(() => { observer.disconnect(); resolve(count); }, 50);
    }));
    assert.equal(statusRewrites, 0, '같은 찾기 결과를 다시 쓰지 않음');
    // 찾는 동안 접힌 표로 가는 바로가기를 누르면 찾기를 지우고 그 표를 엽니다.
    assert.equal(await page.locator('#daily').isVisible(), false);
    await page.locator('.crystal-jump a[href="#daily"]').click();
    assert.equal(await query.inputValue(), '', '바로가기가 찾기를 지움');
    assert.equal(await page.locator('#daily').isVisible(), true);
    assert.equal(await visibleRows(), total);
    await query.fill('');
    await controls.locator('[name="party"]').selectOption('max');
    assert.equal(await status.evaluate(node => node.textContent === '' && getComputedStyle(node).display !== 'none'), true, '빈 결과 문구도 그려 둠');
    // 가장 좁은 화면에서도 세 표가 스크롤 영역 안에 들어옵니다. 파티 인원을 바꿔도 같습니다.
    for (const width of [320, 344, 360]) {
      await page.setViewportSize({ width, height: 800 });
      for (const size of ['max', '2']) {
        await controls.locator('[name="party"]').selectOption(size);
        const wide = await page.evaluate(() => [...document.querySelectorAll('table.crystal-table')].filter(node => node.scrollWidth > node.parentElement.clientWidth + 1).map(node => node.caption.textContent));
        assert.deepEqual(wide, [], `${width}px 파티 ${size} 표 너비`);
      }
      assert.equal(await overflow(), false, width + 'px 가격표 가로 넘침');
    }
    await controls.locator('[name="party"]').selectOption('max');
    await page.setViewportSize({ width: 360, height: 800 });
    assert.equal(await overflow(), false, '가격표 모바일 가로 넘침');
    for (const boss of view.weekly.filter(item => view.referenceOnly.has(item.id))) {
      assert.match(await table.locator(`tbody tr[data-boss="${boss.base} ${boss.diff}"] th`).innerText(), /참고값/, boss.name + ' 참고값 표시');
    }
    await assertNoAccess('가격표');

    // 3. 판매 계획: 처음 화면은 정적 예시와 같은 순서·결과입니다.
    await page.goto(origin + '/guide/crystal-plan/');
    const form = page.locator('#crystal-plan-form');
    const stats = () => page.locator('[data-plan-stats] dd').allInnerTexts();
    const rows = form.locator('.plan-row');
    await form.locator('[data-plan-actions]').waitFor({ state: 'visible' });
    assert.deepEqual(await stats(), staticStats, '계산기의 첫 결과와 정적 예시');
    const liveRows = await rows.evaluateAll(list => list.map(item => {
      const pick = item.querySelector('[data-role=boss]'), party = item.querySelector('[data-role=party]');
      return [pick.selectedOptions[0].textContent.split(' · ')[0], party.selectedOptions[0].textContent, item.querySelector('[data-role=count]').value + '개', item.querySelector('.plan-value').textContent, item.querySelector('.plan-state').textContent];
    }));
    assert.deepEqual(liveRows, staticRows.map(cells => [cells[0].replace(/ (일간|월간)$/, ''), ...cells.slice(1)]), '계산기의 줄과 정적 예시');
    assert.ok(await form.locator('.plan-row[data-state="none"]').count() > 0, '예시에는 한도 밖 줄이 있음');
    assert.equal(await overflow(), false, '판매 계획 모바일 가로 넘침');

    // 값과 판매 상태의 글자가 삭제 버튼 밑으로 들어가거나 줄 밖으로 나가지 않습니다.
    const hiddenText = () => page.evaluate(() => [...document.querySelectorAll('#crystal-plan-form .plan-row')].flatMap(item => {
      const box = item.getBoundingClientRect(), button = item.querySelector('[data-role=remove]').getBoundingClientRect();
      return [...item.querySelectorAll('.plan-value,.plan-state')].filter(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const covered = [...range.getClientRects()].some(rect => rect.right > box.right + 0.5 || rect.left < box.left - 0.5
          || (rect.right > button.left + 0.5 && rect.left < button.right - 0.5 && rect.bottom > button.top + 0.5 && rect.top < button.bottom - 0.5));
        return covered || node.scrollWidth > node.clientWidth + 1;
      }).map(node => item.querySelector('[data-role=boss]').value + ' ' + node.textContent);
    }));
    // 가장 긴 값(3인 분배로 끝자리까지 남는 금액)과 참고값 표시가 붙는 줄도 함께 봅니다.
    const longest = async () => {
      await form.locator('[data-plan-example]').click();
      await rows.nth(0).locator('[data-role=boss]').selectOption('hjup');
      await rows.nth(0).locator('[data-role=party]').selectOption('3');
      await rows.nth(0).locator('[data-role=count]').fill(String(limit - 1));
      await rows.nth(1).locator('[data-role=boss]').selectOption('xbal');
      await rows.nth(1).locator('[data-role=party]').selectOption('2');
    };
    for (const [width, height] of [[360, 800], [320, 800], [390, 844], [768, 1000], [1280, 900]]) {
      await page.setViewportSize({ width, height });
      await form.locator('[data-plan-example]').click();
      assert.deepEqual(await hiddenText(), [], width + 'px 예시의 값·판매 상태가 가려지지 않음');
      await longest();
      assert.equal(await rows.nth(0).locator('.plan-value').innerText(), korean(share(bosses.get('hjup').price, 3)));
      assert.deepEqual(await hiddenText(), [], width + 'px 가장 긴 값이 가려지지 않음');
      assert.equal(await overflow(), false, width + 'px 판매 계획 가로 넘침');
      // 결정석 이름을 고르는 칸이 난이도를 구분할 수 있는 너비를 유지합니다.
      const pickWidth = await rows.nth(0).locator('[data-role=boss]').evaluate(node => node.getBoundingClientRect().width);
      assert.ok(pickWidth >= (width <= 320 ? 180 : 200), `${width}px 결정석 선택 칸 너비 ${Math.round(pickWidth)}`);
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await form.locator('[data-plan-example]').click();
    assert.deepEqual(await stats(), staticStats, '예시로 되돌리기');

    // 결과가 바뀌지 않으면 요약과 알림 글자를 다시 쓰지 않습니다. 화면 낭독기가 같은 내용을 되풀이해 읽지 않습니다.
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-plan-message]')).display !== 'none'), true, '알림 영역은 비어 있어도 그려 둠');
    const rewrites = await page.evaluate(() => new Promise(resolve => {
      let count = 0;
      const observer = new MutationObserver(list => { count += list.length; });
      observer.observe(document.querySelector('[data-plan-stats]'), { childList: true, characterData: true, subtree: true });
      observer.observe(document.querySelector('[data-plan-message]'), { childList: true, characterData: true, subtree: true });
      const input = document.querySelector('#crystal-plan-form [data-role=count]');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(() => { observer.disconnect(); resolve(count); }, 50);
    }));
    assert.equal(rewrites, 0, '바뀌지 않은 결과를 다시 쓰지 않음');

    // 모두 지우고 한 줄씩 넣어 계산을 확인합니다.
    await form.locator('[data-plan-clear]').click();
    assert.deepEqual(await stats(), [`0 / ${limit}개`, '0 메소', '없음', `여유 ${limit}개`]);
    await form.locator('[data-plan-add]').click();
    const first = rows.nth(0), top = view.bosses.find(boss => !boss.ref);
    assert.equal(await first.locator('[data-role=boss]').inputValue(), top.id, '새 줄은 가격이 확정된 첫 결정석');
    assert.equal(await first.locator('[data-role=party] option').count(), top.partyMax, '파티 선택지는 그 보스의 최대 인원까지');
    // 참고값인 결정석은 고르는 목록과 줄에 표시합니다.
    assert.match(await first.locator('[data-role=boss] option[value="xbal"]').textContent(), /\(참고값\)$/);
    assert.doesNotMatch(await first.locator(`[data-role=boss] option[value="${top.id}"]`).textContent(), /참고값/);
    await first.locator('[data-role=boss]').selectOption('xbal');
    assert.equal(await first.locator('.plan-value').evaluate(node => node.hasAttribute('data-ref') && getComputedStyle(node, '::after').content), '"참고값"', '줄의 참고값 표시');
    await first.locator('[data-role=boss]').selectOption('nser');
    assert.equal(await first.locator('.plan-value').evaluate(node => node.hasAttribute('data-ref')), false);
    await first.locator('[data-role=party]').selectOption('3');
    const seren = bosses.get('nser');
    assert.equal(await first.locator('.plan-value').innerText(), korean(share(seren.price, 3)));
    assert.deepEqual(await stats(), [`1 / ${limit}개`, `${korean(share(seren.price, 3))} 메소`, '없음', `여유 ${limit - 1}개`]);

    // 결정석을 바꾸면 파티 선택지도 그 보스의 최대 인원에 맞춰 다시 채우고, 1개 값도 그 인원으로 계산합니다.
    await form.locator('[data-plan-add]').click();
    const swap = rows.nth(1), roomy = view.bosses.find(boss => boss.kind === 'w' && boss.partyMax === 6), narrow = bosses.get('hsu');
    await swap.locator('[data-role=boss]').selectOption(roomy.id);
    await swap.locator('[data-role=party]').selectOption('6');
    assert.equal(await swap.locator('.plan-value').innerText(), korean(share(roomy.price, 6)));
    await swap.locator('[data-role=boss]').selectOption(narrow.id);
    assert.ok(narrow.partyMax < 6, '최대 인원이 더 적은 보스');
    assert.equal(await swap.locator('[data-role=party] option').count(), narrow.partyMax, '보스를 바꾸면 파티 선택지 갱신');
    assert.equal(await swap.locator('[data-role=party]').inputValue(), String(narrow.partyMax));
    assert.equal(await swap.locator('.plan-value').innerText(), korean(share(narrow.price, narrow.partyMax)));
    await swap.locator('[data-role=remove]').click();
    assert.equal(await rows.count(), 1);

    // 한도를 넘는 개수는 한도까지만 팔고 나머지를 한도 밖으로 셉니다.
    await first.locator('[data-role=count]').fill(String(limit + 5));
    assert.equal(await first.locator('.plan-state').innerText(), `${limit}개만 판매`);
    assert.deepEqual(await stats(), [`${limit} / ${limit}개`, `${korean(share(seren.price, 3) * limit)} 메소`, `5개 · ${korean(share(seren.price, 3) * 5)} 메소`, `${korean(share(seren.price, 3))} 메소`]);

    // 값이 더 높은 결정석을 추가하면 그쪽부터 팔고, 낮은 쪽이 밀려납니다.
    await form.locator('[data-plan-add]').click();
    const second = rows.nth(1);
    await second.locator('[data-role=boss]').selectOption('hjup');
    await second.locator('[data-role=count]').fill('2');
    assert.equal(await second.locator('.plan-state').innerText(), '전부 판매');
    assert.equal(await first.locator('.plan-state').innerText(), `${limit - 2}개만 판매`);
    await form.locator('[data-plan-sort]').click();
    assert.equal(await rows.nth(0).locator('[data-role=boss]').inputValue(), 'hjup', '값 순서로 정렬');

    // 같은 결정석을 두 줄에 적으면 위 줄부터 판매로 채웁니다.
    await form.locator('[data-plan-clear]').click();
    for (const count of ['60', '50']) {
      await form.locator('[data-plan-add]').click();
      const added = rows.last();
      await added.locator('[data-role=boss]').selectOption('czak');
      await added.locator('[data-role=count]').fill(count);
    }
    assert.equal(await rows.nth(0).locator('.plan-state').innerText(), '전부 판매');
    assert.equal(await rows.nth(1).locator('.plan-state').innerText(), `${limit - 60}개만 판매`);

    // 잘못된 개수는 계산에서 빼고 알려 줍니다.
    const badCount = rows.nth(1).locator('[data-role=count]');
    const message = form.locator('[data-plan-message]');
    for (const bad of ['1.5', '-1', '1000']) {
      await badCount.fill(bad);
      assert.equal(await badCount.getAttribute('aria-invalid'), 'true', bad);
      assert.match(await message.innerText(), /0부터 999까지의 정수/);
      assert.equal((await stats())[0], `60 / ${limit}개`, bad + ' 줄 제외');
    }
    // 숫자로 읽을 수 없는 글자는 빈칸으로 넘기지 않고 잘못된 입력으로 알립니다.
    await badCount.fill('');
    assert.equal(await badCount.getAttribute('aria-invalid'), 'false', '빈칸은 0개');
    assert.equal(await message.innerText(), '');
    await badCount.focus();
    await page.keyboard.type('12-');
    assert.equal(await badCount.evaluate(input => input.validity.badInput), true, '브라우저가 읽지 못한 입력');
    assert.equal(await badCount.getAttribute('aria-invalid'), 'true', '12-');
    assert.match(await message.innerText(), /0부터 999까지의 정수/);
    assert.equal((await stats())[0], `60 / ${limit}개`, '읽지 못한 입력 줄 제외');
    // 잘못된 줄이 남아 있는 동안 다른 줄을 고쳐도 같은 알림을 다시 쓰지 않습니다.
    const messageRewrites = await page.evaluate(() => new Promise(resolve => {
      let count = 0;
      const observer = new MutationObserver(list => { count += list.length; });
      observer.observe(document.querySelector('[data-plan-message]'), { childList: true, characterData: true, subtree: true });
      const input = document.querySelector('#crystal-plan-form .plan-row [data-role=count]');
      input.value = '59';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.value = '60';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(() => { observer.disconnect(); resolve(count); }, 50);
    }));
    assert.equal(messageRewrites, 0, '같은 알림을 다시 쓰지 않음');
    assert.match(await message.innerText(), /0부터 999까지의 정수/);
    assert.equal((await stats())[0], `60 / ${limit}개`);
    await rows.nth(1).locator('[data-role=remove]').click();
    assert.equal(await rows.count(), 1);
    assert.equal(await message.innerText(), '');
    // 줄은 40개까지만 추가합니다.
    for (let index = await rows.count(); index < 40; index++) await form.locator('[data-plan-add]').click();
    assert.equal(await rows.count(), 40);
    assert.equal(await form.locator('[data-plan-add]').isDisabled(), true, '40줄에서 추가 버튼 비활성');
    await form.locator('[data-plan-example]').click();
    assert.deepEqual(await stats(), staticStats, '예시로 되돌리기');
    assert.equal(await overflow(), false);

    await assertNoAccess('판매 계획');
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
  }

  // 4. 새 화면 코드가 저장소·통신·HTML 삽입을 쓰지 않는지 원본으로 확인합니다.
  for (const file of ['assets/public-crystal-table.js', 'assets/public-crystal-plan.js', 'assets/crystal-plan-core.js', 'assets/crystal-price-data.js']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotMatch(source, /localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/, file + ' 저장소·통신·HTML 삽입 금지');
  }
  console.log(`결정석 페이지: 주간 ${view.weekly.length}종·월간 ${view.monthly.length}종·일간 ${view.daily.length}종 원본 일치, 가격표 인원 보기(주간·월간)·세 표 함께 찾기, 판매 계획 계산·한도 초과·중복 줄·입력 오류·정렬·참고값 표시, 5개 화면 폭에서 값 가림 없음, 정적 예시, 저장소 미접근 통과.`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
