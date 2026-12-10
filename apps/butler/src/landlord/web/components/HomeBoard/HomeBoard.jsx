// 임대인 홈(웹 B안 · 앱 C안)이 같이 쓰는 조각: 날짜 글, 갱신 거절 통지 막대, 이번 달 월세 막대 그래프 (docs/design/design.md §7-5·§7-6).
// 값은 utils/homeBoard 의 toHomeBoard 결과를 그대로 받는다. 웹(web)·앱(app)은 크기만 다르다.
import { formatManwon } from '../../utils/contract';

const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const toMonthDay = (date) => [Number(date.slice(5, 7)), Number(date.slice(8, 10))];

// '2026-11-26' → '11월 26일 목요일'
export const formatHomeDate = (date) => {
  const [month, day] = toMonthDay(date);
  return `${month}월 ${day}일 ${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;
};

// '2026-12-27' → '12월 27일'
export const formatMonthDay = (date) => {
  const [month, day] = toMonthDay(date);
  return `${month}월 ${day}일`;
};

// '2026-12-27' → '12/27'
export const formatSlashDate = (date) => toMonthDay(date).join('/');

const NOTICE_SIZE = {
  web: { track: 'h-2.5 bg-dash', knob: 'h-6 w-6', legend: 'text-chip' },
  app: { track: 'h-2.5 bg-accent-soft', knob: 'h-5 w-5', legend: 'text-tab' },
};

// 통지 구간 막대: 시작 → 오늘(손잡이) → 권장 마감. '오늘'은 막대 위에 둔다 — 아래에 두면 좁은 카드에서 양 끝 날짜와 겹친다.
export const NoticeProgress = ({ notice, variant = 'web' }) => {
  const size = NOTICE_SIZE[variant];
  const left = `${notice.todayPercent}%`;
  return (
    <div aria-hidden="true">
      <div className={`relative mt-1 h-6 font-bold text-accent ${size.legend}`}>
        <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left }}>
          오늘
        </span>
      </div>
      <div className={`relative rounded-full ${size.track}`}>
        <i className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: left }} />
        <em className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-accent bg-surface ${size.knob}`} style={{ left }} />
      </div>
      <div className={`relative mt-2 flex justify-between font-num tabular-nums text-ink-3 ${size.legend}`}>
        <span>{formatSlashDate(notice.windowStart)} 시작</span>
        <span>{formatSlashDate(notice.safeDeadline)} 마감</span>
      </div>
    </div>
  );
};

const RENT_SIZE = {
  web: { height: 52, bar: 'w-5 -ml-2.5 rounded-t-md', base: 'border-b-2', axis: 'text-chip', showValue: true },
  app: { height: 40, bar: 'w-2 -ml-1 rounded-t-sm', base: 'border-b-2', axis: 'text-tab', showValue: false },
};

// 이번 달 월세 막대: 가로 = 입금일(1일 ~ 말일), 높이 = 금액(가장 큰 금액이 꽉 참). 같은 날 여러 건은 한 막대로 더한다.
export const RentChart = ({ rent, variant = 'web' }) => {
  const size = RENT_SIZE[variant];
  const byDay = new Map();
  for (const item of rent.items) byDay.set(item.day, (byDay.get(item.day) ?? 0) + item.amount);
  const tallest = Math.max(...byDay.values());
  const toLeft = (day) => `${rent.lastDay > 1 ? ((day - 1) / (rent.lastDay - 1)) * 100 : 50}%`;
  const axis = variant === 'web' ? [`${rent.month}.1`, `${rent.month}.15`, `${rent.month}.${rent.lastDay}`] : ['1일', '15일', `${rent.lastDay}일`];

  return (
    <div aria-hidden="true">
      <div className={`relative mx-2 border-dash ${size.base} ${size.showValue ? 'mt-7' : 'mt-3'}`} style={{ height: size.height }}>
        {[...byDay.entries()].map(([day, amount]) => (
          <span
            key={day}
            className={`absolute bottom-0 bg-accent ${size.bar}`}
            style={{ left: toLeft(day), height: `${(amount / tallest) * 100}%` }}
          >
            {size.showValue && (
              <b className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-num text-chip font-semibold tabular-nums text-ink">
                {formatManwon(amount)}
              </b>
            )}
          </span>
        ))}
      </div>
      <div className={`mt-1.5 flex justify-between font-num tabular-nums text-ink-3 ${size.axis}`}>
        {axis.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  );
};
