// 공개 문서 원본을 검사합니다. JavaScript 실행, 외부 요청, 개인 장부 접근이 없습니다.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const origin = 'https://maple-trackers.com';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
// /privacy.html은 Cloudflare가 /privacy로 옮기므로 대표 주소와 사이트맵은 옮겨진 뒤의 주소를 씁니다.
const routeOf = file => file === 'privacy.html' ? '/privacy' : '/' + file.replace(/index\.html$/, '');
const articlesWithAds = new Set([
  'guide/hunt-income/index.html', 'guide/boss-settlement/index.html', 'guide/profit-expense/index.html'
]);
const demoPaths = [
  '/guide/hunt-income/#compare-hunts', '/guide/boss-settlement/#try-settlement', '/guide/profit-expense/#try-calculator'
];

// 사이트맵에서 빠진 파일과 실제 문서가 없는 사이트맵 항목을 모두 찾습니다.
const files = ['index.html', 'privacy.html'];
for (const dir of ['about', 'api', 'guide', 'updates']) {
  for (const entry of fs.readdirSync(path.join(root, dir), {recursive:true})) {
    if (path.basename(entry) === 'index.html') files.push(dir + '/' + entry.split(path.sep).join('/'));
  }
}
assert(files.includes('guide/record-principles/index.html'), '계산·기록 기준 문서 누락');
// 지난 패치 안내는 주소와 링크를 남기되 검색에서는 뺍니다(noindex,follow, 사이트맵 제외).
const archived = new Set(files.filter(file => file.startsWith('updates/')));
assert.equal(archived.size, 3, '지난 패치 안내 3편');
const urls = Array.from(read('sitemap.xml').matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g), match => match[1]);
assert.deepEqual(urls.sort(), files.filter(file => !archived.has(file)).map(file => origin + routeOf(file)).sort(), '사이트맵 URL과 검색에 내보내는 공개 문서 경로');

function staticMarkup(file) {
  return read(file).replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1>/gi, '<$1$2></$1>');
}
const documents = new Map(files.map(file => [file, staticMarkup(file)]));

function containsDirectLink(html, base, href) {
  for (const match of html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>/gi)) {
    if (new URL(match[1].replaceAll('&amp;', '&'), base).href === origin + href) return true;
  }
  return false;
}

let links = 0;
for (const [file, html] of documents) {
  const base = new URL(routeOf(file), origin);
  assert.equal((html.match(/<h1\b/gi) || []).length, 1, file + '의 문서 제목');
  const canonical = Array.from(html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*>/gi));
  assert.equal(canonical.length, 1, file + ' 대표 URL 개수');
  assert.equal(canonical[0][0].match(/\bhref="([^"]+)"/i)?.[1], base.href, file + '의 대표 URL');
  if (archived.has(file)) {
    assert.match(html, /<meta name="robots" content="noindex,follow">/, file + ' 지난 안내는 검색 제외·링크 따라가기');
    // 지난 날짜를 앞으로 일어날 일처럼 쓰지 않고, 사이트 장애 공지와 미러·게시판 인용을 두지 않습니다.
    assert.doesNotMatch(html, /10월 1일부터 변경합니다|보상으로 추가됩니다|메소로 바뀝니다|이번 주부터 함께|입장 가능 시각은|넥슨 로그인을 다시 이용할 수 있습니다|namu\.moe|inven\.co\.kr/, file + ' 지난 안내의 시제·인용');
    // 지금은 닫힌 입력이나 바뀐 화면을 지금 쓰는 것처럼 안내하지 않습니다(12월 2일 점검에서 찾은 문장).
    assert.doesNotMatch(html, /두 탭은 현재 수기 입력|현재 이 사이트에서 자동 수집하지 않으며|9월 패치 지출 도우미|돋보기<\/a>에서 실제 구입비|부티크 기프트에 투입한 실제 비용과 결과물을 기록합니다\.|이번 판매 회차|이번 기수로|선택하세요\.<\/strong><p>이날 03:00/, file + ' 지난 안내의 지금 기준 안내');
  } else {
    assert.doesNotMatch(html, /<meta\b[^>]*name="(?:robots|googlebot)"[^>]*content="[^"]*\bnoindex\b/i, file + ' 공개 문서 검색 제외');
  }
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  assert(main, file + ' 정적 본문 영역');
  for (const tag of ['h2', 'p']) {
    const elements = main.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'));
    assert(Array.from(elements).some(match => /[가-힣]/.test(match[1].replace(/<[^>]+>/g, ''))), file + ' 정적 한글 본문 ' + tag);
  }
  assert.match(html, /<meta name="google-adsense-account" content="ca-pub-7107280230386162">/, file + ' 소유권 확인');
  assert.doesNotMatch(html, /<script\b[^>]*src="(?:https?:)?\/\/pagead2\.googlesyndication/i, file + ' 무조건 광고 로드 금지');

  for (const match of html.matchAll(/\b(?:href|src)="([^"<>]+)"/g)) {
    if (match[1].startsWith('data:')) continue;
    const url = new URL(match[1].replaceAll('&amp;', '&'), base);
    if (url.origin !== origin) continue;
    let target = decodeURIComponent(url.pathname).slice(1);
    if (!target || target.endsWith('/')) target += 'index.html';
    else if (target === 'privacy') target = 'privacy.html';
    const full = path.resolve(root, target);
    assert(full.startsWith(root + path.sep), '경로 이탈: ' + target);
    assert(fs.existsSync(full) && fs.statSync(full).isFile(), file + ' → 없는 링크/자산: ' + target);
    if (target.endsWith('.html')) {
      assert(documents.has(target), file + ' → 사이트맵에 없는 문서: ' + target);
      if (url.hash) {
        const id = decodeURIComponent(url.hash.slice(1));
        assert(documents.get(target).includes('id="' + id + '"'), file + ' → 없는 문서 위치: ' + target + url.hash);
      }
    }
    links++;
  }
  if (articlesWithAds.has(file)) {
    assert.match(main, /<article aria-label="계산 사례 본문">[\s\S]*<table\b/, file + ' 정적 계산 사례·표');
    assert.match(main, /가상/, file + ' 예제 표시');
    assert.match(html, /<script defer src="\.\.\/\.\.\/ads-config\.js[^"]*"><\/script>\s*<script defer src="\.\.\/\.\.\/assets\/site-ads\.js/);
    assert.equal((html.match(/\bdata-content-ad\b/g) || []).length, 1, file + ' 광고 영역 한 곳');
    assert.equal((html.match(/<ins\b[^>]*\badsbygoogle\b/g) || []).length, 1, file + ' 광고 단위 한 곳');
    assert(html.indexOf('data-content-ad') > html.lastIndexOf('</article>'), file + ' 광고는 본문 이후');
  } else {
    assert.doesNotMatch(html, /data-content-ad|ads-config\.js|assets\/site-ads\.js|class="adsbygoogle/, file + ' 광고 요청 금지');
  }
}
for (const file of articlesWithAds) assert(documents.has(file), '공개 계산 사례 누락: ' + file);
const home = documents.get('index.html');
const guideBlock = home.match(/<(section|nav)\b[^>]*\bid="home-public-guides"[^>]*>([\s\S]*?)<\/\1>/i)?.[2];
assert(guideBlock, '홈에 로그인 없이 읽는 계산 사례 안내가 있어야 합니다.');
for (const href of demoPaths) {
  assert(containsDirectLink(guideBlock, origin, href), '홈에서 계산 체험으로 바로 가는 링크: ' + href);
}
assert(containsDirectLink(documents.get('guide/index.html'), origin + '/guide/', demoPaths[0]), '가이드 색인의 재획 비교 체험 링크');

// 모든 공개 문서와 404 화면의 머리 메뉴·아래 링크는 한 생성기에서 나옵니다.
assert.deepEqual(require('./build-site-chrome.cjs').build({ check: true }).stale, [], '공개 페이지 머리 메뉴·아래 링크 통일(node scripts/build-site-chrome.cjs)');
for (const file of files.filter(file => file !== 'index.html')) {
  const html = documents.get(file), base = new URL(routeOf(file), origin);
  assert(containsDirectLink(html.match(/<header class="topbar">([\s\S]*?)<\/header>/)?.[1] || '', base, '/guide/crystal-prices/'), file + ' 머리 메뉴의 결정석 가격표');
  const footer = html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1] || '';
  assert(containsDirectLink(footer, base, '/guide/crystal-plan/'), file + ' 아래 링크의 주간 판매 계획');
  assert.match(footer, /<span>크로아\/얀보 제작 · NEXON의 비공식 서비스<\/span>/, file + ' 제작자 표기');
}
for (const [file, html] of documents) assert.doesNotMatch(html, /작성: 나만의 메계부|메계부 운영자 <a|class="article-meta">나만의 메계부 ·/, file + ' 작성자 표기 통일(작성·검토: 크로아/얀보)');
// 개인정보 문의와 계정 장부 삭제 요청은 공개 이슈가 아닌 메일로 받습니다(소개·개인정보 안내에 같은 주소).
const contacts = ['about/index.html', 'privacy.html'].map(file => documents.get(file).match(/href="mailto:([^"@\s]+@[^"\s]+)"/)?.[1]);
assert(contacts[0] && contacts[0] === contacts[1], '소개와 개인정보 안내의 비공개 문의 메일: ' + contacts.join(' / '));

// 본문에 보이는 수정일과 사이트맵 날짜가 같아야 합니다.
const lastmod = new Map(Array.from(read('sitemap.xml').matchAll(/<loc>\s*([^<]+?)\s*<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g), match => [match[1], match[2]]));
const visibleDate = html => {
  const iso = html.match(/<time datetime="(\d{4}-\d{2}-\d{2})"[^>]*>[^<]*수정<\/time>/)?.[1] || html.match(/<time datetime="(\d{4}-\d{2}-\d{2})" data-crystal-date>/)?.[1]
    || html.match(/(?:안내 정리|최종 수정) (?:<time datetime=")?(\d{4}-\d{2}-\d{2})/)?.[1];
  if (iso) return iso;
  const korean = html.match(/최종 수정 (\d{4})년 (\d{1,2})월 (\d{1,2})일/);
  return korean ? `${korean[1]}-${korean[2].padStart(2, '0')}-${korean[3].padStart(2, '0')}` : '';
};
// 검색에 내보내는 모든 문서(홈 포함)는 수정일을 보이고, 그 날짜가 사이트맵과 같아야 합니다. 빠진 문서가 있으면 실패합니다.
for (const file of files.filter(file => !archived.has(file))) {
  const date = visibleDate(documents.get(file));
  assert(date, file + ' 본문에 보이는 수정일');
  assert.equal(lastmod.get(origin + routeOf(file)), date, file + ' 본문 수정일과 사이트맵 날짜');
}

// 없는 주소는 메뉴가 있는 404 화면을 돌려줍니다. 어느 깊이의 주소에서 열려도 맞도록 절대 경로만 씁니다.
const notFound = staticMarkup('404.html');
assert.match(notFound, /<meta name="robots" content="noindex,follow">/, '404 화면 검색 제외');
assert.equal((notFound.match(/<h1\b/gi) || []).length, 1, '404 화면 제목');
for (const match of notFound.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  assert.match(match[1], /^\//, '404 화면의 절대 경로: ' + match[1]);
  let target = decodeURIComponent(new URL(match[1], origin).pathname).slice(1);
  if (!target || target.endsWith('/')) target += 'index.html';
  assert(fs.existsSync(path.join(root, target)), '404 화면 → 없는 링크/자산: ' + target);
}
assert(containsDirectLink(notFound, origin + '/a/b/c', '/guide/crystal-prices/'), '404 화면의 결정석 가격표 링크');
console.log(`공개 문서 ${files.length}개, 내부 링크·자산 ${links}개, 사이트맵·대표 URL·정적 본문·체험 진입·광고 분리 검사 통과.`);
