/* Navigation is deliberately independent from the ledger and its storage. */
(() => {
  'use strict';
  // Use the same map artwork and outline icons in the menus and tool finder.
  window.MapleTabIcon = function tabIcon(spec = {symbol: 'receipt'}) {
    if (spec.item) {
      const image = document.createElement('img');
      image.src = spec.item.startsWith('data:') ? spec.item : 'assets/' + spec.item;
      image.className = 'maple-tab-icon maple-tab-icon--item';
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      image.draggable = false;
      image.width = image.height = 26;
      return image;
    }
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.classList.add('ui-icon', 'maple-tab-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', 'assets/ui-icons.svg?v=20261111-icons-2#' + spec.symbol);
    svg.append(use);
    return svg;
  };
  const sidebar = document.getElementById('workspace-sidebar');
  const scrim = document.querySelector('.sidebar-scrim');
  const heading = document.getElementById('workspace-title');
  // 홈 제목은 index.html에 두 가지로 적혀 있고, 장부 기록 여부(html.ledger-has-records)에 따라 CSS가 하나만 보입니다.
  const homeTitle = heading ? heading.innerHTML : '';
  const mobile = matchMedia('(max-width: 900px)');
  let menuTrigger = null;
  let navigatingHistory = false;
  const background = () => [
    document.querySelector('.workspace-header'),
    document.querySelector('.workspace-main'),
    document.querySelector('.mobile-nav'),
    document.querySelector('.site-footer')
  ].filter(Boolean);
  const imageFallback = new URL('assets/image-unavailable.svg', document.baseURI).href;
  function showImageFallback(image) {
    if (!(image instanceof HTMLImageElement) || image.dataset.imageUnavailable || !image.getAttribute('src')) return;
    const local=window.resolveItemImage?.({name:image.alt});
    if(!image.dataset.localIconRetry && local && new URL(local,document.baseURI).href!==image.src){
      image.dataset.localIconRetry='true';
      image.src=local;
      return;
    }
    if(image.parentElement?.classList.contains('expense-item-art')){
      image.remove(); // Reveal the item's name badge when its original artwork is unavailable.
      return;
    }
    image.dataset.imageUnavailable = 'true';
    image.title = (image.alt ? image.alt + ': ' : '') + '원본 이미지를 불러올 수 없습니다.';
    image.src = imageFallback;
  }
  document.addEventListener('error', event => showImageFallback(event.target), true);

  function setMenu(open, restoreFocus = true) {
    const expanded = open && mobile.matches;
    sidebar.classList.toggle('is-open', expanded);
    document.body.classList.toggle('menu-open', expanded);
    scrim.hidden = !expanded;
    background().forEach(element => { element.inert = expanded; });
    document.querySelectorAll('[data-menu-toggle]').forEach(button => {
      button.setAttribute('aria-expanded', String(expanded));
    });
    if (expanded) sidebar.querySelector('.tab.active').focus();
    else if (restoreFocus && menuTrigger) menuTrigger.focus({preventScroll: true});
  }

  document.querySelectorAll('[data-menu-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      menuTrigger = button;
      setMenu(!sidebar.classList.contains('is-open'));
    });
  });
  document.querySelectorAll('[data-menu-close]').forEach(button => {
    button.addEventListener('click', () => setMenu(false));
  });
  mobile.addEventListener('change', () => setMenu(false, false));
  document.addEventListener('keydown', event => {
    if (!sidebar.classList.contains('is-open')) return;
    if (event.key === 'Escape') { event.preventDefault(); setMenu(false); }
    if (event.key !== 'Tab') return;
    const focusable = [...sidebar.querySelectorAll('a[href],button:not(:disabled)')];
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });

  function labelFields(root) {
    root.querySelectorAll('label:not([for])').forEach(label => {
      if (label.querySelector('input,select,textarea')) return;
      const control = label.nextElementSibling;
      if (control?.matches('input,select,textarea') && control.id) label.htmlFor = control.id;
    });
  }
  function enhanceActivePage() {
    const active = document.querySelector('.page.active');
    if (!active) return;
    labelFields(active);
    active.querySelectorAll('img').forEach(image => {
      if (image.complete && !image.naturalWidth) showImageFallback(image);
    });
    const list = active.querySelector('#charlist,#monthlyboss-list,#dailyboss-list');
    if (list && !list.children.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state boss-empty-state';
      const text = document.createElement('p');
      text.textContent = '보스를 기록할 캐릭터를 등록해 주세요.';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '캐릭터 등록';
      button.onclick = () => openPage('character');
      empty.append(text, button);
      list.appendChild(empty);
    }
  }
  function updatePage(page, initial = false) {
    const selected = document.querySelector('.tab[data-page="' + page + '"]');
    if (!selected) return;
    if (page === 'home' && homeTitle) heading.innerHTML = homeTitle;
    else heading.textContent = selected.textContent.trim();
    // 첫 화면은 검색 결과와 탭에서 서비스가 무엇인지 드러나게 합니다.
    document.title = page === 'home' ? '나만의 메계부 | 메이플 재획·보스 수익 기록장' : heading.textContent + ' | 나만의 메계부';
    document.querySelectorAll('[data-page],[data-mobile-page]').forEach(button => {
      const active = (button.dataset.page || button.dataset.mobilePage) === page;
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    enhanceActivePage();
    setMenu(false, false);
    if (!initial) {
      heading.focus({preventScroll: true});
      if (!navigatingHistory) {
        const url = new URL(location.href);
        if (url.searchParams.get('page') !== page) {
          url.searchParams.set('page', page);
          history.pushState(null, '', url);
        }
      }
    }
  }
  document.addEventListener('workspace:page', event => updatePage(event.detail.page));
  document.addEventListener('workspace:render', enhanceActivePage);
  document.querySelectorAll('[data-mobile-page]').forEach(button => {
    button.addEventListener('click', () => openPage(button.dataset.mobilePage));
  });
  document.querySelector('.workspace-brand').addEventListener('click', event => {
    event.preventDefault(); openPage('home');
  });
  window.addEventListener('popstate', () => {
    const requested = new URL(location.href).searchParams.get('page');
    const page = document.getElementById('page-' + requested) ? requested : 'home';
    navigatingHistory = true;
    try { openPage(page); } finally { navigatingHistory = false; }
  });
  document.getElementById('workspace-backup').addEventListener('click', () => {
    document.getElementById('btn-export').click();
  });
  labelFields(document);
  updatePage(document.querySelector('.page.active')?.id.replace('page-', '') || 'home', true);
})();
