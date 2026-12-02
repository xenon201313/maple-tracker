// 결정석 가격표와 주간 판매 계획 페이지의 표·계산 자료를 다시 만듭니다.
// 같은 값으로 빈 장부 홈(index.html)의 발췌 표·판매 계획 결과 줄, 기록 원칙의 판매 한도, 사이트맵의 두 페이지 날짜도 함께 맞춥니다.
// 가격을 이 파일이나 HTML에 직접 적지 않습니다.
//   현재 가격    : 장부의 실제 가격 함수 (index.html, assets/*-boss-rules.js)
//   가격 변동일  : 공식 공지에서 추출해 둔 검증 자료 (scripts/fixtures/kms-*.json)를 장부 값과 대조
//
//   node scripts/build-crystal-pages.cjs          표·자료 다시 쓰기
//   node scripts/build-crystal-pages.cjs --check  현재 파일이 원본과 일치하는지만 확인
//   node scripts/build-crystal-pages.cjs --dump   장부에서 읽은 원자료 출력
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
// 브라우저와 같은 계산 파일을 그대로 씁니다. 이 저장소의 .js는 Node에서 ES 모듈로 취급되므로,
// require 대신 원문을 실행해 전역에 등록된 값을 읽습니다. Node 20의 모든 버전에서 같게 동작합니다.
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../assets/crystal-plan-core.js'), 'utf8'), { filename: 'assets/crystal-plan-core.js' });
const { plan } = globalThis.MapleCrystalPlan;

const root = path.resolve(__dirname, '..');
const files = {
  data: 'assets/crystal-price-data.js',
  prices: 'guide/crystal-prices/index.html',
  plan: 'guide/crystal-plan/index.html',
  principles: 'guide/record-principles/index.html',
  home: 'index.html'
};
// 판매 계획의 가상 기본 조합입니다. [결정석 id, 파티 인원, 이번 주 개수]
// 본캐 1개와 부캐 7개가 주간 보스를 돌고, 한 캐릭터가 일간 보스 하나를 매일 잡는 경우입니다.
const examplePlan = [
  ['nser', 3, 1], ['hjhil', 2, 1], ['hdun', 1, 1], ['cdusk', 1, 1], ['hwill', 1, 1], ['hluc', 1, 1], ['cgas', 1, 1], ['hsu', 1, 1], ['hdam', 1, 1],
  ['ewill', 1, 7], ['eluc', 1, 7], ['ngas', 1, 7], ['ndam', 1, 7], ['nsu', 1, 7],
  ['cpap', 1, 8], ['cvel', 1, 8], ['hmag', 1, 8], ['cpier', 1, 8], ['cbq', 1, 8], ['cban', 1, 8], ['czak', 1, 8],
  ['dnsig', 1, 7]
];
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json' };
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

function serve() {
  const server = http.createServer((req, res) => {
    let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (name.endsWith('/')) name += 'index.html';
    const file = path.resolve(root, '.' + name);
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    fs.readFile(file, (error, body) => {
      if (error) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(body);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// 장부를 격리된 브라우저에서 열어 가격 함수의 결과만 읽습니다. 외부 요청과 저장은 하지 않습니다.
async function readLedgerPrices(now) {
  const { chromium } = require('playwright');
  const server = await serve();
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    // 브라우저를 열지 못해도 아래에서 서버를 닫아, 오류만 남기고 바로 끝납니다.
    browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
    const context = await browser.newContext();
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    // 검증할 때는 장부가 보는 현재 시각을 고정해 과거 시점의 규칙으로 확인합니다.
    if (now) await context.clock.setFixedTime(new Date(now));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/');
    const raw = await page.evaluate(() => {
      const today = todayStr(), week = currentWeekKey(), month = currentMonthKey();
      const weeklyPeriods = { after0917: '2026-09-24', before1022: '2026-10-15', after1022: '2026-10-29' };
      const monthlyPeriods = { after1001: '2026-10' };
      const row = boss => {
        const parts = bossParts(boss[1]);
        const periods = boss[3] === 'm' ? monthlyPeriods : weeklyPeriods;
        return {
          id: boss[0], name: boss[1], base: parts.base, diff: parts.diff, kind: boss[3],
          partyMax: bossPartyMax(boss),
          current: bossCrystalPrice(boss, boss[3] === 'm' ? month : week),
          history: Object.fromEntries(Object.entries(periods).map(([key, period]) => [key, bossCrystalPrice(boss, period)])),
          openedOn: bossReleaseDate(boss) || String(MapleOctoberBossRules.opening(boss) || '').slice(0, 10),
          lock: bossLockReason(null, boss, today) || ''
        };
      };
      const weekly = BOSSES.filter(boss => boss[3] === 'w').map(row);
      const monthly = BOSSES.filter(boss => boss[3] === 'm').map(row);
      const daily = DAILY_BOSSES.map(boss => ({ id: boss[0], name: boss[1], base: bossParts(boss[1]).base, diff: bossParts(boss[1]).diff, kind: 'd', partyMax: bossPartyMax(boss), current: Number(boss[2]) }));
      const amounts = new Set(weekly.concat(monthly, daily).map(boss => boss.current));
      // 시행일이 정해진 규칙이 앞으로 8주 안에 가격이나 목록을 바꾸는지 하루씩 미리 봅니다. 바뀌는 첫 날만 돌려줍니다.
      // 장부의 잠금 규칙은 현재 시각도 보므로(예: 저녁에 열리는 보스), 그날의 끝(23:59:59 KST)을 현재 시각으로 놓고 계산합니다.
      const shift = (iso, days) => { const date = new Date(iso + 'T12:00:00'); date.setDate(date.getDate() + days); return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); };
      const tracked = BOSSES.filter(boss => boss[3] === 'w' || boss[3] === 'm');
      const stateOn = (day, weekKey, monthKey) => tracked.map(boss => bossCrystalPrice(boss, boss[3] === 'm' ? monthKey : weekKey) + '|' + (bossLockReason(null, boss, day) ? 'x' : ''));
      const stateNow = stateOn(today, week, month);
      const realNow = Date.now;
      const upcoming = [];
      try {
        for (let step = 0; step <= 56 && !upcoming.length; step++) {
          const day = shift(today, step);
          Date.now = () => Date.parse(day + 'T23:59:59+09:00');
          stateOn(day, mapleWeekStart(day), day.slice(0, 7)).forEach((value, index) => { if (value !== stateNow[index]) upcoming.push({ date: day, name: tracked[index][1] }); });
        }
      } finally {
        Date.now = realNow;
      }
      return {
        today, weekly, monthly, daily, upcoming,
        korean: Object.fromEntries([...amounts].map(value => [value, korMeso(value)])),
        shareCheck: [[1000000001, 3, share(1000000001, 3)], [8350000, 1, share(8350000, 1)]],
        limits: { weeklySales: CRYSTAL_LIMIT, accountLimitWeek: ACCOUNT_CRYSTAL_LIMIT_WEEK },
        rules: { septemberWeekly: MapleSeptemberBossRules.weeklyEffectiveDate, septemberMonthly: MapleSeptemberBossRules.monthlyEffectiveDate, october: MapleOctoberBossRules.effectiveDate }
      };
    });
    if (errors.length) throw new Error('장부를 여는 중 오류: ' + errors.join(' / '));
    return raw;
  } finally {
    await browser?.close();
    server.close();
  }
}

const number = value => Number(value).toLocaleString('ko-KR');
const escapeHtml = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
const share = (price, party) => Math.floor(price / (party || 1));
function korean(value) {
  let rest = BigInt(value);
  if (rest === 0n) return '0';
  const units = ['', '만', '억', '조'], parts = [];
  for (let index = 0; rest > 0n; index++) {
    const group = rest % 10000n;
    if (group) parts.unshift(Number(group).toLocaleString('ko-KR') + units[index]);
    rest /= 10000n;
  }
  return parts.join(' ');
}
const dotted = iso => iso.replaceAll('-', '.');
const koreanDate = iso => { const [year, month, day] = iso.split('-').map(Number); return `${year}년 ${month}월 ${day}일`; };
const label = boss => `${boss.base} (${boss.diff})`;

function model(raw) {
  // 화면 표기와 계산 규칙이 장부와 같은지 먼저 확인합니다.
  for (const [value, text] of Object.entries(raw.korean)) {
    if (korean(value) + ' 메소' !== text) throw new Error(`한글 금액 표기가 장부와 다릅니다: ${value} → ${korean(value)} / ${text}`);
  }
  for (const [price, party, expected] of raw.shareCheck) {
    if (share(price, party) !== expected) throw new Error('파티 분배 내림 규칙이 장부와 다릅니다.');
  }
  // 가격이 바뀐 날짜와 대상은 공식 공지에서 추출한 검증 자료로 확인합니다. 변경 후 가격은 장부와 같아야 합니다.
  const september = readJson('scripts/fixtures/kms-1.2.419-crystals.json');
  const october = readJson('scripts/fixtures/kms-1.2.420-bosses.json');
  const byName = new Map(raw.weekly.concat(raw.monthly).map(boss => [boss.name, boss]));
  const byId = new Map(raw.weekly.map(boss => [boss.id, boss]));
  const changed = { weekly: [], monthly: [] };
  for (const row of september.rows) {
    const boss = byName.get(row.name);
    if (!boss) throw new Error('공식 자료의 보스가 장부에 없습니다: ' + row.name);
    if (boss.history[boss.kind === 'm' ? 'after1001' : 'after0917'] !== row.new) throw new Error(`장부의 변경 후 가격이 공식 자료와 다릅니다: ${row.name}`);
    if (row.old !== row.new) changed[boss.kind === 'm' ? 'monthly' : 'weekly'].push({ boss, down: row.new < row.old });
  }
  const swapped = october.changedPrices.map(row => {
    const boss = byId.get(row.id);
    if (!boss || boss.history.before1022 !== row.old || boss.history.after1022 !== row.new) throw new Error(`10월 22일 가격이 공식 자료와 다릅니다: ${row.name}`);
    return { boss, down: row.new < row.old };
  });
  const added = october.newBosses.map(row => {
    const boss = byId.get(row.id);
    if (!boss || boss.history.after1022 !== row.crystal || boss.openedOn !== row.opening.slice(0, 10)) throw new Error(`신규 보스 자료가 장부와 다릅니다: ${row.name}`);
    return { boss, official: !/not-official/.test(row.priceSourceClass) };
  });
  const referenceOnly = new Set(added.filter(item => !item.official).map(item => item.boss.id));
  const listed = boss => !boss.lock;
  const weekly = raw.weekly.filter(listed).sort((a, b) => b.current - a.current || a.name.localeCompare(b.name, 'ko'));
  const monthly = raw.monthly.filter(listed).sort((a, b) => b.current - a.current);
  const daily = raw.daily.slice().sort((a, b) => b.current - a.current || a.name.localeCompare(b.name, 'ko'));
  // 공식 표에서 확인하지 못한 가격은 ref로 표시해, 판매 계획에서도 참고값임을 알립니다.
  const bosses = weekly.concat(monthly, daily).map(boss => ({ id: boss.id, base: boss.base, diff: boss.diff, kind: boss.kind, partyMax: boss.partyMax, price: boss.current, ...(referenceOnly.has(boss.id) ? { ref: true } : {}) }));
  const example = plan(examplePlan.map(([id, party, count]) => ({ id, party, count })), bosses, raw.limits.weeklySales);
  if (example.items.length !== examplePlan.length) throw new Error('판매 계획 예시의 결정석이 가격표에 없습니다.');
  if (!example.lostCount) throw new Error('판매 계획 예시는 한도를 넘는 조합이어야 합니다.');
  return { raw, weekly, monthly, daily, bosses, example, changed, swapped, added, referenceOnly };
}

function dataFile(view) {
  const data = { limit: view.raw.limits.weeklySales, bosses: view.bosses, example: examplePlan };
  return '/* scripts/build-crystal-pages.cjs가 만든 파일입니다. 직접 고치지 말고 스크립트를 다시 실행하세요. */\n'
    + 'globalThis.MapleCrystalPriceData=Object.freeze(' + JSON.stringify(data) + ');\n';
}

const amountCell = value => `<td class="amount">${number(value)}<small>${korean(value)}</small></td>`;
const bossHead = (boss, note = '') => `<th scope="row">${escapeHtml(boss.base)} <span class="crystal-diff">${escapeHtml(boss.diff)}</span>${note}</th>`;

function priceTable(list, caption, options = {}) {
  const rows = list.map(boss => {
    const note = options.reference?.has(boss.id) ? ' <span class="crystal-note">참고값</span>' : '';
    return `<tr data-boss="${escapeHtml(boss.base + ' ' + boss.diff)}" data-price="${boss.current}" data-party-max="${boss.partyMax}">`
      + bossHead(boss, note) + amountCell(boss.current)
      + `<td class="amount" data-share>${number(share(boss.current, boss.partyMax))}<small>${boss.partyMax}인 파티</small></td></tr>`;
  }).join('\n      ');
  return `<table class="crystal-table"${options.id ? ` id="${options.id}"` : ''}>
    <caption>${caption} ${list.length}종 — 단위: 메소</caption>
    <thead><tr><th scope="col">보스 · 난이도</th><th scope="col">결정석 가격</th><th scope="col" data-share-head>최대 인원 1인 몫</th></tr></thead>
    <tbody>
      ${rows}
    </tbody>
  </table>`;
}

function dailyTable(view) {
  const rows = view.daily.map(boss => `<tr data-boss="${escapeHtml(boss.base + ' ' + boss.diff)}">${bossHead(boss)}${amountCell(boss.current)}</tr>`).join('\n      ');
  return `<table class="crystal-table">
    <caption>일간 보스 ${view.daily.length}종 — 단위: 메소</caption>
    <thead><tr><th scope="col">보스 · 난이도</th><th scope="col">결정석 가격</th></tr></thead>
    <tbody>
      ${rows}
    </tbody>
  </table>`;
}

function partyRules(view) {
  const groups = new Map();
  for (const boss of view.weekly.concat(view.monthly)) {
    if (!groups.has(boss.partyMax)) groups.set(boss.partyMax, new Set());
    groups.get(boss.partyMax).add(boss.base);
  }
  const limited = [...groups.keys()].filter(size => size < 6).sort((a, b) => a - b)
    .map(size => `${[...groups.get(size)].sort((a, b) => a.localeCompare(b, 'ko')).map(escapeHtml).join('·')} ${size}인`);
  return `<p class="table-footnote">최대 인원: ${limited.join(', ')}, 그 밖은 6인.</p>`;
}

function history(view) {
  const rules = view.raw.rules;
  const moved = view.swapped.map(item => `${escapeHtml(label(item.boss))} ${item.down ? '인하' : '인상'}`).join(', ');
  const opened = view.added.map(item => escapeHtml(label(item.boss))).join('·');
  const weeklyDown = view.changed.weekly.filter(item => item.down).length, weeklyUp = view.changed.weekly.length - weeklyDown;
  const monthlyNames = [...new Set(view.changed.monthly.map(item => item.boss.base))].map(escapeHtml).join('·');
  const item = (date, text, link) => `<li><time datetime="${date}">${dotted(date)}</time><span>${text}</span>${link ? ` <a href="${link}">기록 기준</a>` : ''}</li>`;
  return `<ul class="crystal-history">
    ${item(view.raw.limits.accountLimitWeek, `판매 한도 주 ${view.raw.limits.weeklySales}개를 메이플ID 기준으로 합산`, '../../updates/2026-11/')}
    ${item(rules.october, `${moved} · ${opened} 추가`, '../../updates/2026-10/')}
    ${item(rules.septemberMonthly, `${monthlyNames} ${view.changed.monthly.length}종 가격 변경`, '')}
    ${item(rules.septemberWeekly, `주간 결정석 ${weeklyDown}종 인하${weeklyUp ? `, ${weeklyUp}종 인상` : ''}`, '../../updates/2026-09/#crystals')}
  </ul>`;
}

// 판매 계획의 결과 표기. assets/public-crystal-plan.js와 같은 문구를 씁니다.
function planStats(result) {
  const tiles = [
    ['판매', `${result.sold} / ${result.limit}개`],
    ['주간 수입', `${korean(result.income)} 메소`],
    ['한도 밖', result.lostCount ? `${result.lostCount}개 · ${korean(result.lostValue)} 메소` : '없음'],
    ['판매 기준선', result.lostCount ? `${korean(result.floor)} 메소` : `여유 ${result.left}개`]
  ];
  return tiles.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
}
const kindLabel = { w: '', m: '월간', d: '일간' };
function planRows(result) {
  return result.items.map(item => {
    const state = item.skip === 0 ? 'all' : item.sell ? 'part' : 'none';
    const text = state === 'all' ? '전부 판매' : state === 'part' ? `${item.sell}개만 판매` : '한도 밖';
    const badge = kindLabel[item.kind] ? ` <span class="crystal-diff">${kindLabel[item.kind]}</span>` : '';
    return `<div class="plan-row" role="listitem" data-state="${state}"><span class="plan-name">${escapeHtml(item.name)}${badge}</span><span>${item.party === 1 ? '솔플' : item.party + '인'}</span><span>${item.count}개</span><span class="plan-value">${korean(item.value)}</span><span class="plan-state">${text}</span></div>`;
  }).join('\n      ');
}

// 기록 원칙의 판매 한도 예시. 두 월드에서 판 개수를 합쳐 한도까지 남은 개수를 셉니다.
function limitExample(limit) {
  const sold = 62 + 20;
  if (limit <= sold) throw new Error('기록 원칙의 판매 한도 예시(82개)를 한도보다 작은 수로 고쳐 주세요.');
  return `크로아 62개 + 스카니아 20개 = ${sold}개 → 같은 주에 ${limit - sold}개 더`;
}

// 빈 장부 홈의 결정석 발췌 표. 공식 공지에서 확인한 주간 결정석 가운데 값이 높은 8종만 짧게 보이고, 전체는 가격표로 보냅니다.
function homeCrystals(view) {
  const top = view.weekly.filter(boss => !view.referenceOnly.has(boss.id)).slice(0, 8);
  const total = view.weekly.length + view.monthly.length + view.daily.length;
  const rows = top.map(boss => `<tr><th scope="row">${escapeHtml(boss.base)} <span class="crystal-diff">${escapeHtml(boss.diff)}</span></th><td>${korean(boss.current)}</td><td>${korean(share(boss.current, boss.partyMax))}<small>${boss.partyMax}인</small></td></tr>`).join('\n          ');
  return `<div class="first-guide-table"><table class="first-guide-crystals">
          <caption>주간 보스 가격 상위 ${top.length}종 · 공식 공지 기준<span class="first-guide-more"> · 전체 ${total}종은 결정석 가격표에</span></caption>
          <thead><tr><th scope="col">보스</th><th scope="col">결정석 가격</th><th scope="col">최대 인원 1인 몫</th></tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table></div>`;
}
// 판매 계획 예시의 결과 한 줄. 주간 판매 계획 페이지가 첫 화면에서 계산하는 예시와 같은 값입니다.
const homePlan = result => `본캐 1·부캐 7 예시: <b>${result.sold}/${result.limit}개 판매 · 주간 수입 ${korean(result.income)} 메소</b>${result.lostCount ? ` · 한도 밖 ${result.lostCount}개` : ''}`;

function regions(view) {
  // 가격표와 판매 계획에 같은 문장을 씁니다. 참고값이 없어지면 두 곳에서 함께 사라집니다.
  const referenceText = view.referenceOnly.size ? `<span class="crystal-note">참고값</span> ${view.weekly.filter(boss => view.referenceOnly.has(boss.id)).map(boss => escapeHtml(label(boss))).join(', ')}의 가격은 공식 표에서 확인하지 못한 값입니다.` : '';
  const reference = referenceText ? `<p class="table-footnote">${referenceText}</p>` : '';
  return {
    [files.prices]: {
      'counts': `주간 ${view.weekly.length}종 · 월간 ${view.monthly.length}종 · 일간 ${view.daily.length}종`,
      'weekly-table': priceTable(view.weekly, '주간 보스', { id: 'weekly-crystal-table', reference: view.referenceOnly }),
      'weekly-notes': partyRules(view) + reference,
      'monthly-table': priceTable(view.monthly, '월간 보스'),
      'daily-table': dailyTable(view),
      'history': history(view)
    },
    [files.plan]: {
      'limit': String(view.raw.limits.weeklySales),
      'plan-stats': planStats(view.example),
      'plan-rows': planRows(view.example),
      'plan-reference': referenceText ? `\n    <li>${referenceText}</li>` : ''
    },
    [files.principles]: {
      'limit': String(view.raw.limits.weeklySales),
      'limit-example': limitExample(view.raw.limits.weeklySales)
    },
    [files.home]: {
      'home-crystals': homeCrystals(view),
      'home-plan': homePlan(view.example)
    }
  };
}

function fill(html, name, content, file) {
  const pattern = new RegExp(`(<!-- gen:${name} -->)[\\s\\S]*?(<!-- /gen:${name} -->)`);
  if (!pattern.test(html)) throw new Error(`${file}에 생성 위치가 없습니다: ${name}`);
  return html.replace(pattern, (_, open, close) => open + content + close);
}

const datePattern = /<time datetime="(\d{4}-\d{2}-\d{2})" data-crystal-date>[^<]*<\/time>/g;
// 시행 예정인 변경이 있으면 다시 만들 날짜를 알려 주는 문구입니다. 없으면 빈 문자열입니다.
const upcomingNotice = upcoming => upcoming.length ? `알림: ${upcoming[0].date}부터 가격이나 목록이 바뀌는 결정석이 있습니다 (${upcoming[0].name}${upcoming.length > 1 ? ` 외 ${upcoming.length - 1}종` : ''}). 그날 이후에 다시 만들어 주세요.` : '';

async function build({ check = false, dump = false, now = '' } = {}) {
  const raw = await readLedgerPrices(now);
  if (dump) return raw;
  const view = model(raw);
  const data = dataFile(view);
  // 가격 자료가 바뀌면 주소의 버전도 함께 바뀌어, 방문자가 예전 자료를 캐시로 쓰지 않습니다.
  const dataVersion = crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);
  const dataReference = /(assets\/crystal-price-data\.js\?v=)[^"]+/;
  const outputs = new Map([[files.data, data]]);
  const dates = new Map();
  const limit = raw.limits.weeklySales;
  // 손으로 적은 판매 한도도 장부와 같아야 합니다.
  const hubLimit = fs.readFileSync(path.join(root, 'guide/index.html'), 'utf8').match(/주 (\d+)개 한도/);
  if (!hubLimit || Number(hubLimit[1]) !== limit) throw new Error(`guide/index.html에 적힌 판매 한도를 ${limit}개로 고쳐 주세요.`);
  for (const [file, parts] of Object.entries(regions(view))) {
    let html = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
    // 확인만 할 때는 페이지에 적힌 확인일을 유지하여 가격과 표의 차이만 비교합니다.
    const date = check ? (html.match(/<time datetime="(\d{4}-\d{2}-\d{2})" data-crystal-date>/)?.[1] || raw.today) : raw.today;
    for (const [name, content] of Object.entries(parts)) html = fill(html, name, content, file);
    html = html.replace(datePattern, `<time datetime="${date}" data-crystal-date>${koreanDate(date)}</time>`);
    if (file === files.plan) {
      // 검색 결과와 공유 미리보기에 보이는 설명도 현재 한도와 같아야 합니다.
      for (const meta of ['name="description"', 'property="og:description"']) {
        if (!new RegExp(`<meta ${meta} content="[^"]*주 ${limit}개`).test(html)) throw new Error(`${file}의 ${meta} 설명에 적힌 판매 한도를 ${limit}개로 고쳐 주세요.`);
      }
      if (!dataReference.test(html)) throw new Error(`${file}에 가격 자료 스크립트가 없습니다.`);
      html = html.replace(dataReference, '$1' + dataVersion);
    }
    outputs.set(file, html);
    dates.set(file, date);
  }
  // 가격 확인일이 바뀌면 사이트맵의 홈·두 결정석 페이지 날짜도 같은 날로 맞춥니다(본문 날짜와 사이트맵 날짜가 같아야 합니다).
  let sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').replace(/\r\n/g, '\n');
  for (const [file, route] of [[files.home, ''], [files.prices, 'guide/crystal-prices/'], [files.plan, 'guide/crystal-plan/']]) {
    const entry = new RegExp(`(<loc>https://maple-trackers\\.com/${route}</loc>\\s*<lastmod>)[^<]*`);
    if (!entry.test(sitemap)) throw new Error(`sitemap.xml에 ${route} 항목이 없습니다.`);
    sitemap = sitemap.replace(entry, (_, head) => head + dates.get(file));
  }
  outputs.set('sitemap.xml', sitemap);
  const stale = [];
  for (const [file, content] of outputs) {
    const full = path.join(root, file);
    const original = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    const current = original === null ? null : original.replace(/\r\n/g, '\n');
    if (current === content) continue;
    stale.push(file);
    // 원래 CRLF였던 파일은 CRLF로 되돌려 써서 줄바꿈만 바뀐 차이가 생기지 않게 합니다.
    if (!check) fs.writeFileSync(full, original?.includes('\r\n') ? content.replace(/\n/g, '\r\n') : content);
  }
  return { stale, view };
}

module.exports = { build, files, korean, share, examplePlan, upcomingNotice };

if (require.main === module) {
  const check = process.argv.includes('--check'), dump = process.argv.includes('--dump');
  build({ check, dump }).then(result => {
    if (dump) return console.log(JSON.stringify(result, null, 1));
    if (check && result.stale.length) {
      console.error('원본 가격과 다른 파일: ' + result.stale.join(', ') + '\nnode scripts/build-crystal-pages.cjs 를 실행해 다시 만드세요.');
      process.exitCode = 1;
      return;
    }
    console.log(check ? '결정석 가격 페이지가 장부·공식 자료와 일치합니다.' : (result.stale.length ? '다시 쓴 파일: ' + result.stale.join(', ') : '바뀐 내용이 없습니다.'));
    const notice = upcomingNotice(result.view.raw.upcoming);
    if (notice) console.warn(notice);
  }).catch(error => { console.error(error); process.exitCode = 1; });
}
