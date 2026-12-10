import { useCommunitySurface } from '../CommunityLayout/CommunitySurface';
import { AREA_MIX_TAIL, areaMixNoteParts } from '../../utils/communityMarketSummary';
import { CollectedMonthsText } from './CollectingDescription';

// 고른 면적대 안에 평형이 둘 이상일 때 대표 숫자 설명 줄 바로 아래 한 줄(#341) — "이 면적대에는 전용 35 · 59㎡가 함께 있어요".
// 그 구간에 어떤 평형이 있는지만 알린다(평균에 무엇이 들어갔는지는 말하지 않는다). 판단 · 문구는 utils/communityMarketSummary areaMixNoteParts.
// 글자 13 ink-3, 숫자는 숫자 글꼴(CollectedMonthsText — 숫자 조각만 감싼다). 좁은 폭에서는 낱말 단위로 줄을 바꾸고(break-keep),
// 꼬리 "함께 있어요"는 한 덩어리(whitespace-nowrap) — 숫자 목록은 꺾여도 "있어요"만 다음 줄로 떨어지지 않게(12/2 앱 360 송파한양1차).
// 웹 시세 카드 · 웹 브리핑 시세 칸 · 앱 시세 카드 · 앱 브리핑 시세 카드가 같이 쓴다. className: 글자 크기(웹 text-label · 앱 text-m-label — 둘 다 13)
// 대표 숫자가 없을 때(빈 상태 · 모으는 중)는 부르는 쪽이 그리지 않는다
export const AreaMixNote = ({ building, band, className = 'text-label' }) => {
  const { isApp } = useCommunitySurface();
  const raw = areaMixNoteParts(building, band);
  if (!raw) return null;
  // 같은 종류(평형)를 늘어놓는 곳이라 웹은 쉼표로. 앱은 지금 그대로
  const parts = isApp ? raw : raw.map((part) => (part === ' · ' ? ', ' : part));
  return (
    <p data-area-mix className={`break-keep text-ink-3 ${className}`}>
      <CollectedMonthsText parts={parts} />
      <span data-area-mix-tail className="whitespace-nowrap">
        {AREA_MIX_TAIL}
      </span>
    </p>
  );
};
