/* 2026년 12월 17일 본서버 1.2.422 공식 캐시샵 공지와 확률표. */
(function (root) {
  'use strict';
  const start = '2026-12-17T09:00:00+09:00';
  const end = '2027-01-21T00:00:00+09:00';
  const image = id => 'assets/profit/december2026/' + id + '.png';
  const sale = 'https://maplestory.nexon.com/News/CashShop/Sale/';
  const probability = 'https://maplestory.nexon.com/Guide/OtherProbability/Game/';
  const coordiRows = [
    ["ba_coordi_v2_01", "프라나 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_02", "히나 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_03", "아리스 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_04", "히후미 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_05", "코하루 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_06", "아즈사 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_07", "호시노 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_08", "시로코 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_09", "키사키 세트 교환권", "10.7778%"],
    ["ba_coordi_v2_10", "유우카(파자마) 세트 교환권", "3%"]
  ];
  const goodsRows = [
    ["ba_goods_v2_01", "블루 아카이브 대화창 말풍선 반지 교환권", "0.5%"],
    ["ba_goods_v2_02", "나기사 컷인 이펙트 획득권", "1%"],
    ["ba_goods_v2_03", "이부키 컷인 이펙트 획득권", "1%"],
    ["ba_goods_v2_04", "프라나 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_05", "히나 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_06", "아리스 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_07", "히후미 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_08", "코하루 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_09", "아즈사 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_10", "호시노 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_11", "시로코 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_12", "키사키 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_13", "유우카(파자마) 액션 헤어 쿠폰", "1%"],
    ["ba_goods_v2_14", "히나 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_15", "아리스 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_16", "히후미 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_17", "코하루 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_18", "아즈사 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_19", "호시노 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_20", "시로코 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_21", "키사키 명찰&말풍선 반지 교환권", "1.5%"],
    ["ba_goods_v2_22", "프라나 소울 스킨", "2%"],
    ["ba_goods_v2_23", "이부키 소울 스킨", "2%"],
    ["ba_goods_v2_24", "나기사 소울 스킨", "2%"],
    ["ba_goods_v2_25", "프라나 스페셜 일러스트 등록권", "2%"],
    ["ba_goods_v2_26", "선생님의 결재 서류 교환권", "2%"],
    ["ba_goods_v2_27", "선생님의 서류 봉투 교환권", "2%"],
    ["ba_goods_v2_28", "소라의 폴더폰 교환권", "2%"],
    ["ba_goods_v2_29", "키사키의 조령 : 격물치지 교환권", "2%"],
    ["ba_goods_v2_30", "아로나 데미지 스킨 (유닛)", "2.5%"],
    ["ba_goods_v2_31", "프라나 데미지 스킨 (유닛)", "2.5%"],
    ["ba_goods_v2_32", "호시노의 고래 교환권", "2.5%"],
    ["ba_goods_v2_33", "콩콩 프라나 모자 교환권", "3%"],
    ["ba_goods_v2_34", "콩콩 아로나&프라나 모자 교환권", "3%"],
    ["ba_goods_v2_35", "프라나로이드 교환권", "3%"],
    ["ba_goods_v2_36", "유우카로이드(파자마) 교환권", "3%"],
    ["ba_goods_v2_37", "벚꽃 등굣길 교환권", "4%"],
    ["ba_goods_v2_38", "아비도스 등굣길 교환권", "4%"],
    ["ba_goods_v2_39", "히나로이드 교환권", "4%"],
    ["ba_goods_v2_40", "아리스로이드 교환권", "4%"],
    ["ba_goods_v2_41", "히후미로이드 교환권", "4%"],
    ["ba_goods_v2_42", "코하루로이드 교환권", "4%"],
    ["ba_goods_v2_43", "아즈사로이드 교환권", "4%"],
    ["ba_goods_v2_44", "호시노로이드 교환권", "4%"],
    ["ba_goods_v2_45", "시로코로이드 교환권", "4%"],
    ["ba_goods_v2_46", "키사키로이드 교환권", "4%"]
  ];
  // [id, 이름, 공식 확률, 성별, 전용 아이콘 여부]. 이번 기수에 새로 나온 품목은 공개된 아이콘이 없어 쿠폰 그림을 씁니다.
  const royalRows = [
    ["royal164_01_m", "봉봉 스노우", "3.0%", "남자", false],
    ["royal164_01_f", "블랑 스노우", "3.0%", "여자", false],
    ["royal164_02_m", "눈꽃 앙상블 (남)", "3.0%", "남자", false],
    ["royal164_02_f", "눈꽃 에튀드 (여)", "3.0%", "여자", false],
    ["royal164_03_m", "화이트 원더 (남)", "3.0%", "남자", false],
    ["royal164_03_f", "퓨어 원더 (여)", "3.0%", "여자", false],
    ["royal164_04", "눈꽃 엔딩", "3.0%", "공용", false],
    ["royal164_05", "눈꽃 앙코르", "3.0%", "공용", false],
    ["royal164_06", "순수한 화이트", "2.5%", "공용", false],
    ["royal164_07", "스노우 피날레", "2.5%", "공용", false],
    ["royal164_08_m", "펑키 퍼지 햇", "3.0%", "남자", false],
    ["royal164_08_f", "하이프 퍼지 햇", "3.0%", "여자", false],
    ["royal164_09_m", "펑키 힙 한벌옷 (남)", "1.5%", "남자", false],
    ["royal164_09_f", "하이프 힙 한벌옷 (여)", "1.5%", "여자", false],
    ["royal164_10_m", "펑키 힙 슈즈 (남)", "2.8%", "남자", false],
    ["royal164_10_f", "하이프 퍼지 슈즈 (여)", "2.8%", "여자", false],
    ["royal164_11", "하트비트 시그널", "3.0%", "공용", false],
    ["royal164_12", "페탈 더스트", "3.0%", "공용", false],
    ["royal164_13", "발그레 발그레", "1.5%", "공용", true],
    ["royal164_14", "깜장냥이 비니", "5.0%", "공용", true],
    ["royal164_15", "몽글 딸기", "5.0%", "공용", true],
    ["royal164_16_m", "몽글 딸기 소년 (남)", "5.0%", "남자", true],
    ["royal164_16_f", "몽글 딸기 소녀 (여)", "5.0%", "여자", true],
    ["royal164_17", "몽글 딸기 장화", "5.0%", "공용", true],
    ["royal164_18", "몽글 딸기 포크", "5.0%", "공용", true],
    ["royal164_19", "포숑 요정 털모자", "5.0%", "공용", true],
    ["royal164_20", "포숑 요정옷", "5.0%", "공용", true],
    ["royal164_21", "포숑 요정구두", "5.0%", "공용", true],
    ["royal164_22", "포숑 은방울꽃", "5.0%", "공용", true],
    ["royal164_23", "[30일] 홀리데이 눈꽃 명찰 반지 교환권", "5.0%", "공용", false],
    ["royal164_24", "홀리데이 눈꽃 명찰 반지", "0.1%", "공용", false],
    ["royal164_25", "[30일] 홀리데이 눈꽃 말풍선 반지 교환권", "5.0%", "공용", false],
    ["royal164_26", "홀리데이 눈꽃 말풍선 반지", "0.1%", "공용", false],
    ["royal164_27", "비숑비숑해", "5.0%", "공용", true],
    ["royal164_28", "추운 겨울 눈사람 이펙트 교환권", "5.0%", "공용", true]
  ];

  function collection(id, title, officialPrice, page, guide, rows) {
    const boxId = id + '_box';
    return {
      id, title, startsAt: start, endsAt: end, purchaseEndsAt: end,
      lastRecordDate: '2027-01-20', lastPurchaseDate: '2027-01-20', tag: '1/20까지',
      source: sale + page, probabilitySource: probability + guide,
      tradeNote: '정가로 구매한 캐시는 안내 금액입니다. 사용 전 1회 교환 가능한 상품과 결과물 중 실제로 판매한 수량만 기록하세요. 교환권을 사용한 뒤 받은 캐릭터 전용 보상이나 사용 횟수 보상은 판매 수익에서 제외합니다.',
      costs: [{id: boxId, name: title, img: image(boxId), officialPrice, officialCurrency: '넥슨캐시',
        tradeNote: '낱개 ' + officialPrice.toLocaleString('ko-KR') + '캐시 · 10개 ' + (officialPrice * 10).toLocaleString('ko-KR') + '캐시. 메이플포인트 사용 불가. 구입 후 7일 내 사용. 개당 실제 메소 비용을 입력하세요.'}],
      sealedSale: {id: id + '_sealed_sale', name: title + ' (미개봉)', img: image(boxId), sellable: true},
      outputs: rows.map(([id, name, note]) => ({id, name, note, img: image(id), sellable: true}))
    };
  }
  const catalogs = [
    collection('ba_coordi_v2', '블루 아카이브 코디 컬렉션 Vol.2', 9900, 670, 'BlueArchiveCoordi2', coordiRows),
    collection('ba_goods_v2', '블루 아카이브 굿즈 컬렉션 Vol.2', 3300, 671, 'BlueArchiveGoods2', goodsRows)
  ];
  const royal = {
    series: '164', title: '164기 · 홀리데이 눈꽃 축제', startsAt: start, lastPurchaseDate: '2027-01-21',
    source: 'https://maplestory.nexon.com/news/update/818', probabilitySource: 'https://maplestory.nexon.com/Guide/CashShop/Probability/RoyalStyle',
    tradeNote: '홀리데이 눈꽃 축제 목록은 2027년 1월 21일 점검 전까지입니다. 남녀 대체 품목의 확률은 각 성별 기준입니다. 실제 판매한 품목만 정산하세요.',
    outputs: royalRows.map(([id, name, note, gender, hasIcon]) => ({
      id, name, note, gender, sellable: true,
      img: hasIcon ? image(id) : 'assets/profit/royal-style.png',
      tradeNote: gender + ' · 로얄스타일 164기'
    }))
  };
  root.MapleDecemberProfit = {catalogs, royal};
})(globalThis);
