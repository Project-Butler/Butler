import { useCommunityDateText } from '../../hooks/useCommunityDateText';
import { InfoParts } from '../CommunityLayout/InfoParts';

// 시세 출처 줄 — "출처: 국토교통부 실거래가 · 기준 2026-11-17"(시세 계획서 7절, 활용신청서의 출처 표시). 시세 탭 · 브리핑이 같이 쓴다.
// asOf 는 그 시군구를 마지막으로 모은 날(한국 날짜)
// 웹은 출처와 기준일을 가운데 점 없이 간격으로, 날짜는 슬래시(#433). 앱은 지금 그대로("출처: … · 기준 2026-11-17")
export const MarketSource = ({ source, asOf, className = '' }) => {
  const dateText = useCommunityDateText();
  return (
    <p className={`text-sub leading-tight text-ink-3 ${className}`}>
      <InfoParts
        parts={[
          `출처: ${source}`,
          <>
            기준 <span className="font-num font-medium tabular-nums">{dateText(asOf)}</span>
          </>,
        ]}
      />
    </p>
  );
};
