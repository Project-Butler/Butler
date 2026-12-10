import { useState } from 'react';
import { slashDate } from '../../../../shared/displayDate';
import { toPercent } from '../../utils/houseLogTimeline';

// 공실 기간(회색 세로 줄무늬). 한 호실·전체 호실 타임라인이 같이 쓴다.
export const VACANCY_STYLE = {
  background: 'repeating-linear-gradient(90deg, rgb(var(--color-ink-3) / 0.1) 0 6px, transparent 6px 10px)',
};

const shortDate = (date) => slashDate(date.slice(2));
// 소유가 끝나(매도 등) 잘린 계약은 만료가 아니라 '소유 끝남'.
const endWord = (segment) => (segment.isTerminated ? '해지' : segment.isCutByOwnership ? '소유 끝남' : '만료');

// variant: 'single'(한 호실 큰 타임라인) · 'lane'(전체 호실 한 줄, 글씨 작게)
const VARIANT = {
  single: { label: 'text-sub', mark: '-bottom-2 -top-2', dot: 'h-4 w-4 -ml-2 -mt-2 border-[2.5px]' },
  lane: { label: 'text-chip', mark: '-bottom-1.5 -top-1.5', dot: 'h-3 w-3 -ml-1.5 -mt-1.5 border-2' },
};

// 지난 계약 칸(docs/23 공통 규칙 A). 이미 자리 잡은 막대(relative) 안에 넣는다.
// - 칸 하나 = 계약 한 건(회색, 칸 사이 흰 경계), 빈틈은 공실 줄무늬, 중도 해지는 끝에 빨간 선 + 'YY.MM.DD 해지'.
// - 칸이 좁으면(showLabel false) 이름을 숨기고, 올리거나 Tab으로 닿으면 작은 카드에 기간이 보인다.
// - 시작 전 취소 계약은 칸 없이 시작일에 계약 점만.
// props: layout(buildPastSegments 결과), axis, variant, onSelect(contractId),
//        avoidPercents(다른 이름표가 있는 자리 %. 해지 날짜 글자가 이 근처면 빨간 선만 둔다),
//        countDotPercents(숫자가 붙은 묶음 점 자리 %. 칸 시작 근처에 있으면 이름표를 숫자 오른쪽에서 시작한다, #426)
// 이름표는 자기 칸 폭 안에서만 보인다(#426). 넘치면 상태(만료·해지)가 먼저 빠지고, 그래도 넘치면 이름을 줄임표로 줄인다.
const LABEL_GAP_PERCENT = 8;
const COUNT_DOT_NEAR_PERCENT = 2;
// edgeLabelPercent: 해지 날짜 글자가 축 왼쪽 끝에서 이만큼 안이면 끝에서 오른쪽으로 뻗는다(왼쪽 칸을 넘지 않게, #426).
export const PastContractSegments = ({ layout, axis, variant = 'single', onSelect, avoidPercents = [], countDotPercents = [], edgeLabelPercent = 0 }) => {
  const [openKey, setOpenKey] = useState(null);
  if (!layout) return null;
  const pct = (date) => toPercent(date, axis);
  const style = VARIANT[variant] ?? VARIANT.single;

  return (
    <>
      {layout.vacancies.map((vacancy) => (
        <div
          key={vacancy.key}
          className="absolute inset-y-0 bg-surface-2"
          style={{ ...VACANCY_STYLE, left: `${pct(vacancy.start)}%`, width: `${pct(vacancy.end) - pct(vacancy.start)}%` }}
          data-testid="past-vacancy"
        />
      ))}
      {layout.segments.map((segment, index) => {
        const { contract } = segment;
        const isOpen = openKey === segment.key;
        const left = pct(segment.start);
        return (
          <div
            key={segment.key}
            className={`absolute inset-y-0 ${isOpen ? 'z-30' : ''}`}
            style={{ left: `${left}%`, width: `${Math.max(0.5, pct(segment.end) - left)}%` }}
            onMouseEnter={() => setOpenKey(segment.key)}
            onMouseLeave={() => setOpenKey(null)}
          >
            <button
              type="button"
              aria-label={['지난 계약', contract.tenantName, `${slashDate(contract.startDate)} ~ ${slashDate(segment.actualEnd)}`, endWord(segment)].filter(Boolean).join(' ')}
              onClick={() => onSelect?.(contract.id)}
              onFocus={() => setOpenKey(segment.key)}
              onBlur={() => setOpenKey(null)}
              className={`absolute inset-0 bg-ink-3/30 outline-none hover:bg-ink-3/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${index > 0 ? 'border-l-2 border-surface' : ''}`}
              data-testid="past-segment"
            />
            {segment.showLabel && (
              <span
                className={`pointer-events-none absolute bottom-full right-2 mb-1 flex h-[1.25em] flex-wrap overflow-hidden leading-tight text-ink-2 ${
                  countDotPercents.some((percent) => Math.abs(percent - left) <= COUNT_DOT_NEAR_PERCENT) ? 'left-8' : 'left-1'
                } ${style.label}`}
                data-testid="past-segment-label"
              >
                <b className="min-w-0 max-w-full truncate">{contract.tenantName ?? '지난 계약'}</b>
                <span className="whitespace-nowrap">
                  &nbsp;· <span className={segment.isTerminated ? 'text-crit-ink' : ''}>{endWord(segment)}</span>
                </span>
              </span>
            )}
            {/* 뒤 칸과 겹쳐 잘린 칸은 끝이 해지일이 아니라 빨간 선을 두지 않는다(팝오버에 실제 기간). */}
            {segment.isTerminated && !segment.isTrimmed && (
              <>
                <span className={`pointer-events-none absolute right-0 w-[3px] rounded-sm bg-crit ${style.mark}`} data-testid="termination-mark" />
                {!avoidPercents.some((percent) => Math.abs(percent - pct(segment.end)) < LABEL_GAP_PERCENT) && (
                  <span
                    className={`pointer-events-none absolute right-0 top-full mt-1 whitespace-nowrap font-num text-chip leading-none text-crit-ink ${
                      pct(segment.end) < edgeLabelPercent ? 'translate-x-full' : 'translate-x-1/2'
                    }`}
                    data-axis-label="label"
                  >
                    {shortDate(contract.terminatedOn)} 해지
                  </span>
                )}
              </>
            )}
            {isOpen && (
              <div
                className="pointer-events-none absolute left-0 top-full z-30 mt-5 w-max max-w-[260px] rounded-card border border-dash bg-surface px-3 py-2 text-left text-sub text-ink-2"
                data-testid="segment-popover"
              >
                <b className="block text-ink">{contract.tenantName ?? '임차인 미등록'}</b>
                <span className="block font-num">
                  {slashDate(contract.startDate)} ~ {slashDate(segment.actualEnd)}
                  {segment.isTerminated ? ' 해지' : ''}
                </span>
                {segment.isTrimmed && <span className="block text-ink-3">다음 계약과 겹쳐 칸은 줄였어요 · 위 기간이 실제 기간이에요</span>}
                {contract.terminationReason && <span className="block">{contract.terminationReason}</span>}
              </div>
            )}
          </div>
        );
      })}
      {layout.cancelled.map((item) => (
        <span
          key={item.key}
          role="img"
          aria-label={`${item.contract.tenantName ?? '임차인 미등록'} 계약 시작 전 취소`}
          title={`${item.contract.tenantName ?? '임차인 미등록'} · 시작 예정 ${slashDate(item.contract.startDate)} · ${slashDate(item.contract.terminatedOn)} 취소`}
          className={`absolute top-1/2 rounded-full border-surface bg-ink opacity-60 ${style.dot}`}
          style={{ left: `${pct(item.date)}%` }}
          data-testid="cancelled-dot"
        />
      ))}
    </>
  );
};
