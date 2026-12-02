// 한 번도 쓰지 않은 장부의 첫 화면 안내를 검사합니다. 가상 기록만 사용하며 외부 요청을 막습니다.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixtureDismissPatchNotes } = require('./helpers/patch-notes.cjs');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (name.endsWith('/')) name += 'index.html';
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, body) => error ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(body));
});

// 1. 홈의 계산 사례는 연결한 가이드에 있는 숫자만 씁니다.
const home = read('index.html');
const guide = home.match(/<section class="home-public-guides home-first-guide"[\s\S]*?<\/section>/)?.[0];
assert.ok(guide, '홈의 첫 화면 안내');
// 1-1. 결정석 발췌 표와 판매 계획 결과는 가격표와 같은 생성기에서 나옵니다. 숫자·확인일이 가격표와 같아야 합니다.
const prices = read('guide/crystal-prices/index.html');
const table = guide.match(/<table class="first-guide-crystals">[\s\S]*?<\/table>/)?.[0];
assert.ok(table, '결정석 가격 발췌 표');
const rows = Array.from(table.matchAll(/<tr><th scope="row">([^<]+) <span class="crystal-diff">([^<]+)<\/span><\/th><td>([^<]+)<\/td><td>([^<]+)<small>(\d)인<\/small><\/td><\/tr>/g));
assert.equal(rows.length, 8, '발췌 표 8줄');
for (const [, base, diff, price, , party] of rows) {
  const row = prices.match(new RegExp(`<tr data-boss="${base} ${diff}"[^>]*data-party-max="(\\d)"[^\\n]*`))?.[0];
  assert.ok(row && row.includes(`<small>${price}</small>`) && row.includes(`data-party-max="${party}"`), `가격표와 같은 값: ${base} ${diff}`);
  assert.doesNotMatch(row, /참고값/, '공식 공지로 확인한 가격만 발췌: ' + base);
}
// 줄은 공식 공지로 확인한 주간 결정석을 값이 높은 순서로 고른 8종이고, 1인 몫은 최대 인원으로 나눈 내림값입니다.
const vm = require('node:vm');
const sandbox = {};
vm.runInNewContext(read('assets/crystal-price-data.js'), sandbox);
const { korean, share } = require('./build-crystal-pages.cjs');
// 격리 실행한 자료는 다른 실행 영역의 배열이라 엄격 비교 전에 일반 객체로 옮깁니다.
const priceData = JSON.parse(JSON.stringify(sandbox.MapleCrystalPriceData));
const expected = priceData.bosses.filter(boss => boss.kind === 'w' && !boss.ref).sort((a, b) => b.price - a.price).slice(0, 8);
assert.deepEqual(rows.map(row => row[1] + ' ' + row[2]), expected.map(boss => boss.base + ' ' + boss.diff), '발췌 표는 공식 주간 결정석 가격 상위 8종');
rows.forEach((row, index) => {
  const boss = expected[index];
  assert.equal(row[3], korean(boss.price), '발췌 표 가격: ' + row[1]);
  assert.equal(row[4], korean(share(boss.price, boss.partyMax)), '발췌 표 1인 몫: ' + row[1]);
  assert.equal(Number(row[5]), boss.partyMax, '발췌 표 최대 인원: ' + row[1]);
});
const checkedOn = text => text.match(/<time datetime="(\d{4}-\d{2}-\d{2})" data-crystal-date>/)?.[1];
assert.equal(checkedOn(guide), checkedOn(prices), '발췌 표와 가격표의 확인일');
assert.match(guide, /<p class="first-guide-plan"><!-- gen:home-plan -->본캐 1·부캐 7 예시: <b>\d+\/\d+개 판매 · 주간 수입 [^<]+ 메소<\/b>/, '판매 계획 결과 한 줄');
assert.ok(read('guide/crystal-plan/index.html').includes(guide.match(/주간 수입 ([^<]+) 메소<\/b>/)[1] + ' 메소'), '판매 계획 페이지와 같은 주간 수입');
// 끝난 운영 공지(11월 19일 로그인 복구)는 홈에 두지 않습니다.
assert.doesNotMatch(home, /service-login-notice|넥슨 로그인 복구 안내/, '끝난 로그인 복구 공지');
const examples = Array.from(guide.matchAll(/<a href="([^"#]+)#[^"]*"><span>[^<]*<\/span><b>([^<]*)<\/b><small>[^<]*<\/small><\/a>/g));
assert.equal(examples.length, 3, '계산 예시 세 가지');
for (const [, href, answer] of examples) {
  const target = read(href + 'index.html').replace(/<[^>]+>/g, ' ');
  const amounts = answer.match(/\d[\d,]*\d만?/g) || [];
  assert.ok(amounts.length >= 1, href + ' 예시의 금액');
  for (const amount of amounts) assert.ok(target.includes(amount), `${href} 가이드에 없는 금액: ${amount}`);
}
// 설명 문단 없이 숫자(발췌 표·판매 계획 결과 한 줄)·예시·링크만 둡니다.
assert.deepEqual(guide.match(/<p\b[^>]*>/g) || [], ['<p class="first-guide-plan">'], '첫 화면 안내의 문단은 판매 계획 결과 한 줄뿐');
for (const href of ['guide/crystal-prices/', 'guide/crystal-plan/', 'guide/']) {
  assert.ok(guide.includes(`href="${href}"`), '첫 화면 안내의 링크: ' + href);
  assert.ok(fs.existsSync(path.join(root, href, 'index.html')), '링크 대상 문서: ' + href);
}
assert.doesNotMatch(read('assets/home-first-guide.js'), /localStorage|sessionStorage|setItem|fetch\(|save\(/, '표시 코드는 저장소와 장부를 쓰지 않음');
// 첫 그리기 전 확인(머리말의 정규식)은 계획 도구의 모든 구역과 강화 내역·자동 보관본을 함께 봅니다.
const headCheck = home.match(/try\{if\(\/(.+?)\/\.test\(localStorage\.getItem\('mapleTracker\.v2'\)/)?.[1];
assert.ok(headCheck, '머리말의 장부 확인');
const plannerSections = read('assets/planner-state.js').match(/const sections=Object\.freeze\(\[([^\]]+)\]\)/)[1].match(/[A-Za-z]+/g);
assert.ok(plannerSections.length >= 9, '계획 도구 구역 목록');
for (const key of ['chars', 'profits', 'expenses', 'events', 'backupSnapshots', ...plannerSections]) {
  assert.match(headCheck, new RegExp('[:|]' + key + '[|)]'), '첫 그리기 전 확인 대상: ' + key);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  try {
    // 0. 실제 첫 방문은 새 소식 배너가 함께 보입니다. 높이가 낮은 화면에서도 배너·빠른 기록·결정석 표의 첫 줄이 첫 화면 안에 있어야 합니다.
    for (const [width, height] of [[360, 640], [390, 844], [1366, 657], [1440, 900]]) {
      const firstVisit = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      await firstVisit.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      const fresh = await firstVisit.newPage();
      await fresh.goto(origin);
      await fresh.evaluate(() => document.fonts.ready);
      const box = await fresh.evaluate(() => {
        const nav = document.querySelector('.mobile-nav'), style = nav && getComputedStyle(nav);
        const visibleBottom = style && style.display !== 'none' && style.position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight;
        const bottom = selector => document.querySelector(selector)?.getBoundingClientRect().bottom ?? Infinity;
        return { visibleBottom, notice: bottom('#patch-notes-notice'), actions: bottom('.workspace-quick-actions'), crystal: bottom('.home-first-guide .first-guide-crystals tbody tr') };
      });
      assert.ok(box.notice <= box.visibleBottom, `${width}x${height} 첫 방문 배너가 첫 화면 안 (${Math.round(box.notice)} / ${Math.round(box.visibleBottom)})`);
      assert.ok(box.actions <= box.visibleBottom, `${width}x${height} 빠른 기록이 첫 화면 안 (${Math.round(box.actions)})`);
      assert.ok(box.crystal <= box.visibleBottom, `${width}x${height} 배너가 있어도 결정석 표 첫 줄이 첫 화면 안 (${Math.round(box.crystal)} / ${Math.round(box.visibleBottom)})`);
      await firstVisit.close();
    }

    // 0-1. 넓은 화면의 맨 위 메뉴는 화면을 처음 그린 뒤 스크립트가 넣습니다. 미리 잡아 둔 빈 띠가 메뉴와 높이가 같아야
    //      메뉴가 들어올 때 머리글과 본문이 밀리지 않습니다. 메뉴 스크립트를 막은 화면(들어오기 전)과 정상 화면을 비교합니다.
    for (const [width, height, dark] of [[901, 800, false], [1024, 768, false], [1366, 657, true], [1920, 1080, false]]) {
      const measure = async blockMenu => {
        const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
        await ctx.route('**/*', route => {
          const url = route.request().url();
          return !url.startsWith(origin) || (blockMenu && /\/assets\/maple-official-theme\.js/.test(url)) ? route.abort() : route.continue();
        });
        if (dark) await ctx.addInitScript(() => { try { localStorage.setItem('maple_ui_theme_v1', 'dark'); } catch {} });
        const p = await ctx.newPage();
        await p.goto(origin);
        await p.evaluate(() => document.fonts.ready);
        const result = await p.evaluate(() => {
          const top = selector => Math.round(document.querySelector(selector).getBoundingClientRect().top * 2) / 2;
          return { menu: !!document.querySelector('.maple-sitebar'), header: Math.round(document.querySelector('.workspace-header').getBoundingClientRect().height * 2) / 2, title: top('.workspace-heading'), actions: top('.workspace-header-actions'), main: top('#workspace-main') };
        });
        await ctx.close();
        return result;
      };
      const withMenu = await measure(false), beforeMenu = await measure(true);
      assert.ok(withMenu.menu && !beforeMenu.menu, `${width} 메뉴 유무 검증 조건`);
      assert.deepEqual({ ...beforeMenu, menu: true }, withMenu, `${width}${dark ? ' 어두운 테마' : ''} 맨 위 메뉴가 들어오기 전과 뒤의 머리글·본문 위치가 같음`);
    }

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    await fixtureDismissPatchNotes(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    const filled = () => page.evaluate(() => document.documentElement.classList.contains('ledger-has-records'));
    const section = page.locator('.home-first-guide');

    // 2. 빈 장부: 빠른 기록 아래, 수익 요약 위에 안내가 보입니다. 기존 요약과 기록 버튼은 그대로입니다.
    assert.equal(await filled(), false, '빈 장부');
    assert.equal(await page.title(), '나만의 메계부 | 메이플 재획·보스 수익 기록장');
    for (const [width, height] of [[320, 844], [360, 740], [390, 844], [412, 915], [600, 900], [768, 1000], [1024, 768], [1440, 1000], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => openPage('home'));
      assert.equal(await section.isVisible(), true, width + ' 첫 화면 안내 표시');
      // 계산 예시는 한 묶음만 두고, 처음 온 방문자가 화면을 내리지 않아도 결정석 표의 첫 줄을 볼 수 있어야 합니다.
      assert.equal(await page.locator('#page-home a[href="guide/hunt-income/#compare-hunts"]').count(), 1, width + ' 같은 링크를 한 번만 표시');
      const firstRow = await section.locator('.first-guide-crystals tbody tr').first().evaluate(node => node.getBoundingClientRect().bottom);
      // 아래쪽 고정 메뉴가 보이는 폭(900px 이하)에서는 그 메뉴에 가리지 않아야 합니다.
      const visibleBottom = await page.evaluate(() => { const nav = document.querySelector('.mobile-nav'), style = nav && getComputedStyle(nav); return style && style.display !== 'none' && style.position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight; });
      assert.ok(firstRow <= visibleBottom, `${width}x${height} 첫 화면 안의 결정석 표 (${Math.round(firstRow)} / ${Math.round(visibleBottom)})`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2), false, width + ' 가로 넘침');
      // 표는 칸 안에 들어가야 합니다(옆으로 밀리는 표는 휴대폰에서 1인 몫이 가려집니다).
      assert.equal(await section.locator('.first-guide-table').evaluate(node => node.scrollWidth <= node.clientWidth + 1), true, width + ' 결정석 표가 칸 안에 들어감');
      // index.html의 640px 이하 전역 표 규칙(display:block)에 끌려가지 않고, 줄이 칸 오른쪽 끝까지 닿아야 합니다.
      const tableBox = await section.locator('.first-guide-table').evaluate(node => ({ display: getComputedStyle(node.querySelector('table')).display, gap: Math.abs(node.querySelector('tbody tr').getBoundingClientRect().width - node.clientWidth) }));
      assert.equal(tableBox.display, 'table', width + ' 결정석 표의 표시 방식');
      assert.ok(tableBox.gap <= 1, `${width} 결정석 표 줄이 칸 폭을 채움 (차이 ${tableBox.gap})`);
      const order = await page.evaluate(() => {
        const top = selector => document.querySelector(selector).getBoundingClientRect().top;
        return { actions: top('.workspace-quick-actions'), guide: top('.home-first-guide'), note: top('.home-empty-note') };
      });
      assert.ok(order.actions < order.guide && order.guide < order.note, width + ' 빠른 기록 → 공개 숫자 → 한 줄 안내 순서');
      // 0 메소 합계·빈 캐릭터·기록 확인·보스 진행 카드는 빈 장부에서 숨기고 DOM은 그대로 둡니다.
      for (const selector of ['.home-overview', '.home-characters', '.home-launchpad>.desk-record-card', '.home-weekly-card']) {
        assert.equal(await page.locator('#page-home ' + selector).first().isVisible(), false, width + ' 빈 장부에서 숨김: ' + selector);
      }
      assert.equal(await page.locator('#home-summary .home-summary').count(), 4, width + ' 기존 수익 요약 유지');
      // 400px 미만 화면은 머리글 버튼 옆에 긴 제목이 들어가지 않으므로 처음 온 방문자도 '홈'입니다.
      assert.equal((await page.locator('#workspace-title').innerText()).trim(), width < 400 ? '홈' : '메이플 수익 기록장', width + ' 처음 온 방문자의 홈 제목');
      assert.equal(await page.locator('#workspace-title').evaluate(node => node.getBoundingClientRect().height < 40), true, width + ' 홈 제목 한 줄');
      const header = await page.evaluate(() => {
        const shown = [...document.querySelectorAll('#workspace-title>span')].find(node => node.getClientRects().length);
        const menu = document.querySelector('[data-menu-toggle]');
        return { title: shown.getBoundingClientRect().right, actions: document.querySelector('.workspace-header-actions').getBoundingClientRect().left, menu: menu.getClientRects().length ? menu.getBoundingClientRect().width : null };
      });
      assert.ok(header.title <= header.actions + 0.5, `${width} 홈 제목이 머리글 버튼에 가리지 않음 (${Math.round(header.title)} / ${Math.round(header.actions)})`);
      // 320px에서는 이번 변경 전에도 머리 글자('나만의 메계부') 때문에 메뉴 버튼이 39px였습니다. 그보다 더 줄지 않으면 됩니다.
      if (header.menu !== null) assert.ok(header.menu >= (width >= 340 ? 43.5 : 38.5), `${width} 메뉴 버튼이 줄어들지 않음 (${header.menu})`);
      for (const link of await section.locator('a').all()) {
        const box = await link.boundingBox();
        assert.ok(box && box.height >= 24 && box.width >= 44, width + ' 링크 크기');
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });

    // 3. 기록을 남기면 안내가 사라지고, 모두 지워도 자동 보관본이 남아 있으면 다시 보이지 않습니다. 표시 전환은 장부를 바꾸지 않습니다.
    await page.evaluate(() => {
      const date = todayStr();
      db.records = { [date]: { sessions: [{ id: 'first-guide-hunt', kind: 'hunt', runs: 1, meso: '100000000', erda: 0, erdaSettled: 0, erdaUnitPrice: '0', erdaFee: 3, charName: '', createdAt: Date.now(), updatedAt: Date.now() }] } };
      save(); renderAll();
    });
    const snapshot = () => page.evaluate(() => JSON.stringify({ records: db.records, chars: db.chars, profits: db.profits, expenses: db.expenses, planner: db.planner }));
    const baseline = await snapshot();
    assert.equal(await filled(), true, '기록이 생기면 장부 화면');
    assert.equal(await section.isVisible(), false, '기록이 있으면 안내 숨김');
    assert.equal(await page.locator('.home-overview').isVisible(), true);
    assert.equal(await page.locator('.home-empty-note').isVisible(), false, '기록이 있으면 한 줄 안내 숨김');
    assert.equal((await page.locator('#workspace-title').innerText()).trim(), '홈', '쓰던 장부의 홈 제목');
    // 안내를 숨긴 장부에서도 가격표와 판매 계획은 화면 맨 아래 링크로 열 수 있습니다(패치노트 안내와 같음).
    for (const href of ['guide/crystal-prices/', 'guide/crystal-plan/']) assert.equal(await page.locator(`footer.site-footer a[href="${href}"]`).count(), 1, '맨 아래 링크 ' + href);
    const storedBefore = await page.evaluate(() => localStorage.getItem('mapleTracker.v2'));
    await page.evaluate(() => openPage('daily'));
    assert.equal(await page.title(), '재획 기록 | 나만의 메계부');
    await page.evaluate(() => openPage('home'));
    assert.equal(await snapshot(), baseline, '화면 전환이 장부를 바꾸지 않음');
    assert.equal(await page.evaluate(() => localStorage.getItem('mapleTracker.v2')), storedBefore, '화면 전환이 저장된 장부를 바꾸지 않음');

    // 새로 열 때는 장부 스크립트를 기다리지 않고 처음부터 안내를 건너뜁니다.
    const second = await context.newPage();
    await second.route('**/assets/home-first-guide.js*', route => route.abort());
    await second.goto(origin);
    assert.equal(await second.evaluate(() => document.documentElement.classList.contains('ledger-has-records')), true, '첫 그리기 전에 기록 여부 확인');
    assert.equal(await second.locator('.home-first-guide').isVisible(), false);
    await second.close();

    // 캐릭터만 등록한 장부도 기록이 있는 장부로 봅니다.
    await page.evaluate(() => { db.records = {}; db.chars = [normalizeChar({ name: '안내 검증 캐릭터', server: 'main', worldName: '크로아' })]; save(); renderAll(); });
    assert.equal(await filled(), true, '캐릭터 등록 장부');
    // 모두 지워도 자동 보관본이 남은 장부는 쓰던 장부로 봅니다. 안내가 다시 끼어들어 화면을 밀지 않습니다.
    await page.evaluate(() => { db.chars = []; save(); renderAll(); });
    assert.equal(await page.evaluate(() => db.backupSnapshots.length > 0 && !hasTrackerDataForBackup(db)), true, '기록은 비었고 자동 보관본만 남음');
    assert.equal(await filled(), true, '기록을 모두 지운 장부');
    assert.equal(await section.isVisible(), false);
    // 보관본까지 없으면 한 번도 쓰지 않은 장부와 같습니다.
    await page.evaluate(() => { db.backupSnapshots = []; save(); renderAll(); });
    assert.equal(await filled(), false, '보관본도 없는 빈 장부');
    assert.equal(await section.isVisible(), true);

    // 강화 내역만 있는 장부도 쓰던 장부입니다. 확인한 강화 지출은 기록·손익 목록이 아니라 강화 내역에만 저장됩니다.
    await page.evaluate(() => {
      const raw = { id: 'first-guide-star', character_name: '안내 검증 캐릭터', target_item: '가상 장비', date_create: todayStr() + 'T12:00:00+09:00', before_starforce_count: 19, after_starforce_count: 20, starforce_event_list: [] };
      MapleEnhancementBridge.commit({ events: [MapleEnhancements.event('starforce', raw, 'first-guide-fixture')] });
    });
    assert.equal(await page.evaluate(() => db.enhancements.events.length === 1 && !db.chars.length && !db.profits.length && !db.expenses.length && !Object.keys(db.records).length), true, '강화 내역만 있는 장부');
    assert.equal(await filled(), true, '강화 내역만 있는 장부는 쓰던 장부');
    assert.equal(await section.isVisible(), false);
    // 저장하면서 생긴 자동 보관본을 빼고도, 강화 내역만으로 쓰던 장부로 판별합니다.
    await page.evaluate(() => { db.backupSnapshots = []; document.dispatchEvent(new CustomEvent('workspace:render')); });
    assert.equal(await page.evaluate(() => db.backupSnapshots.length), 0);
    assert.equal(await filled(), true, '보관본 없이 강화 내역만 있는 장부');
    await page.evaluate(() => { db.enhancements = MapleEnhancements.normalize(); db.backupSnapshots = []; save(); renderAll(); });
    assert.equal(await filled(), false);

    // 미정산함 같은 계획 자료만 있어도 장부 화면을 유지합니다.
    await page.evaluate(() => { db.planner = MaplePlannerState.normalize({ trades: [{ id: 'first-guide-trade', itemName: '가상 드랍', quantity: 1, acquiredDate: todayStr(), sales: [], updatedAt: Date.now() }] }); save(); renderAll(); });
    assert.equal(await filled(), true, '계획 자료가 있는 장부');
    assert.deepEqual(errors, []);

    // 3-1. 저장된 장부의 종류별로, 첫 그리기 전 확인과 장부를 읽은 뒤의 확인이 같아야 합니다.
    //      둘이 다르면 화면을 연 뒤에 안내가 끼어들거나 사라지면서 아래 내용이 밀립니다.
    const stored = await page.evaluate(() => {
      const day = todayStr(), now = Date.now();
      const base = () => ({ records: {}, chars: [], settings: {}, profits: [], expenses: [], backupSnapshots: [], huntTombstones: [] });
      const hunt = { [day]: { sessions: [{ id: 'first-guide-shape', kind: 'hunt', runs: 1, meso: '100000000', erda: 0, erdaSettled: 0, erdaUnitPrice: '0', erdaFee: 3, charName: '', createdAt: now, updatedAt: now }] } };
      const trade = { id: 'first-guide-shape-trade', itemName: '가상 드랍', quantity: 1, acquiredDate: day, sales: [], updatedAt: now };
      const star = MapleEnhancements.event('starforce', { id: 'first-guide-shape-star', character_name: '안내 검증 캐릭터', target_item: '가상 장비', date_create: day + 'T12:00:00+09:00', before_starforce_count: 19, after_starforce_count: 20, starforce_event_list: [] }, 'first-guide-fixture');
      const shapes = {
        '저장된 장부 없음': null,
        '설정만 있는 장부': { ...base(), settings: { theme: 'dark' } },
        '재획 기록': { ...base(), records: hunt },
        '캐릭터': { ...base(), chars: [normalizeChar({ name: '안내 검증 캐릭터', server: 'main', worldName: '크로아' })] },
        '손익 기록': { ...base(), profits: [normalizeProfitRecord({ id: 'first-guide-profit', date: day, type: 'potential', costs: [], outputs: [] })] },
        '지출 기록': { ...base(), expenses: [normalizeExpenseRecord({ id: 'first-guide-expense', date: day, amount: '1234', category: 'equipment' })] },
        '강화 내역': { ...base(), enhancements: MapleEnhancements.merge({ events: [star] }) },
        '계획 자료': { ...base(), planner: MaplePlannerState.normalize({ trades: [trade] }) },
        '삭제 표식만 남은 계획 자료': { ...base(), planner: MaplePlannerState.normalize({ trades: [{ ...trade, deletedAt: now }] }) },
        // 보관본 안에도 다른 확인 대상이 없도록 빈 장부를 담습니다. 보관본이 있다는 사실만으로 판별해야 합니다.
        '자동 보관본만 남은 장부': { ...base(), backupSnapshots: [{ id: 'auto_first_guide', month: day.slice(0, 7), createdAt: new Date(now).toISOString(), data: base() }] }
      };
      return Object.entries(shapes).map(([name, value]) => [name, value && JSON.stringify(value)]);
    });
    await context.close();
    assert.match(stored.find(([name]) => name === '삭제 표식만 남은 계획 자료')[1], /"deletedAt":\d/, '삭제 표식 보존');
    for (const [name, value] of stored) {
      const used = !['저장된 장부 없음', '설정만 있는 장부'].includes(name);
      const shaped = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      await shaped.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      await fixtureDismissPatchNotes(shaped);
      await shaped.addInitScript(text => { try { if (text === null) localStorage.removeItem('mapleTracker.v2'); else localStorage.setItem('mapleTracker.v2', text); } catch {} }, value);
      // 장부 스크립트의 최종 판단을 막고 머리말의 확인만 봅니다.
      const early = await shaped.newPage();
      await early.route('**/assets/home-first-guide.js*', route => route.abort());
      await early.goto(origin);
      assert.equal(await early.evaluate(() => document.documentElement.classList.contains('ledger-has-records')), used, name + ': 첫 그리기 전 확인');
      await early.close();
      const full = await shaped.newPage();
      const shapedErrors = [];
      full.on('pageerror', error => shapedErrors.push(error.message));
      await full.goto(origin);
      assert.equal(await full.evaluate(() => document.documentElement.classList.contains('ledger-has-records')), used, name + ': 장부를 읽은 뒤의 확인');
      assert.equal(await full.locator('.home-first-guide').isVisible(), !used, name + ': 첫 화면 안내');
      assert.deepEqual(shapedErrors, [], name);
      if (name === '강화 내역') {
        // 홈을 거치지 않고 열면 자동 보관본이 아직 없습니다. 강화 내역만으로 쓰던 장부로 판별되는지 봅니다.
        const direct = await shaped.newPage();
        await direct.goto(origin + '/?page=expense');
        assert.deepEqual(await direct.evaluate(() => [db.backupSnapshots.length, db.enhancements.events.length, document.documentElement.classList.contains('ledger-has-records')]), [0, 1, true], '보관본 없이 강화 내역만으로 판별');
        await direct.close();
      }
      await shaped.close();
    }

    // 4. 어두운 화면에서도 본문과 배경이 구분됩니다.
    const dark = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await dark.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    await fixtureDismissPatchNotes(dark);
    await dark.addInitScript(() => { try { localStorage.setItem('maple_ui_theme_v1', 'dark'); } catch {} });
    const darkPage = await dark.newPage();
    await darkPage.goto(origin);
    const contrast = await darkPage.evaluate(() => {
      const parse = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
      const luminance = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
      const card = document.querySelector('.first-guide-examples a');
      const background = parse(getComputedStyle(card).backgroundColor);
      return ['span', 'b', 'small'].map(tag => ratio(parse(getComputedStyle(card.querySelector(tag)).color), background));
    });
    for (const value of contrast) assert.ok(value >= 4.5, '어두운 화면 글자 대비 ' + value.toFixed(2));
    await dark.close();

    // 5. JavaScript가 꺼져 있어도 안내와 계산 사례는 읽을 수 있습니다.
    const plain = await browser.newContext({ javaScriptEnabled: false });
    await plain.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const plainPage = await plain.newPage();
    await plainPage.goto(origin);
    assert.equal(await plainPage.locator('.home-first-guide').isVisible(), true);
    assert.match(await plainPage.locator('.home-first-guide').innerText(), /497,435,800 메소/);
    await plain.close();
    console.log('홈 첫 화면 안내: 6개 화면 크기·빈 장부 표시와 배치·기록/캐릭터/강화 내역/계획 자료/자동 보관본에 따른 전환·장부 10종의 첫 그리기 전 판별 일치·장부 불변·어두운 화면 대비·정적 본문 통과.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
