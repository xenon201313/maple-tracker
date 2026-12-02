// 공개 페이지(소개·API 연동·가이드·패치 안내·개인정보·404)의 머리 메뉴와 아래 링크를 한 가지로 맞춥니다.
// 메뉴를 바꿀 때는 아래 menu·links만 고치고 이 스크립트를 실행합니다. 페이지마다 손으로 고치지 않습니다.
//
//   node scripts/build-site-chrome.cjs          머리 메뉴·아래 링크 다시 쓰기
//   node scripts/build-site-chrome.cjs --check  다른 형태가 남은 페이지가 있으면 실패
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
// [주소(사이트 첫 화면 기준), 이름]
const menu = [['', '기록장'], ['guide/crystal-prices/', '결정석 가격표'], ['guide/', '사용 가이드'], ['about/', '사이트 소개'], ['api/', 'API 연동']];
const links = [['guide/', '사용 가이드'], ['guide/crystal-prices/', '결정석 가격표'], ['guide/crystal-plan/', '주간 판매 계획'], ['about/', '사이트 소개·문의'], ['privacy.html', '개인정보·쿠키 안내'], ['', '기록장']];
const author = '크로아/얀보 제작 · NEXON의 비공식 서비스';

// 배포 규칙(scripts/prepare-worker-web.mjs)이 공개하는 문서와 같은 목록입니다.
function pages() {
  const list = ['404.html', 'privacy.html'];
  for (const dir of ['about', 'api', 'guide', 'updates']) {
    for (const entry of fs.readdirSync(path.join(root, dir), { recursive: true })) {
      if (path.basename(entry) === 'index.html') list.push(dir + '/' + entry.split(path.sep).join('/'));
    }
  }
  return list.sort();
}

// 404 화면은 없는 주소 어디에서나 열리므로 절대 경로를 씁니다. 나머지는 Android 앱 묶음에서도 열리도록 상대 경로입니다.
function prefix(file) {
  if (file === '404.html') return '/';
  return '../'.repeat(file.split('/').length - 1);
}

function chrome(file) {
  const base = prefix(file);
  const href = target => base + target || './';
  const current = file.replace(/index\.html$/, '');
  const nav = menu.map(([target, name]) => `<a href="${href(target)}"${target && target === current ? ' aria-current="page"' : ''}>${name}</a>`).join('');
  return {
    header: [
      '<header class="topbar">',
      `  <a class="brand" href="${href('')}"><img src="${base}assets/icon.png?v=20260908" alt="">나만의 메계부</a>`,
      `  <nav class="nav" aria-label="주요 페이지">${nav}</nav>`,
      '</header>'
    ],
    footer: [`<footer>${links.map(([target, name]) => `<a href="${href(target)}">${name}</a>`).join('')}<span>${author}</span></footer>`]
  };
}

function swap(html, pattern, lines, name, file) {
  const found = html.match(new RegExp(pattern.source, 'gm')) || [];
  if (found.length !== 1) throw new Error(`${file}에서 ${name}을 하나만 찾아야 합니다(찾은 개수 ${found.length}).`);
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  return html.replace(pattern, (_, indent) => lines.map(line => indent + line).join(eol));
}

function build({ check = false } = {}) {
  const stale = [];
  for (const file of pages()) {
    const full = path.join(root, file);
    const html = fs.readFileSync(full, 'utf8');
    const parts = chrome(file);
    let next = swap(html, /^([ \t]*)<header class="topbar">[\s\S]*?<\/header>/m, parts.header, '머리 메뉴', file);
    next = swap(next, /^([ \t]*)<footer>[\s\S]*?<\/footer>/m, parts.footer, '아래 링크', file);
    if (next === html) continue;
    stale.push(file);
    if (!check) fs.writeFileSync(full, next);
  }
  return { stale, pages: pages() };
}

module.exports = { build, menu, links, author, prefix };

if (require.main === module) {
  const check = process.argv.includes('--check');
  const { stale } = build({ check });
  if (check && stale.length) {
    console.error('머리 메뉴·아래 링크가 다른 페이지: ' + stale.join(', ') + '\nnode scripts/build-site-chrome.cjs 를 실행해 맞추세요.');
    process.exitCode = 1;
  } else {
    console.log(check ? '공개 페이지 머리 메뉴·아래 링크 일치' : (stale.length ? '다시 쓴 페이지: ' + stale.join(', ') : '바꿀 페이지 없음'));
  }
}
