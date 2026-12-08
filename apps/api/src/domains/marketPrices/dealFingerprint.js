// 묶음 지문(12/8 C — 내용 비교로 다시 쓰기 생략). 규칙 · 이유는 marketPriceRules.js "내용 비교로 다시 쓰기 생략".
// 순수 함수. service/collect.js collectOne 이 "이번에 쓸 행" 과 "지금 저장된 행" 을 같은 함수로 지문 내어 견준다 —
// 같으면 지우고 넣어도 DB 가 하나도 바뀌지 않는다는 뜻이라 쓰지 않는다.
import { createHash } from 'node:crypto';

// market_deals 의 거래 칸 전부 — id · 수집 시각(collectedAt)과 묶음 키(종류 · 시군구 · 계약월, 묶음 안에서 모두 같다)만 뺐다.
// 잇기(complexId · linkMethod)도 넣는다: 단지 시세에 그대로 보이고, 잇기 규칙이 바뀌면 다시 써야 한다.
// 해제 표시(cdealType · cdealDay)는 칸이 아니라 "해제면 저장하지 않음"(collect.js)으로 들어온다 — 새로 해제된 거래는 이번에 쓸 행에서 빠져 지문이 달라진다
export const FINGERPRINT_FIELDS = [
  'dealType',
  'legalDongCode',
  'complexId',
  'linkMethod',
  'roadKey',
  'lotKey',
  'aptSeq',
  'aptName',
  'jibun',
  'exclusiveArea',
  'floor',
  'contractDate',
  'price',
  'deposit',
  'monthlyRent',
  'contractType',
];
// 저장된 행을 읽을 때의 select
export const FINGERPRINT_SELECT = Object.fromEntries(FINGERPRINT_FIELDS.map((field) => [field, true]));

// 값 하나를 글로 — 이번에 쓸 행(collect.js 가 만든 값)과 DB 에서 읽은 행이 같은 글이 되게.
// 날짜(contract_date, @db.Date)는 둘 다 UTC 자정 Date, 금액(BigInt)은 10진 글, 면적(float8)은 JS 숫자 그대로(왕복해도 같다), 없음은 null
const canonical = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  return value;
};

// 행 순서와 무관하게(정렬) 같은 내용이면 같은 지문. 같은 거래가 두 줄이면 두 줄로 센다(건수도 지문에 들어간다)
export const dealsFingerprint = (rows) => {
  const lines = rows.map((row) => JSON.stringify(FINGERPRINT_FIELDS.map((field) => canonical(row[field])))).sort();
  return createHash('sha256').update(`${lines.length}\n${lines.join('\n')}`).digest('hex');
};
