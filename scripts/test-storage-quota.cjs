// 브라우저 저장 공간이 거의 찬 장부에서 월초 자동 보관본이 저장 공간을 넘길 때를 검사합니다.
// 가상 기록과 검증용 저장 한도만 쓰며 외부 요청을 막습니다.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixtureDismissPatchNotes } = require('./helpers/patch-notes.cjs');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (name.endsWith('/')) name += 'index.html';
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, body) => error ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(body));
});

// 장부 본문 200K자 + 자동 보관본(11월·10월은 크기를 정할 수 있고, 9월은 작음). 12월 첫 접속에 본문 크기만 한 12월 보관본이 더해집니다.
const PADDING = 200000;
const SKIP_KEY = 'maple_ui_backup_skipped_month_v1';
function seedLedger({ padding, older, limit }) {
  if (!sessionStorage.getItem('quota-seeded')) {
    const records = { '2026-11-28': { sessions: [{ id: 'quota-hunt', kind: 'hunt', meso: '123456789', runs: 1 }] } };
    const snapshot = (month, size) => ({ id: 'auto_' + month, month, createdAt: month + '-01T00:00:00.000Z', data: { records, fixturePadding: 'y'.repeat(size) } });
    localStorage.setItem('mapleTracker.v2', JSON.stringify({ records, chars: [], settings: {}, fixturePadding: 'x'.repeat(padding), backupSnapshots: [snapshot('2026-11', older), snapshot('2026-10', older), snapshot('2026-09', 1000)] }));
    sessionStorage.setItem('quota-seeded', '1');
  }
  // 검증용 저장 한도: 이 출처의 localStorage 전체 글자 수가 한도를 넘으면 브라우저처럼 QuotaExceededError를 던집니다.
  const realSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this === window.localStorage) {
      let total = 0;
      for (let i = 0; i < this.length; i++) { const k = this.key(i); if (k !== key) total += k.length + (this.getItem(k) || '').length; }
      total += String(key).length + String(value).length;
      if (total > limit) throw new DOMException('검증용 저장 공간 초과', 'QuotaExceededError');
    }
    return realSet.call(this, key, value);
  };
}
const stored = page => page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem('mapleTracker.v2') || '{}');
  return { months: (data.backupSnapshots || []).map(snapshot => snapshot.month), sessions: (data.records?.['2026-11-28']?.sessions || []).map(session => session.id), padding: (data.fixturePadding || '').length, marker: data.quotaMarker || null };
});
const backupNote = async page => {
  await page.evaluate(() => { if (document.querySelector('.page.active')?.id !== 'page-home') openPage('home'); });
  const fold = page.locator('#page-home details[data-clarity-section="backup"]');
  if (!(await fold.evaluate(el => el.open))) await fold.locator(':scope > summary').click();
  const note = page.locator('#home-backup .backup-storage-note');
  return (await note.count()) ? (await note.innerText()).trim() : '';
};

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  try {
    async function open(limit, older = PADDING) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', timezoneId: 'Asia/Seoul' });
      await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      await fixtureDismissPatchNotes(context);
      await context.addInitScript(seedLedger, { padding: PADDING, older, limit });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2026-12-01T12:00:00+09:00'));
      await page.goto(origin + '/');
      await page.evaluate(() => document.fonts.ready);
      return { context, page, errors };
    }

    // 1. 오래된 보관본을 덜면 들어가는 경우: 12월 보관본과 지금 기록을 저장하고, 홈 버튼과 이후 저장이 그대로 동작합니다.
    {
      const { context, page, errors } = await open(700000);
      assert.deepEqual(errors, [], '월초 자동 보관본이 저장 공간을 넘겨도 화면 스크립트가 멈추지 않음');
      const after = await stored(page);
      assert.deepEqual(after.months, ['2026-12', '2026-11'], '가장 새 보관본은 남기고 가장 오래된 보관본부터 덜어 냄');
      assert.deepEqual(after.sessions, ['quota-hunt'], '지금 기록 보존');
      assert.equal(after.padding, PADDING, '장부 본문 보존');
      assert.match(await backupNote(page), /오래된 자동 보관본 1개를 정리했습니다/, '백업 화면에 실제로 지운 보관본 수를 안내');
      await page.evaluate(() => scrollTo(0, 0));
      await page.locator('.workspace-quick-actions [data-open-page="daily"]').click();
      assert.equal(await page.locator('#page-daily').evaluate(el => el.classList.contains('active')), true, '홈의 빠른 기록 버튼이 해당 화면으로 이동');
      await page.evaluate(() => { db.quotaMarker = 'saved-after-trim'; save(); });
      assert.equal((await stored(page)).marker, 'saved-after-trim', '정리 뒤 새 저장이 장부에 남음');
      // 같은 기기의 JSON 백업을 다시 가져와도 같은 보관본이 두 번 들어가지 않습니다.
      const deduped = await page.evaluate(() => { const one = { id: 'auto_2026-10', month: '2026-10', createdAt: '2026-10-01T00:00:00.000Z', data: { records: {} } }; return normalizeBackupSnapshots([one, JSON.parse(JSON.stringify(one))]).length; });
      assert.equal(deduped, 1, '같은 id의 보관본은 하나만 남김');
      await page.reload();
      await page.evaluate(() => document.fonts.ready);
      assert.deepEqual((await stored(page)).months, ['2026-12', '2026-11'], '다시 열어도 보관본을 또 만들거나 지우지 않음');
      assert.equal(await backupNote(page), '', '정리하지 않은 접속에서는 안내를 다시 띄우지 않음');
      assert.deepEqual(errors, [], '브라우저 스크립트 오류');
      await context.close();
    }

    // 2. 보관본을 모두 덜어도 들어가지 않는 경우: 저장은 실패해도 홈 화면과 이동 버튼은 동작하고, 저장돼 있던 장부와 메모리의 보관본 목록은 그대로입니다.
    {
      const { context, page, errors } = await open(150000);
      assert.deepEqual(errors, [], '저장 실패가 화면 스크립트를 멈추지 않음');
      const after = await stored(page);
      assert.deepEqual(after.months, ['2026-11', '2026-10', '2026-09'], '저장하지 못하면 브라우저에 있던 장부를 그대로 둠');
      assert.equal(after.padding, PADDING);
      await page.locator('.workspace-quick-actions [data-open-page="boss"]').click();
      assert.equal(await page.locator('#page-boss').evaluate(el => el.classList.contains('active')), true, '저장 공간이 가득 차도 홈 버튼으로 이동');
      assert.deepEqual(await page.evaluate(() => db.backupSnapshots.map(snapshot => snapshot.month)), ['2026-12', '2026-11', '2026-10'], '끝내 저장하지 못하면 메모리의 보관본 목록을 지우지 않고 되돌림');
      // 저장하지 못하면 화면 아래 알림이 뜨고, 이 탭의 기록(저장하지 못한 입력 포함)을 백업 파일로 받을 수 있습니다.
      const alertBar = page.locator('#save-failure-alert');
      assert.equal(await alertBar.isVisible(), true, '첫 화면의 자동 보관본 저장 실패를 화면에 알림');
      assert.match(await alertBar.innerText(), /기록을 저장하지 못했습니다\. 브라우저 저장 공간이 부족합니다/);
      await page.evaluate(() => { db.quotaMarker = 'unsaved-in-tab'; try { save(); } catch {} });
      assert.equal((await stored(page)).marker, null, '검증 조건: 이 저장은 실패');
      const [download] = await Promise.all([page.waitForEvent('download'), alertBar.getByRole('button', { name: '백업 파일 내려받기' }).click()]);
      const bundle = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
      assert.equal(bundle.quotaMarker, 'unsaved-in-tab', '내려받은 파일에 저장하지 못한 입력이 들어 있음');
      assert.deepEqual(Object.keys(bundle.records || {}), ['2026-11-28'], '내려받은 파일에 기존 기록도 들어 있음');
      await alertBar.getByRole('button', { name: '닫기' }).click();
      assert.equal(await alertBar.isVisible(), false, '알림은 닫을 수 있음');
      await context.close();
    }

    // 3. 가장 새 보관본이 들어가지 않을 때 이전 보관본은 남깁니다(이번 달 보관본만 건너뜀).
    {
      const { context, page, errors } = await open(350000, 50000);
      assert.deepEqual(errors, []);
      const after = await stored(page);
      assert.deepEqual(after.months, ['2026-11', '2026-10'], '들어가는 이전 보관본은 지우지 않음');
      assert.equal(await page.evaluate(key => localStorage.getItem(key), SKIP_KEY), '2026-12', '이번 달 보관본을 건너뛴 것을 이 기기에 기록');
      assert.equal(await backupNote(page), '브라우저 저장 공간이 부족해 이번 달 자동 보관본을 만들지 못했습니다. JSON 백업을 내려받아 두세요.', '지우지 않은 보관본을 정리했다고 말하지 않음');
      await context.close();
    }

    // 4. 가장 새 보관본도 이전 보관본도 들어가지 않고 장부만 들어가는 경우: 보관본 없이 지금 기록을 저장하고, 이번 달에는 보관본을 다시 만들지 않습니다.
    {
      const { context, page, errors } = await open(300000);
      assert.deepEqual(errors, [], '보관본을 모두 정리해도 화면 스크립트가 멈추지 않음');
      const after = await stored(page);
      assert.deepEqual(after.months, [], '지금 기록을 먼저 저장');
      assert.deepEqual(after.sessions, ['quota-hunt']);
      assert.equal(after.padding, PADDING);
      assert.equal(await backupNote(page), '브라우저 저장 공간이 부족해 오래된 자동 보관본 2개를 정리했습니다. 이번 달 자동 보관본을 만들지 못했습니다. JSON 백업을 내려받아 두세요.');
      assert.doesNotMatch(await page.locator('#home-backup').innerText(), /이번 달 첫 저장 시 현재 기록을 자동 보관합니다/, '만들지 못한 보관본을 약속하지 않음');
      await page.evaluate(() => { db.quotaMarker = 'saved-without-backup'; save(); });
      const later = await stored(page);
      assert.equal(later.marker, 'saved-without-backup', '보관본 없이도 이후 저장이 남음');
      assert.deepEqual(later.months, [], '저장할 때마다 보관본을 다시 만들지 않음');
      await page.reload();
      await page.evaluate(() => document.fonts.ready);
      assert.deepEqual((await stored(page)).months, [], '다시 열어도 이번 달 보관본을 다시 만들지 않음');
      assert.equal((await stored(page)).marker, 'saved-without-backup');
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('저장 공간 검증 통과: 월초 자동 보관본이 저장 공간을 넘길 때 가장 새 보관본을 남기고 오래된 것부터 정리·들어가는 이전 보관본 유지·이번 달 건너뜀 기기 기록·정확한 안내·지금 기록 보존·홈 이동 버튼·이후 저장·같은 id 보관본 중복 제거·저장 불가 시 화면 유지와 보관본 목록 복원');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
