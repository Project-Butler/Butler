// 시연용 가짜 주소. 시연용 건축물대장(집합건축물대장 전유부 샘플)에 적힌 주소를 단지 검색에서 찾을 수 있게 한다.
// juso에는 없는 주소라, 검색어가 이 주소와 맞으면 juso를 부르지 않고 아래 행을 juso 응답처럼 돌려준다.
//
// - 법정동 코드는 실제로 쓰지 않는 시군구 코드(28990 인천 테스트구, 11990 서울 테스트구)로 만들었다.
//   regions 행은 prisma/seed.js가 DEMO_REGIONS로 넣는다(없으면 resolve가 404 "다시 검색"을 낸다).
// - ROAD 키·건물관리번호도 같은 가짜 시군구 코드로 시작해 실제 juso 주소와 겹치지 않는다.
// - ADDRESS_DEMO=off면 끈다(기본 on).

export const DEMO_REGIONS = [
  {
    id: '2899010100',
    sidoName: '인천광역시',
    sigunguName: '테스트구',
    dongName: '데모동',
    fullName: '인천광역시 테스트구 데모동',
  },
  {
    id: '1199010100',
    sidoName: '서울특별시',
    sigunguName: '테스트구',
    dongName: '소유동',
    fullName: '서울특별시 테스트구 소유동',
  },
];

// juso 응답 행과 같은 칸(문자열). 건축물대장 샘플 기준:
// - 오드레몬아파트: 대지위치 인천광역시 테스트구 데모동 1234, 도로명 시연로 56, 301동 1703호
// - 랜드로드아파트: 소유자 주소 서울특별시 테스트구 소유로 78, 114동 1702호
const DEMO_JUSO_ROWS = [
  {
    roadAddr: '인천광역시 테스트구 시연로 56 (데모동, 오드레몬아파트)',
    roadAddrPart1: '인천광역시 테스트구 시연로 56',
    jibunAddr: '인천광역시 테스트구 데모동 1234 오드레몬아파트',
    zipNo: '21999',
    admCd: '2899010100',
    rn: '시연로',
    rnMgtSn: '289904000001',
    udrtYn: '0',
    buldMnnm: '56',
    buldSlno: '0',
    mtYn: '0',
    lnbrMnnm: '1234',
    lnbrSlno: '0',
    bdMgtSn: '2899010100112340000000001',
    bdNm: '오드레몬아파트',
    bdKdcd: '1',
    detBdNmList: '301동,302동,303동',
  },
  {
    roadAddr: '서울특별시 테스트구 소유로 78 (소유동, 랜드로드아파트)',
    roadAddrPart1: '서울특별시 테스트구 소유로 78',
    jibunAddr: '서울특별시 테스트구 소유동 78 랜드로드아파트',
    zipNo: '06999',
    admCd: '1199010100',
    rn: '소유로',
    rnMgtSn: '119904000001',
    udrtYn: '0',
    buldMnnm: '78',
    buldSlno: '0',
    mtYn: '0',
    lnbrMnnm: '78',
    lnbrSlno: '0',
    bdMgtSn: '1199010100100780000000001',
    bdNm: '랜드로드아파트',
    bdKdcd: '1',
    detBdNmList: '113동,114동,115동',
  },
];

export const isDemoAddressOn = () => String(process.env.ADDRESS_DEMO ?? 'on').toLowerCase() !== 'off';

// 실제 주소에는 없는 시연용 낱말. 검색어에 이 중 하나가 있어야 시연 주소를 본다 —
// '서울'·'아파트'처럼 흔한 검색어가 시연 주소로 빠져 juso 결과를 가리지 않게 한다.
const DEMO_ONLY_WORDS = ['테스트구', '데모동', '소유동', '시연로', '소유로', '오드레몬', '랜드로드'];

const toSearchText = (row) => [row.roadAddr, row.jibunAddr].join(' ').replace(/\s+/g, '');

// 검색어에 시연용 낱말이 있고, 띄어쓰기로 나눈 낱말이 모두 도로명·지번 주소에 들어 있는 행. 꺼져 있으면 [].
export const findDemoJusoRows = (query) => {
  if (!isDemoAddressOn()) return [];
  const words = String(query ?? '')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
  if (!words.some((word) => DEMO_ONLY_WORDS.some((demoWord) => word.includes(demoWord)))) return [];
  return DEMO_JUSO_ROWS.filter((row) => {
    const text = toSearchText(row);
    return words.every((word) => text.includes(word));
  });
};
