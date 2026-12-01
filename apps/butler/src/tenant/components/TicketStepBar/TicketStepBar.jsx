import { getTicketStepIndex, TICKET_STEPS } from '../../utils/tickets';

// 진행 단계(docs/24 시안 A-상세): 접수 → 처리 중 → 완료. 점 세 개를 선으로 잇고, 지난 단계까지 선·점을 accent 로 채운다.
// 아직 오지 않은 단계는 점선 테두리 점(dash). 지금 단계 글자만 진하게. 취소된 요청은 그리지 않는다.
// doneLabel: 완료 칸 아래 붙일 글자(완료일 'MM-DD' 등).
export const TicketStepBar = ({ status, doneLabel }) => {
  const current = getTicketStepIndex(status);
  if (current < 0) return null;
  return (
    <ol aria-label={`진행 단계: ${TICKET_STEPS[current]}`} className="relative grid grid-cols-3 text-center text-m-sub">
      {/* 점 사이 선: 첫 점 가운데부터 마지막 점 가운데까지. 채운 부분은 지금 단계 점까지. */}
      <span aria-hidden="true" className="absolute left-[16.67%] right-[16.67%] top-[7px] h-0.5 rounded-full bg-line" />
      <span aria-hidden="true" className="absolute left-[16.67%] top-[7px] h-0.5 rounded-full bg-accent" style={{ width: `${(current / 2) * 66.66}%` }} />
      {TICKET_STEPS.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} className="relative flex flex-col items-center">
          <span
            aria-hidden="true"
            className={`h-4 w-4 rounded-full ${index <= current ? 'bg-accent' : 'border-2 border-dash bg-surface'} ${index === current ? 'ring-4 ring-accent-soft' : ''}`}
          />
          <span className={`mt-2 block ${index === current ? 'font-semibold text-ink' : index < current ? 'text-ink-2' : 'text-ink-3'}`}>
            {step}
            {index === 2 && index === current && doneLabel && <span className="font-num tabular-nums"> {doneLabel}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
};
