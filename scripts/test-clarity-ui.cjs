// 새 브라우저와 합성 장부로만 접근성·탐색·보존을 확인합니다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const { fixtureDismissPatchNotes } = require('./helpers/patch-notes.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.tools', 'clarity-20261105');
fs.mkdirSync(output, { recursive: true });
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.ttf':'font/ttf', '.woff2':'font/woff2', '.json':'application/json' };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (name.endsWith('/')) name += 'index.html';
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type':types[path.extname(file)] || 'application/octet-stream' }).end(data));
});
async function settle(page) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(50); }
async function noOverflow(page, label) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const controls = [...document.querySelectorAll('.page.active button,.page.active input,.page.active select,.page.active textarea,.workspace-header button')];
    return { width, scroll:document.documentElement.scrollWidth, outside:controls.filter(el => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.left < -2 || r.right > width + 2);
    }).slice(0, 6).map(el => el.id || el.className) };
  });
  assert(result.scroll <= result.width + 2, label + ': document overflow ' + JSON.stringify(result));
  assert.deepEqual(result.outside, [], label + ': clipped controls');
}
const snapshot = page => page.evaluate(() => {
  // 조회 화면의 빈 주차·월 버킷 준비는 수익 기록을 바꾸지 않습니다. 실제 항목과 별도 설정은 모두 비교합니다.
  const chars = db.chars.map(character => Object.fromEntries(Object.entries(character).map(([key, value]) => [key,
    /(Days|Weeks|Months)$/.test(key) && value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter(([, bucket]) => !(bucket && typeof bucket === 'object' && !Array.isArray(bucket) && !Object.keys(bucket).length)))
      : value
  ])));
  return JSON.stringify({ records:db.records, chars, expenses:db.expenses, profits:db.profits, planner:db.planner });
});
const sections = ['monthly', 'forecast', 'prices', 'records', 'backup', 'tools', 'guides'];

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless:true });
  try {
    const context = await browser.newContext({ viewport:{ width:1440, height:1000 }, reducedMotion:'reduce' });
    await fixtureDismissPatchNotes(context);
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin); await settle(page);
    for (const section of sections) {
      const disclosure = page.locator('details[data-clarity-section="' + section + '"]');
      assert.equal(await disclosure.count(), 1, section + ' has one native disclosure');
      assert.equal(await disclosure.evaluate(el => el.open), false, section + ' starts collapsed');
      assert((await disclosure.locator(':scope > summary').innerText()).trim().length > 2, section + ' has a clear visible label');
    }
    await page.evaluate(() => {
      const now = Date.now(), date = todayStr();
      db.chars = [normalizeChar({ name:'가시성검증용긴캐릭터이름', server:'main', worldName:'크로아' })];
      db.records = normalizeRecords({ [date]:{ sessions:[{ id:'clarity-hunt', kind:'hunt', runs:1, meso:'123456789', erda:3, erdaSettled:0, erdaUnitPrice:'10000', erdaFee:3, erdaMesoIncluded:false, charName:db.chars[0].name, createdAt:now, updatedAt:now }] } }, db.settings);
      db.expenses = [{ id:'clarity-expense', date, amount:'100', category:'equipment', memo:'탐색 보존용 합성 지출', createdAt:now, updatedAt:now }];
      save(); renderAll();
    });
    const before = await snapshot(page), homeHeights = {}, sizes = [320, 390, 768, 1024, 1440];
    let screens = 0;
    for (const width of sizes) {
      const height = width < 700 ? 844 : 1000;
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { openPage('home'); document.querySelectorAll('details[data-clarity-section]').forEach(el => el.open = false); scrollTo(0, 0); });
      await settle(page); await noOverflow(page, width + ' home'); screens++;
      const actionBounds = await page.locator('.workspace-quick-actions').boundingBox();
      const bottomBar = await page.locator('.mobile-nav').boundingBox();
      assert(actionBounds && actionBounds.y + actionBounds.height <= (bottomBar?.y ?? height), width + ' primary record actions clear the bottom bar in first screen');
      const loginBounds = await page.locator('[data-desk-account]').boundingBox();
      assert(loginBounds && loginBounds.width >= 44 && loginBounds.height >= 44, width + ' visible login target');
      if (width <= 700) {
        const resultBounds = await page.locator('.home-overview').boundingBox();
        const accountBounds = await page.locator('.home-account-panel').boundingBox();
        assert(resultBounds.y < accountBounds.y, width + ' results precede secondary account guidance');
        // 수익 요약은 빠른 기록 바로 아래에 있어, 캐릭터를 등록한 장부에서도 화면을 내리지 않고 첫 금액을 읽습니다.
        const amount = page.locator('#home-summary .home-summary b').first();
        const readable = await amount.evaluate(el => {
          const r=el.getBoundingClientRect();
          return r.height>0 && r.top>=document.querySelector('.workspace-header').getBoundingClientRect().bottom &&
            r.bottom<=document.querySelector('.mobile-nav').getBoundingClientRect().top;
        });
        assert(readable, width + ' saved income readable in the first screen between fixed navigation bars');
        // 키보드로도 같은 순서입니다. 수익 요약의 마지막 버튼 다음이 내 캐릭터 영역입니다.
        await page.locator('#home-summary button').last().focus();
        await page.keyboard.press('Tab');
        assert(await page.locator('.home-characters-manage').evaluate(el=>document.activeElement===el), width + ' character area follows the summary by keyboard');
        await page.evaluate(()=>scrollTo(0,0));
      }
      homeHeights[width] = Math.round(await page.locator('#page-home').evaluate(el => el.getBoundingClientRect().height));
      if ([390, 1440].includes(width)) await page.screenshot({ path:path.join(output, 'home-' + width + '.png'), fullPage:true });
      for (const section of sections) {
        const disclosure = page.locator('details[data-clarity-section="' + section + '"]');
        const summary = disclosure.locator(':scope > summary');
        await summary.focus(); await page.keyboard.press('Enter');
        assert.equal(await disclosure.evaluate(el => el.open), true, width + ' ' + section + ' opens by keyboard');
        await noOverflow(page, width + ' ' + section); screens++;
        await page.keyboard.press('Enter');
        assert.equal(await disclosure.evaluate(el => el.open), false, width + ' ' + section + ' closes by keyboard');
      }
      for (const name of ['character', 'daily', 'boss', 'monthlyboss', 'dailyboss', 'profit', 'expense', 'stats']) {
        await page.evaluate(name => { openPage(name); scrollTo(0, 0); }, name); await settle(page);
        if (['boss', 'monthlyboss', 'dailyboss'].includes(name) && !await page.locator('.page.active .bosslist.open').count()) {
          await page.locator('.page.active .character-disclosure').first().click();
        }
        await noOverflow(page, width + ' ' + name); screens++;
        if (name === 'dailyboss') {
          const sale = page.locator('.page.active .daily-sale-check').first();
          assert.match(await sale.innerText(), /결정석 판매/, width + ' explicit sale label');
          assert((await sale.boundingBox()).height >= 44, width + ' sale touch target');
          assert.equal(await page.locator('.page.active .daily-boss-clear').first().isChecked(), false, 'viewing does not clear a boss');
          assert.equal(await page.locator('.page.active .daily-boss-check').first().isChecked(), false, 'viewing does not sell a crystal');
          if ([390, 1440].includes(width)) {
            await page.screenshot({ path:path.join(output, 'dailyboss-' + width + '.png'), fullPage:false });
            await page.locator('.page.active .bcard').first().screenshot({ path:path.join(output, 'dailyboss-card-' + width + '.png') });
          }
        }
      }
      for (const tool of ['investment', 'settlement', 'budget', 'hunting', 'bossplan', 'symbol']) {
        await page.evaluate(tool => MapleLedgerPlanner.open(tool), tool); await settle(page);
        await noOverflow(page, width + ' tool ' + tool); screens++;
      }
    }
    await page.setViewportSize({ width:1440, height:1000 });
    await page.evaluate(() => { openPage('home'); document.querySelector('details[data-clarity-section="backup"]').open = false; });
    await page.locator('[data-desk-search]').click();
    await page.locator('#desk-search-input').fill('백업');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    assert.equal(await page.locator('details[data-clarity-section="backup"]').evaluate(el => el.open), true, 'search opens hidden backup section');
    assert.equal(await page.locator('#home-backup').evaluate(el => document.activeElement === el), true, 'search focuses backup target');
    await page.locator('[data-desk-search]').click();
    await page.locator('#desk-search-input').fill('심볼');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    assert.match(page.url(), /tool=symbol/, 'search keeps tool deep link');
    await page.locator('[data-desk-account]').click();
    assert.equal(await page.locator('#account-title').evaluate(el => document.activeElement === el), true, 'login remains reachable after disclosure navigation');
    assert.equal(await page.locator('#account-choice').count(), 1, 'account choice DOM is not cloned');
    // 정돈 기준: 보스 화면은 주차·날짜 선택 바로 아래, 캐릭터 목록보다 먼저 합계를 보여 줍니다.
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
      for (const [name, total, list] of [['boss', '#boss-total', '#charlist'], ['monthlyboss', '#monthlyboss-total', '#monthlyboss-list'], ['dailyboss', '#dailyboss-total', '#dailyboss-list']]) {
        await page.evaluate(target => { openPage(target); scrollTo(0, 0); }, name); await settle(page);
        const layout = await page.evaluate(([totalSelector, listSelector]) => {
          const totalBox = document.querySelector(totalSelector).getBoundingClientRect(), listBox = document.querySelector(listSelector).getBoundingClientRect();
          return { visible: totalBox.height > 0, before: totalBox.bottom <= listBox.top + 1, top: totalBox.top };
        }, [total, list]);
        assert(layout.visible && layout.before, width + ' ' + name + ' total precedes the character list');
        assert(layout.top < (width < 700 ? 844 - 68 : 1000), width + ' ' + name + ' total starts in the first screen (' + Math.round(layout.top) + ')');
      }
      // 주간 합계는 문장이 아니라 이름표 옆의 금액으로 한 번만 보여 줍니다.
      await page.evaluate(() => { openPage('boss'); scrollTo(0, 0); }); await settle(page);
      assert.equal(await page.locator('#boss-total .total-figure').count(), 1, width + ' weekly total is shown once as a figure');
      assert.match(await page.locator('#boss-total .total-figure').innerText(), /메소$/);
      assert.equal(await page.locator('#boss-total .meso').count(), 1, width + ' weekly amount is not repeated');
      await noOverflow(page, width + ' boss');
      // 월간·일간 합계도 같은 모양입니다.
      for (const [name, total] of [['monthlyboss', '#monthlyboss-total'], ['dailyboss', '#dailyboss-total']]) {
        await page.evaluate(target => { openPage(target); scrollTo(0, 0); }, name); await settle(page);
        assert.equal(await page.locator(total + ' .total-figure').count(), 1, width + ' ' + name + ' total is shown once as a figure');
        assert.match(await page.locator(total + ' .total-figure').innerText(), /메소$/);
        await noOverflow(page, width + ' ' + name);
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => openPage('home')); await settle(page);
    // 접어 둔 홈 카드는 모두 같은 높이입니다.
    const foldHeights = await page.evaluate(() => { document.querySelectorAll('#page-home details[data-clarity-section]').forEach(el => el.open = false); return [...new Set([...document.querySelectorAll('#page-home details[data-clarity-section]')].map(el => Math.round(el.getBoundingClientRect().height)))]; });
    assert.equal(foldHeights.length, 1, 'collapsed home sections share one height: ' + foldHeights.join(','));
    assert.equal(await snapshot(page), before, 'viewing, disclosure, search, and plan navigation preserve ledger');
    // 화면 맨 위 안내의 계산 기준 링크는 웹 글꼴을 받기 전과 뒤에 같은 줄에 있습니다. 줄이 바뀌면 링크가 화면을 가로질러 튑니다.
    const noteLinkLines = async blockFont => {
      const noteContext = await browser.newContext({ viewport:{ width:1440, height:900 }, reducedMotion:'reduce' });
      await fixtureDismissPatchNotes(noteContext);
      await noteContext.route('**/*', route => {
        const url = route.request().url();
        return !url.startsWith(origin) || (blockFont && /SUIT-Variable\.woff2/.test(url)) ? route.abort() : route.continue();
      });
      const notePage = await noteContext.newPage();
      notePage.on('pageerror', error => errors.push(error.message));
      await notePage.goto(origin); await settle(notePage);
      const usesWebFont = await notePage.evaluate(() => [...document.fonts].some(font => font.family.replace(/"/g, '') === 'MapleSUIT' && font.status === 'loaded'));
      assert.equal(usesWebFont, !blockFont, 'context-note check runs ' + (blockFont ? 'without' : 'with') + ' the web font');
      const lines = {};
      // 본문 글꼴을 받기 전 대체 글꼴의 한글 폭이 SUIT와 같아야, 글꼴이 바뀌는 순간 줄바꿈이 달라지지 않습니다.
      const sampleWidth = await notePage.evaluate(() => {
        const sample = document.createElement('span');
        sample.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;font-size:16px;font-weight:400;font-family:var(--font-body)';
        sample.textContent = '결정석 판매와 재획 기록을 한곳에서 정리하고 이번 주 합계를 확인합니다';
        document.body.append(sample);
        const width = sample.getBoundingClientRect().width; sample.remove();
        return { width, windows: /^Win/.test(navigator.platform) };
      });
      for (const width of [390, 768, 1024, 1100, 1440]) {
        await notePage.setViewportSize({ width, height:900 });
        for (const name of ['character', 'daily', 'boss', 'monthlyboss', 'stats']) {
          await notePage.evaluate(target => { openPage(target); scrollTo(0, 0); }, name);
          lines[width + ' ' + name] = await notePage.evaluate(target => {
            const note = document.querySelector('#page-' + target + ' .page-context-note');
            const s = note.querySelector('span').getBoundingClientRect(), l = note.querySelector('a').getBoundingClientRect();
            return l.left >= s.right - 1 && l.top < s.top + 12 ? 'first line' : l.top >= s.bottom - 1 ? 'next line' : 'other';
          }, name);
        }
      }
      await noteContext.close();
      return { lines, sampleWidth };
    };
    // 주소로 바로 연 화면은 첫 그리기부터 그 화면이고, 맨 위 안내·탭·아이콘은 처음부터 HTML에 있어 나중에 끼워 넣지 않습니다(화면이 밀리지 않음).
    const staticHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const [name, parts] of Object.entries({ character: ['page-context-note'], daily: ['clarity-section-nav', 'page-context-note'], boss: ['clarity-period-nav', 'page-context-note'], monthlyboss: ['clarity-period-nav', 'page-context-note'], dailyboss: ['clarity-period-nav'], stats: ['page-context-note'] })) {
      const start = staticHtml.indexOf('id="page-' + name + '"');
      const head = staticHtml.slice(start, staticHtml.indexOf('class="card', start));
      for (const part of parts) assert(head.includes('class="' + part + '"'), name + ' has static ' + part + ' before its first card');
    }
    for (const name of ['daily', 'boss', 'stats']) {
      const deepContext = await browser.newContext({ viewport:{ width:390, height:844 }, reducedMotion:'reduce' });
      await fixtureDismissPatchNotes(deepContext);
      await deepContext.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      await deepContext.addInitScript(() => {
        window.__firstFrame = null;
        const sample = () => { const shown = [...document.querySelectorAll('.page')].filter(page => page.getClientRects().length && getComputedStyle(page).visibility !== 'hidden').map(page => page.id); if (shown.length) window.__firstFrame = shown.join(','); else requestAnimationFrame(sample); };
        requestAnimationFrame(sample);
      });
      const deep = await deepContext.newPage();
      deep.on('pageerror', error => errors.push(error.message));
      await deep.goto(origin + '/?page=' + name); await settle(deep);
      const state = await deep.evaluate(target => ({ first: window.__firstFrame, marker: document.documentElement.dataset.initialPage || null, notes: document.querySelectorAll('#page-' + target + ' > .page-context-note').length, navs: document.querySelectorAll('#page-' + target + ' > .clarity-period-nav, #page-' + target + ' > .clarity-section-nav').length, icons: [...document.querySelectorAll('#page-' + target + ' > nav button')].map(button => button.querySelectorAll('.maple-tab-icon').length) }), name);
      assert.equal(state.first, 'page-' + name, name + ' deep link never shows home first: the first visible page is its own page');
      assert.equal(state.marker, null, name + ' initial-page marker is cleared once the app opens the page');
      assert(state.notes <= 1 && state.navs <= 1, name + ' notes and tabs are not duplicated');
      assert(state.icons.every(count => count === 1), name + ' each tab has exactly one icon');
      await deep.evaluate(() => openPage('home'));
      assert.equal(await deep.locator('#page-home').isVisible(), true, name + ' moving to home after a deep link shows home');
      if (name === 'boss') {
        await deep.evaluate(() => openPage('boss'));
        await deep.locator('#page-boss .clarity-period-nav [data-period-page="monthlyboss"]').click();
        assert.equal(await deep.locator('#page-monthlyboss').isVisible(), true, 'static period tab moves to the monthly boss page');
      }
      if (name === 'daily') {
        await deep.evaluate(() => openPage('daily'));
        await deep.locator('#page-daily .clarity-section-nav [data-section-target="#daily-record-list"]').click();
        assert.equal(await deep.evaluate(() => document.activeElement === document.getElementById('daily-record-list').closest('.card')), true, 'static section tab focuses its section');
      }
      await deepContext.close();
    }
    const withFont = await noteLinkLines(false), beforeFont = await noteLinkLines(true);
    const linesWithFont = withFont.lines, linesBeforeFont = beforeFont.lines;
    // 맑은 고딕이 있는 Windows에서는 대체 글꼴의 한글 폭이 SUIT와 3% 안으로 같아야 합니다(글꼴이 바뀌어도 줄바꿈 유지).
    if (withFont.sampleWidth.windows) {
      const ratio = beforeFont.sampleWidth.width / withFont.sampleWidth.width;
      assert(Math.abs(ratio - 1) < 0.03, 'Korean text keeps its width before the web font loads (ratio ' + ratio.toFixed(3) + ')');
    }
    assert(!Object.values(linesWithFont).includes('other'), 'context-note link sits beside or below the sentence: ' + JSON.stringify(linesWithFont));
    assert.deepEqual(linesBeforeFont, linesWithFont, 'context-note link stays on the same line before and after the web font loads');
    assert.deepEqual(errors, [], 'no browser runtime errors');
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify({ checkedAt:new Date().toISOString(), screens, homeHeights, keyboardDisclosures:sections.length * sizes.length, backupSearchOpensHiddenSection:true, ledgerUnchanged:true, errors }, null, 2));
    console.log('가시성 개편: ' + screens + '개 화면·도구 검사, 접기 35회 키보드 왕복·로그인·숨긴 백업 검색·딥링크·장부 불변 통과');
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
