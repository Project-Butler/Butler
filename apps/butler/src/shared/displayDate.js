// 화면에 보이는 날짜는 슬래시로 쓴다: 2026/10/13 · 2026/10 · 10/13 (design.md §7-3).
// 서버 값·입력 칸(type="date")·비교·계산은 'YYYY-MM-DD' 그대로 두고, 화면에 그릴 때만 이 함수를 거친다.
// 날짜 값 하나(또는 '2026-10-20 14:32' 같은 날짜+시각)만 넘긴다. 문장 전체를 넘기면 호실 번호·면적 소수점도 바뀐다.
export const slashDate = (value) => (typeof value === 'string' ? value.replace(/(\d)[-.](?=\d)/g, '$1/') : value);
