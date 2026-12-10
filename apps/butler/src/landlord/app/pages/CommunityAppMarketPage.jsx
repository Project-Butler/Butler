import { slashDate } from '../../../shared/displayDate';
import { BriefingLoading } from '../../web/components/CommunityBriefing/BriefingNote';
import { AppCollectingDescription } from '../components/CommunityApp/AppCollectingDescription';
import { AreaMixNote } from '../../web/components/CommunityMarket/AreaMixNote';
import { MarketSource } from '../../web/components/CommunityMarket/MarketSource';
import { PartialBasis } from '../../web/components/CommunityMarket/PartialBasis';
import { ChartLegend, MissingLegend, PriceChart } from '../../web/components/CommunityMarket/PriceChart';
import { AMOUNT_HEADER, priceSeries, useMarketBodyState, useMarketDealType } from '../../web/pages/CommunityMarketPage';
import { chartMonths, DEAL_TYPES, getDealTypeLabel, recentSummary, singleAreaBandText } from '../../web/utils/communityMarketSummary';
import { getErrorMessage } from '../../web/utils/getErrorMessage';
import { AppCard, AppNote } from '../components/CommunityApp/AppCard';
import { AppChipGroup, AppSegment } from '../components/CommunityApp/AppControls';
import { AppDealRow } from '../components/CommunityApp/AppListRows';
import { CommunityAppFrame } from '../components/CommunityApp/CommunityAppFrame';

// 앱 시세 — PC 시세 화면(CommunityMarketPage)의 휴대폰 배치. 데이터 · 면적대 선택 · 상태(모으는 중 · 빈 상태) · 거래 유형 주소(?dealType=)는
// PC 와 같은 훅(useMarketBodyState · useMarketDealType), 숫자 · 문구는 같은 계산(utils/communityMarketSummary).
// PC 의 두 칸(차트 카드 | 최근 거래 표) → 한 줄씩: 대표 숫자 카드(맨 아래 출처 줄) → 최근 거래 목록. 표의 열 이름은 카드 둘째 줄에 같은 글자로.
// 회색 바탕 위는 거래 유형 · 면적대 칩 줄(과 그 범례 "내 호실이 있는 면적대입니다")뿐이고, 숫자 · 출처 · 안내는 모두 흰 카드 안.

// 면적대 칩 — 그 단지가 가진 면적대만(bands, PC 와 같은 훅). 하나만 남으면 칩 대신 글자("전용 60㎡ 이하") — utils/communityMarketSummary "면적대 칩"
const AreaChips = ({ bands, owned, value, onChange }) =>
  bands.length === 1 ? (
    <p className="text-m-label font-semibold text-ink-2">{singleAreaBandText(bands[0])}</p>
  ) : (
    <AppChipGroup
      label="면적대"
      options={bands.map((band) => ({ value: band.key, label: band.label }))}
      value={value}
      onChange={onChange}
      ownedKeys={owned}
    />
  );

// 대표 숫자 카드: "{유형} 시세" · 계산에 쓴 마지막 달 / 큰 숫자 / 증감 · 설명 / 차트(매매면 전세 선도) / 범례 — PC PriceCard 와 같은 내용
// 일부만 모았을 때도 PC 와 같다 — 차트 줄 · 못 모은 달은 priceSeries(PC 와 같은 함수), 큰 숫자 · 증감 조건은 recentSummary
// footer: 카드 맨 아래 출처 줄 · "N개월 기준"(바탕 위에 두지 않는다)
const SummaryCard = ({ building, prices, jeonse, dealType, band, footer }) => {
  const summary = recentSummary({ prices, jeonse, dealType, band });
  const months = chartMonths(prices.coveredFromYearMonth);
  const series = priceSeries({ prices, jeonse, dealType, months });
  return (
    <section aria-label={`${getDealTypeLabel(dealType)} 시세`} className="space-y-1 rounded-panel bg-surface px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-m-label font-semibold text-ink-2">{getDealTypeLabel(dealType)} 시세</span>
        <span className="font-num text-num-sub font-medium tabular-nums text-ink-3">{slashDate(summary.endMonth)}</span>
      </div>
      {/* 핵심 숫자는 28 accent */}
      {summary.headline && <p className="font-num text-num-kpi font-bold tabular-nums text-accent">{summary.headline}</p>}
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {summary.changeText && <span className="font-num text-num-body font-medium tabular-nums text-ink-2">{summary.changeText}</span>}
        <span className="font-num text-m-sub tabular-nums text-ink-3">{summary.caption}</span>
      </p>
      {/* 고른 면적대 안에 평형이 둘 이상이면 한 줄(PC 와 같은 부품 · 문구) — 대표 숫자가 있을 때만 */}
      {summary.headline && <AreaMixNote building={building} band={band} className="text-m-label" />}
      <div className="pt-2">
        <PriceChart months={months} series={series} width={316} height={150} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        {series.map((line) => (
          <ChartLegend key={line.label} colorClass={line.dotClass} label={line.label} />
        ))}
        <MissingLegend series={series} />
      </div>
      {footer && <div className="space-y-0.5 border-t border-line pt-2">{footer}</div>}
    </section>
  );
};

const MarketBody = ({ building, dealType, onDealTypeChange }) => {
  const { bands, owned, bandKey, setBandKey, band, prices, jeonse, data, collecting, isEmpty, emptyTitle, showData } = useMarketBodyState({ building, dealType });
  // 출처 줄 + (일부만 모았으면) "최근 13개월 중 8개월 기준 · 나머지는 내일 새벽 2시에 채워요" — PC 와 같은 부품
  const source =
    data?.source && data.asOf ? (
      <>
        <MarketSource source={data.source} asOf={data.asOf} />
        <PartialBasis prices={data} />
      </>
    ) : null;

  return (
    <>
      <div className="space-y-2">
        <AppSegment label="거래 유형" options={DEAL_TYPES} value={dealType} onChange={onDealTypeChange} />
        <AreaChips bands={bands} owned={owned} value={bandKey} onChange={setBandKey} />
        {owned.size > 0 && <p className="text-m-sub text-ink-3">내 호실이 있는 면적대입니다</p>}
      </div>

      {(prices.isPending || prices.isError || collecting || isEmpty) && (
        <div className="overflow-hidden rounded-panel bg-surface">
          {prices.isPending && <BriefingLoading className="px-4 py-3.5" />}
          {prices.isError && <AppNote tone="error">{getErrorMessage(prices.error)}</AppNote>}
          {/* 하나도 못 모은 시군구(일부 모음이면 아래 데이터) — 바로 모으는 중 · 받기 실패 · 시도 전 PC 와 같은 문구(utils/communityMarketCollecting) */}
          {collecting && (
            <AppNote>
              <span className="block font-semibold text-ink-2">{collecting.title}</span>
              <span className="block">
                <AppCollectingDescription notice={collecting} />
              </span>
            </AppNote>
          )}
          {/* 다 모았는데 거래 없음 / 일부 모음인데 모은 달에 거래 없음(범위를 밝힌 문구 — PC 와 같다) */}
          {isEmpty && <AppNote>{emptyTitle}</AppNote>}
          {/* 빈 상태에도 출처 줄(모은 날이 있을 때만) — 같은 카드 맨 아래 */}
          {isEmpty && source && <div className="space-y-0.5 border-t border-line px-4 py-3">{source}</div>}
        </div>
      )}

      {showData && (
        <>
          <SummaryCard building={building} prices={data} jeonse={dealType === 'SALE' ? jeonse.data : null} dealType={dealType} band={band} footer={source} />
          <AppCard title="최근 거래" scope={`날짜 · 전용 · 층 / ${AMOUNT_HEADER[dealType]}`}>
            <ul aria-label="최근 거래">
              {data.recentDeals.map((deal) => (
                <AppDealRow key={`${deal.contractDate}-${deal.floor}-${deal.exclusiveArea}`} deal={deal} dealType={dealType} />
              ))}
            </ul>
          </AppCard>
        </>
      )}
    </>
  );
};

export const CommunityAppMarketPage = ({ frame, building }) => {
  const [dealType, setDealType] = useMarketDealType();
  return (
    <CommunityAppFrame frame={frame} section="market" scopeText={`${building.name} 기준`}>
      <MarketBody key={building.complexId} building={building} dealType={dealType} onDealTypeChange={setDealType} />
    </CommunityAppFrame>
  );
};
