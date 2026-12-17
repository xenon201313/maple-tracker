(function (root) {
  'use strict';

  // 금액은 메소 단위입니다. 장부 저장은 기존 지출 입력 화면에서만 수행합니다.
  const effectiveDate = '2026-09-17';
  const source = 'https://maplestory.nexon.com/news/update/813';
  const modes = [
    {id:'winter_meso_shop',name:'겨울 메소샵 구매',shop:true,startsOn:'2026-12-17',endsOn:'2027-02-17',help:'‘사막에 눈이 내리면’ 이벤트 메소샵입니다. 12월 17일 점검 후부터 2027년 2월 17일 오후 11시 59분까지 구매할 수 있습니다. 실제 구매 수량만 입력하세요. 구매 한도는 품목마다 월드 또는 메이플ID 기준입니다.',items:[
      {id:'plasma_heart',name:'플라즈마 하트',meso:'1500000000',limit:5,scope:'메이플ID'},
      {id:'pulse_ring',name:'어센던트 펄스 링',meso:'300000000',limit:5,scope:'메이플ID'},
      {id:'karma_chaos',name:'카르마 놀라운 긍정의 혼돈 주문서 100%',meso:'45000000',limit:100,scope:'월드'},
      {id:'pet_transfer',name:'펫장비 능력치 이전 주문서',meso:'100000000',limit:5,scope:'월드'},
      {id:'damage_skin',name:'데미지 스킨 추출권',meso:'100000000',limit:1,scope:'월드'},
      {id:'ear_sensor',name:'안드로이드 이어센서 클립',meso:'600000000',limit:1,scope:'월드'},
      {id:'android_skin_soft',name:'뽀송 꽃잎 스킨 안드로이드 변경권',meso:'800000000',limit:1,scope:'월드'},
      {id:'android_skin_rosy',name:'홍조 꽃잎 스킨 안드로이드 변경권',meso:'800000000',limit:1,scope:'월드'},
      {id:'bag',name:'가방/지갑 선택권',meso:'15000000',limit:10,scope:'메이플ID'},
      {id:'advanced_bag',name:'고급 가방 선택권',meso:'80000000',limit:10,scope:'메이플ID'},
      {id:'skin_care',name:'피부 스킨케어 쿠폰 선택권',meso:'500000000',limit:8,scope:'월드'},
      {id:'skin_on_the_red',name:'온 더 레드 데미지 스킨',meso:'100000000',limit:3,scope:'월드'},
      {id:'skin_aurora',name:'오로라 데미지 스킨 (유닛)',meso:'100000000',limit:3,scope:'월드'},
      {id:'skin_cotton_candy',name:'솜사탕 데미지 스킨 (유닛)',meso:'100000000',limit:3,scope:'월드'},
      {id:'skin_latte',name:'라떼 데미지 스킨',meso:'100000000',limit:3,scope:'월드'},
      {id:'cool_hat',name:'시원한 모자 선택권',meso:'100000000',limit:4,scope:'월드'},
      {id:'latte_hat',name:'라떼 모자 선택권',meso:'100000000',limit:3,scope:'월드'},
      {id:'rudolph_hat',name:'부끄부끄 루돌프 모자 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'rudolph_hoodie',name:'루돌프 후디 선택권',meso:'100000000',limit:3,scope:'월드'},
      {id:'snowman_coat',name:'하트 눈사람 퍼코트 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'snowman_hat',name:'빨간 눈사람 모자 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'snowman_set',name:'눈사람 세트 교환권',meso:'300000000',limit:3,scope:'월드'},
      {id:'nadoroid_sensor',name:'나도로이드 이어센서 선택권',meso:'500000000',limit:4,scope:'월드'},
      {id:'school_headband',name:'새내기의 스쿨룩 머리띠 교환권',meso:'1500000000',limit:1,scope:'월드'},
      {id:'ride_aurora',name:'오로라 보석 라이딩 (영구) 교환권',meso:'500000000',limit:3,scope:'월드'},
      {id:'ride_rudolph',name:'루돌프 썰매 라이딩 (영구) 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'ride_santa',name:'메이플 월드의 산타 라이딩 교환권 (영구)',meso:'100000000',limit:3,scope:'월드'},
      {id:'ride_polar_bear',name:'북극곰 라이딩 (영구) 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'ride_fish_bread',name:'붕어빵 라이딩 (영구) 교환권',meso:'100000000',limit:3,scope:'월드'},
      {id:'chair_penguin_choir',name:'펭돌이 합창단',meso:'100000000',limit:3,scope:'월드'},
      {id:'chair_snowball',name:'눈 내리는 스노우볼 의자',meso:'100000000',limit:3,scope:'월드'},
      {id:'chair_christmas_tree',name:'크리스마스 트리',meso:'500000000',limit:3,scope:'월드'},
      {id:'chair_christmas',name:'두근두근 크리스마스 의자',meso:'100000000',limit:3,scope:'월드'},
      {id:'chair_hibernation',name:'동면',meso:'100000000',limit:3,scope:'월드'},
      {id:'chair_cocoa',name:'양이랑 코코아 한 잔 의자',meso:'100000000',limit:3,scope:'월드'},
      {id:'emoticon_pink_bean',name:'산타 핑크빈 채팅 이모티콘',meso:'300000000',limit:1,scope:'월드'},
      {id:'emoticon_meirin',name:'메이린 채팅 이모티콘',meso:'300000000',limit:1,scope:'월드'}
    ]},
    {id:'authentic_spectrum',name:'어센틱 스펙트럼 강화',startsOn:'2026-12-17',help:'프라임 어센틱심볼 전용 강화입니다. 강화 1회마다 1,000만 메소와 어센틱코어 : 울티마 폴리스 10개를 씁니다. 성공·유지·실패와 관계없이 실제로 강화한 횟수를 입력하세요. 어센틱코어를 메소로 샀다면 그 구입비는 따로 기록합니다.',items:[
      {id:'enhance',name:'강화 1회',meso:'10000000'}
    ]},
    {id:'challengers_artifact_shop',name:'챌린저스 아티팩트 메소샵',shop:true,startsOn:'2026-12-17',endsOn:'2027-03-17',help:'챌린저스 월드 시즌 5의 아티팩트 메소샵입니다. 도전자의 공훈 교환권은 메이플ID당 한 주에 10개까지 살 수 있고, 구매 횟수는 매주 목요일 0시에 초기화됩니다. 한 주에 산 수량씩 나눠 기록하세요.',items:[
      {id:'merit_ticket',name:'도전자의 공훈 교환권',meso:'10000000',limit:10,scope:'메이플ID·한 주'}
    ]},
    {id:'sora_meso_shop',name:'소라의 메소샵 구매',shop:true,startsOn:'2026-11-19',endsOn:'2026-12-16',help:'11월 19일 점검 후부터 12월 16일 오후 11시 59분까지 구매할 수 있습니다. 실제 구매 수량을 입력하세요.',items:[
      {id:'vip_exp',name:'VIP 버프 (경험치)',meso:'500000'},
      {id:'vip_stats',name:'VIP 버프 (능력치)',meso:'500000'},
      {id:'karma_chaos',name:'카르마 놀라운 긍정의 혼돈 주문서 100%',meso:'45000000',limit:100,scope:'월드'},
      {id:'pet_transfer',name:'펫장비 능력치 이전 주문서',meso:'100000000',limit:5,scope:'월드'},
      {id:'damage_skin',name:'데미지 스킨 추출권',meso:'100000000',limit:1,scope:'월드'},
      {id:'ear_sensor',name:'안드로이드 이어센서 클립',meso:'600000000',limit:1,scope:'월드'},
      {id:'android_skin_soft',name:'뽀송 꽃잎 스킨 안드로이드 변경권',meso:'800000000',limit:1,scope:'월드'},
      {id:'android_skin_rosy',name:'홍조 꽃잎 스킨 안드로이드 변경권',meso:'800000000',limit:1,scope:'월드'},
      {id:'bag',name:'가방/지갑 선택권',meso:'15000000',limit:10,scope:'메이플ID'},
      {id:'advanced_bag',name:'고급 가방 선택권',meso:'80000000',limit:10,scope:'메이플ID'}
    ]},
    {id:'november_meso_scroll',name:'가디언 엔젤 링·아스트라 주문서',startsOn:'2026-11-19',help:'강화 화면에서 메소를 내고 사용한 횟수를 입력하세요.',items:[
      {id:'guardian_ring',name:'가디언 엔젤 링 세트 변환 주문서 100%',meso:'10000000'},
      {id:'astra_aegis',name:'아스트라 이지스 전용 공격력 주문서 100%',meso:'500000000'},
      {id:'astra_shield',name:'아스트라 실드 전용 마력 주문서 100%',meso:'500000000'},
      {id:'astra_vane',name:'아스트라 베인 실드 전용 공격력 주문서 100%',meso:'500000000'},
      {id:'astra_blade',name:'아스트라 블레이드 전용 공격력 주문서 100%',meso:'1000000000'}
    ]},
    {id:'advanced_ability',name:'어빌리티 고급 재설정',help:'레전드리 어빌리티의 고급 재설정 비용입니다. 3개 동시 변경 1번은 3회로 입력하세요. 명성치는 메소 지출에 합산하지 않습니다.',items:[
      {id:'lock0',name:'잠금 0개',meso:'2000000',fame:20000},
      {id:'lock1',name:'잠금 1개',meso:'6000000',fame:30000},
      {id:'lock2',name:'잠금 2개',meso:'15000000',fame:40000}
    ]},
    {id:'meso_scroll',name:'메소 주문서 · 리턴',help:'메소 탭에서 실제로 사용한 주문서만 기록하세요. 리턴을 함께 썼다면 주문서와 리턴 비용을 각각 기록합니다. 주문의 흔적 할인은 적용되지 않습니다. 이벤트로 받은 무료 주문서는 제외하세요.',items:[
      {id:'premium_acc_attack',name:'프리미엄 악세서리 공격력 주문서 100%',meso:'60000000'},
      {id:'premium_acc_magic',name:'프리미엄 악세서리 마력 주문서 100%',meso:'60000000'},
      {id:'ear_str',name:'귀 장식 공격력(힘) 주문서 10%',meso:'100000000'},
      {id:'ear_dex',name:'귀 장식 공격력(민첩) 주문서 10%',meso:'100000000'},
      {id:'ear_luk',name:'귀 장식 공격력(운) 주문서 10%',meso:'100000000'},
      {id:'ear_int',name:'귀 장식 지력 주문서 10%',meso:'100000000'},
      {id:'magical_one_attack',name:'매지컬 한손무기 공격력 주문서 100%',meso:'60000000'},
      {id:'magical_one_magic',name:'매지컬 한손무기 마력 주문서 100%',meso:'60000000'},
      {id:'magical_two_attack',name:'매지컬 두손무기 공격력 주문서 100%',meso:'60000000'},
      {id:'pet_attack',name:'펫장비 공격력 주문서 100%',meso:'30000000'},
      {id:'pet_magic',name:'펫장비 마력 주문서 100%',meso:'30000000'},
      {id:'premium_pet_attack',name:'프리미엄 펫장비 공격력 주문서 100%',meso:'60000000'},
      {id:'premium_pet_magic',name:'프리미엄 펫장비 마력 주문서 100%',meso:'60000000'},
      {id:'positive60',name:'놀라운 긍정의 혼돈 주문서 60%',meso:'500000'},
      {id:'positive100',name:'놀라운 긍정의 혼돈 주문서 100%',meso:'300000000'},
      {id:'pet_innocence',name:'펫장비 이노센트 주문서 100%',meso:'1000000000'},
      {id:'pet_clean_slate',name:'펫장비 순백의 주문서 100%',meso:'60000000'},
      {id:'return',name:'리턴 스크롤',meso:'400000000'},
      {id:'pet_return',name:'펫장비 리턴 스크롤',meso:'500000000'}
    ]},
    {id:'soul_amplification',name:'소울 증폭',help:'성공·실패를 모두 포함한 실제 시도 횟수입니다. 목표 단계별로 나눠 기록하세요. 소울 에테르는 실제로 구매한 경우에만 별도 지출로 기록합니다.',items:[
      {id:'stage1',name:'1단계로 증폭',meso:'500000000'},
      {id:'stage2',name:'2단계로 증폭',meso:'1000000000'},
      {id:'stage3',name:'3단계로 증폭',meso:'1750000000'},
      {id:'stage4',name:'4단계로 증폭',meso:'2750000000'}
    ]},
    {id:'soul_potential',name:'소울 잠재능력 재설정',help:'재설정 전 등급의 비용입니다. 도중에 등급이 올랐다면 등급별 실제 횟수를 나눠 기록하세요. API에서 이미 확정한 동일 지출은 다시 저장하지 마세요.',items:[
      {id:'rare',name:'레어',meso:'20000000'},
      {id:'epic',name:'에픽',meso:'40000000'},
      {id:'unique',name:'유니크',meso:'65000000'},
      {id:'legendary',name:'레전드리',meso:'88000000'}
    ]},
    {id:'soul_ether',name:'소울 에테르 구매',manual:true,help:'시세가 정해져 있지 않습니다. 실제 구매 단가와 수량을 입력하세요. 보스로 획득하거나 선물받은 에테르는 구매 지출로 기록하지 않습니다.',items:[
      {id:'ether1',name:'1단계 소울 에테르'},
      {id:'ether2',name:'2단계 소울 에테르'},
      {id:'ether3',name:'3단계 소울 에테르'},
      {id:'ether4',name:'4단계 소울 에테르'}
    ]},
    {id:'september_meso_shop',name:'아르고 메소샵 구매',endsOn:'2026-11-18',manual:true,help:'아르고 호의 방문객 이벤트 메소샵입니다. 운영 기간은 9/17 점검 후~11/18 23:59입니다. 실제 구매 단가를 직접 입력합니다. 품목은 아래 지출 메모에 남겨 주세요.',items:[
      {id:'purchase',name:'메소샵에서 실제 구매한 품목'}
    ]},
    {id:'arcane_symbol',name:'아케인심볼 강화',manual:true,legacy:true,help:'9/17 패치에서 모든 지역의 강화 비용이 30% 감소했습니다. 실제 강화창에 표시된 비용을 입력하세요. 이미 인하된 금액에서 30%를 다시 빼지 않습니다. 단계별 비용이 다르면 각각 기록하세요.',items:[
      {id:'enhance',name:'실제 아케인심볼 강화 비용'}
    ]}
  ];
  const categories = modes.map(mode => ({id:mode.id,name:mode.name}));
  const format = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const modeById = id => modes.find(mode => mode.id === id);
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
  }
  function validateRecordDate(category, date) {
    const mode = modeById(category);
    if (!mode) return '';
    if (!validDate(date)) return '지출 날짜를 YYYY-MM-DD 형식으로 입력하세요.';
    const start = mode.startsOn || effectiveDate;
    if (!mode.legacy && date < start) return mode.name + ' 지출은 ' + start + ' 점검 후 사용분부터 기록할 수 있습니다.';
    if (mode.endsOn && date > mode.endsOn) return mode.name + ' 날짜는 운영 기간인 ' + start + '~' + mode.endsOn + ' 안에서 선택하세요.';
    return '';
  }
  // 기록 날짜에 운영 중인 이벤트 메소샵을 먼저 고릅니다. 없으면 상시 항목(어빌리티 고급 재설정)입니다.
  function defaultMode(date) {
    const shop = modes.find(mode => mode.shop && mode.id !== 'challengers_artifact_shop' && date >= mode.startsOn && date <= mode.endsOn);
    return shop ? shop.id : 'advanced_ability';
  }
  function quote(category, itemId, rawCount, rawUnit) {
    const mode = modeById(category);
    const item = mode && mode.items.find(candidate => candidate.id === itemId);
    if (!item) return {ok:false,error:'지출 종류와 세부 항목을 선택하세요.'};
    const count = String(rawCount || '').trim();
    if (!/^[1-9]\d{0,6}$/.test(count) || BigInt(count) > 1000000n) return {ok:false,error:'실제 횟수·수량을 1~1,000,000의 정수로 입력하세요.'};
    if (item.limit && Number(count) > item.limit) return {ok:false,error:item.name + '은(는) ' + item.scope + '당 ' + item.limit + '개까지 구매할 수 있습니다.'};
    const unit = mode.manual ? String(rawUnit || '').trim().replace(/,/g,'') : item.meso;
    if (!/^[1-9]\d*$/.test(unit || '')) return {ok:false,error:'실제로 지출한 1회 비용 또는 구매 단가를 입력하세요. 무료로 받은 항목은 제외하세요.'};
    const amount = (BigInt(unit) * BigInt(count)).toString();
    const detail = mode.name + ' · ' + item.name + ' · ' + format(unit) + '메소 × ' + format(count) + (mode.shop ? '개' : mode.manual ? '개/회' : '회');
    return {ok:true,category,amount,unit,count,detail,fame:item.fame ? (BigInt(item.fame) * BigInt(count)).toString() : ''};
  }
  function mount(options) {
    const host = document.getElementById('september-expense-helper');
    if (!host || host.dataset.initialized) return;
    host.dataset.initialized = 'true';
    host.innerHTML = '<summary>메소샵 구매·강화 비용 계산</summary>' +
      '<div class="september-expense-body"><p class="muted">품목과 수량을 선택하고 계산 금액을 채운 뒤 지출을 저장하세요. <a href="'+source+'" target="_blank" rel="noopener noreferrer">9월 강화 비용 출처</a> · <a href="https://maplestory.nexon.com/News/Event/1433" target="_blank" rel="noopener noreferrer">겨울 메소샵 공식 가격표</a></p>' +
      '<div class="september-expense-grid"><label>지출 종류<select id="september-expense-mode"></select></label>' +
      '<label>세부 항목<select id="september-expense-item"></select></label>' +
      '<label>실제 횟수 · 수량<input id="september-expense-count" type="text" inputmode="numeric" autocomplete="off" value="1"></label>' +
      '<label id="september-expense-unit-label" hidden>실제 1회 비용 · 구매 단가 (메소)<input id="september-expense-unit" type="text" inputmode="numeric" autocomplete="off" placeholder="실제 지불한 단가"></label></div>' +
      '<p id="september-expense-help" class="muted"></p><p id="september-expense-unit-note" class="muted"></p><div id="september-expense-result" class="september-expense-result" role="status" aria-live="polite"></div>' +
      '<p id="september-expense-date-note" class="muted"></p><button id="september-expense-fill" type="button">계산 금액 채우기</button><p id="september-expense-fill-note" class="muted" role="status" aria-live="polite"></p></div>';
    const get = id => host.querySelector('#september-expense-' + id);
    const modeInput = get('mode'), itemInput = get('item'), countInput = get('count'), unitInput = get('unit');
    const dateInput = document.getElementById('expense-date');
    const categoryInput = document.getElementById('expense-category');
    const amountInput = document.getElementById('expense-amount');
    const memoInput = document.getElementById('expense-memo');
    modeInput.innerHTML = modes.map(mode => '<option value="'+mode.id+'">'+mode.name+'</option>').join('');
    let previousFill;
    function selectedDate() { return options.normalizeDate(dateInput.value); }
    function refreshDateNote() {
      const date = selectedDate();
      // 저장 직전의 기존 폼과 같은 방식으로 날짜를 해석합니다.
      const mode = modeById(modeInput.value);
      const warning = validateRecordDate(mode.id,date) || (date > options.today() ? '미래 날짜입니다. 실제 지출일에 저장하세요.' : '');
      get('date-note').textContent = warning || '기록 날짜 ' + date + (date === (mode.startsOn || effectiveDate) && !mode.legacy ? ' · 점검 후 사용분부터 기록하세요.' : '');
    }
    function refreshQuote() {
      const result = quote(modeInput.value,itemInput.value,countInput.value,unitInput.value);
      if(categoryInput.value==='soul_potential') amountInput.value='';
      const item = modeById(modeInput.value).items.find(entry => entry.id === itemInput.value);
      const limit = modeById(modeInput.value).shop ? (item.limit ? item.scope + '당 ' + item.limit + '개까지' : '구매 수량 제한 없음') : '';
      get('unit-note').textContent = [result.ok ? result.detail : '',limit].filter(Boolean).join(' · ');
      get('result').textContent = result.ok ? '계산 금액 ' + format(result.amount) + ' 메소' + (result.fame ? ' · 명성치 ' + format(result.fame) + ' 별도 소모' : '') : result.error;
      get('fill').disabled = !result.ok;
      get('fill-note').textContent = '';
      refreshDateNote();
    }
    function refreshMode() {
      const mode = modeById(modeInput.value);
      itemInput.innerHTML = mode.items.map(item => '<option value="'+item.id+'">'+item.name+(item.meso ? ' · '+format(item.meso)+' 메소' : '')+'</option>').join('');
      get('unit-label').hidden = !mode.manual;
      unitInput.value = '';
      get('help').textContent = mode.help;
      refreshQuote();
    }
    modeInput.addEventListener('change',refreshMode);
    itemInput.addEventListener('change',refreshQuote);
    countInput.addEventListener('input',refreshQuote);
    unitInput.addEventListener('input',refreshQuote);
    categoryInput.addEventListener('change',() => {
      if(amountInput.readOnly || categoryInput.value==='soul_potential') amountInput.value='';
      amountInput.readOnly=categoryInput.value==='soul_potential';
      if(amountInput.readOnly) {
        host.open=true;
        modeInput.value='soul_potential';
        refreshMode();
        itemInput.focus();
      }
    });
    dateInput.addEventListener('input',refreshDateNote);
    dateInput.addEventListener('change',refreshDateNote);
    dateInput.addEventListener('blur',refreshDateNote);
    host.addEventListener('toggle',refreshDateNote);
    get('fill').addEventListener('click',() => {
      const result = quote(modeInput.value,itemInput.value,countInput.value,unitInput.value);
      if (!result.ok) { refreshQuote(); return; }
      categoryInput.value = result.category;
      amountInput.readOnly = result.category==='soul_potential';
      amountInput.value = format(result.amount);
      const currentMemo = memoInput.value.trim();
      let userMemo = currentMemo;
      if (previousFill && currentMemo === previousFill.memo) {
        userMemo = previousFill.userMemo;
      } else if (previousFill && currentMemo.startsWith(previousFill.detail)) {
        userMemo = currentMemo.slice(previousFill.detail.length).trim().replace(/^·\s*/, '');
      }
      const memo = (result.detail + (userMemo ? ' · ' + userMemo : '')).slice(0,200);
      previousFill = {detail:result.detail,userMemo,memo};
      memoInput.value = memo;
      get('fill-note').textContent = '유형·금액·메모를 채웠습니다. 아래 날짜와 실제 사용량을 확인한 뒤 ‘지출 저장’을 누르세요. 아직 장부에는 반영되지 않았습니다.';
      refreshDateNote();
    });
    // 저장에 성공하면 기존 저장 버튼이 금액과 메모를 비웁니다. 다음 기록은 새 메모로 시작합니다.
    document.getElementById('expense-save').addEventListener('click', () => {
      if (!amountInput.value && !memoInput.value) previousFill = undefined;
    });
    modeInput.value = defaultMode(selectedDate());
    refreshMode();
  }
  root.MapleSeptemberExpenses = Object.freeze({effectiveDate,source,categories,modes,quote,validateRecordDate,defaultMode,mount});
})(typeof window === 'undefined' ? globalThis : window);
