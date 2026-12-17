/* 실행: node scripts/test-december-profit.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const start = Date.parse('2026-12-17T09:00:00+09:00');
const end = Date.parse('2027-01-21T00:00:00+09:00');
const royalEnd = Date.parse('2027-01-22T00:00:00+09:00');
function loadCatalog(time) {
  class TestDate extends Date {
    static now() { return time; }
  }
  const sandbox = vm.createContext({Date: TestDate});
  for (const name of ['november-profit', 'december-profit', 'october-profit', 'october-profit-ui']) {
    const file = path.join(root, 'assets', name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, {filename: file});
  }
  return sandbox;
}
const {MapleOctoberProfit: products, MapleDecemberProfit: december, MapleOctoberProfitUI: ui} = loadCatalog(start);

// 1. 블루 아카이브 컬렉션 Vol.2: 공식 가격·판매 기간(12/17 점검 후 ~ 1/20 23:59)·확률 합계.
for (const [id, resultCount, cashPrice] of [['ba_coordi_v2', 10, 9900], ['ba_goods_v2', 46, 3300]]) {
  const product = products.catalog(id);
  assert.equal(product.outputs.length, resultCount);
  assert.equal(product.costs[0].officialPrice, cashPrice);
  assert.equal(product.costs[0].officialCurrency, '넥슨캐시');
  assert.equal(products.isActive(id, start - 1), false);
  assert.equal(products.isActive(id, start), true);
  assert.equal(products.isActive(id, end - 1), true);
  assert.equal(products.isActive(id, end), false);
  assert.equal(products.canPurchase(id, '2026-12-16'), false);
  assert.equal(products.canPurchase(id, '2026-12-17'), true);
  assert.equal(products.canPurchase(id, '2027-01-20'), true);
  assert.equal(products.canPurchase(id, '2027-01-21'), false);
  const probability = product.outputs.reduce((sum, item) => sum + parseFloat(item.note), 0);
  assert.ok(Math.abs(probability - 100) < 0.001, id + ' 공식 표기 소수점 반올림');
  const archived = loadCatalog(end).MapleOctoberProfitUI;
  assert.equal(archived.available(id), false);
  assert.equal(archived.normalizeContext(ui.context(id)).catalog, id);
  assert.ok(archived.allItems().some(item => item.id === product.outputs[0].id), '판매 종료 뒤에도 과거 기록의 품목을 찾음');
}
// Vol.1은 같은 날까지 판매하므로 그대로 고를 수 있습니다.
assert.equal(products.isActive('ba_coordi_v1', start), true);
assert.equal(new Set(products.catalogs.map(c => c.id)).size, products.catalogs.length, '상품 id 중복 없음');

// 2. 로얄스타일: 12/17 점검 전에는 163기, 점검 후에는 164기, 1/21 목록 종료 뒤에는 라벨 등급별 기록이 기본입니다.
assert.equal(loadCatalog(start - 1).MapleOctoberProfitUI.state.royalSeries, '163');
assert.equal(ui.state.royalSeries, '164');
assert.equal(loadCatalog(royalEnd - 1).MapleOctoberProfitUI.state.royalSeries, '164');
assert.equal(loadCatalog(royalEnd).MapleOctoberProfitUI.state.royalSeries, 'legacy');
assert.equal(loadCatalog(Date.parse('2026-11-19T09:59:00+09:00')).MapleOctoberProfitUI.state.royalSeries, '162');
assert.deepEqual([...ui.royalBoundaries], [Date.parse('2026-11-19T10:00:00+09:00'), start, Date.parse('2026-12-18T00:00:00+09:00'), royalEnd]);
assert.equal(december.royal.outputs.length, 35);
const groups = new Map();
for (const item of december.royal.outputs) {
  const group = item.id.replace(/_[mf]$/, '');
  if (groups.has(group)) assert.equal(groups.get(group), item.note, group + ' 성별 대체 확률');
  groups.set(group, item.note);
}
assert.equal(groups.size, 28);
assert.ok(Math.abs([...groups.values()].reduce((sum, pct) => sum + parseFloat(pct), 0) - 100) < 0.001, '164기 공식 확률 합계');
for (const series of ['162', '163', '164', 'legacy']) {
  ui.state.royalSeries = series;
  const stored = JSON.parse(JSON.stringify(ui.context('royal')));
  assert.equal(ui.normalizeContext(stored).royalSeries, series);
  assert.equal(loadCatalog(royalEnd).MapleOctoberProfitUI.normalizeContext(stored).royalSeries, series, series + ' 기록은 목록 종료 뒤에도 같은 기수로 열림');
}
assert.equal(ui.normalizeContext({version: 1, catalog: 'royal', royalSeries: '999'}).royalSeries, 'legacy');
ui.state.royalSeries = '164';
assert.equal(ui.royalOutputs([]).length, 35);
assert.ok(ui.royalOutputs([]).every(item => item.tradeNote.endsWith('로얄스타일 164기')));
ui.state.royalSeries = '163';
assert.equal(ui.royalOutputs([]).length, 40, '163기 남은 결과의 판매 정산');
// 목록 종료 이후 날짜에는 새 쿠폰 구입비를 받지 않습니다.
ui.state.royalSeries = '164';
const cost = {costs: [{id: 'royal_style', count: 1}]};
assert.equal(ui.validation('royal', '2027-01-21', cost, null, start), '');
assert.match(ui.validation('royal', '2027-01-22', cost, null, start), /164기 목록 종료 이후/);
assert.match(ui.validation('royal', '2026-12-16', cost, null, start), /2026-12-17부터/);
// 화면: 시작한 기수만 고를 수 있고, 새 기수가 먼저 나옵니다.
const helpers = {esc: text => String(text), profitDateBlock: () => '', profitCostRowsHtml: () => '', profitOutputRowsHtml: rows => '[' + rows.length + ']', royalCosts: [], royalLegacyOutputs: []};
const formNow = ui.form('royal', helpers);
assert.ok(formNow.indexOf('value="164" selected') > 0 && formNow.indexOf('value="164"') < formNow.indexOf('value="163"'), '164기가 먼저, 선택됨');
assert.match(formNow, /164기 · 쿠폰 1개 2,200캐시\. 홀리데이 눈꽃 축제 목록은 2027년 1월 21일 점검 전까지/);
assert.match(formNow, /news\/update\/818" target="_blank" rel="noopener noreferrer">164기 공식 상품 안내/);
const before = loadCatalog(start - 1).MapleOctoberProfitUI.form('royal', helpers);
assert.doesNotMatch(before, /value="164"/, '점검 전에는 164기를 고를 수 없음');

// 3. 아이콘: 컬렉션은 공식 공지에서 자른 그림, 로얄은 전용 아이콘 13개와 쿠폰 그림.
const items = december.catalogs.flatMap(c => c.costs.concat(c.outputs)).concat(december.royal.outputs);
assert.equal(new Set(items.map(item => item.id)).size, 10 + 46 + 2 + 35);
for (const item of items) {
  const png = fs.readFileSync(path.join(root, item.img));
  assert.ok(png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')), item.name + ' PNG');
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0, item.name + ' 이미지 크기');
}
const sources = JSON.parse(fs.readFileSync(path.join(root, 'assets/profit/december2026/sources.json'), 'utf8'));
const dedicated = december.royal.outputs.filter(item => item.img.includes('december2026/'));
assert.deepEqual(Array.from(dedicated, item => item.id).sort(), Object.keys(sources.kmsItemIds).sort(), '전용 아이콘과 출처 기록 일치');
assert.ok(december.royal.outputs.filter(item => !item.img.includes('december2026/')).every(item => item.img === 'assets/profit/royal-style.png'));
console.log('12월 손익: 컬렉션 Vol.2 판매 경계·공식 확률, 로얄 162→163→164→라벨별 전환·기록 복원·구입비 날짜, 아이콘 ' + items.length + '개 검증 통과');
