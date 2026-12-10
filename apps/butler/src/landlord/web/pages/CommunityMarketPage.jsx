import { useLayoutEffect, useRef, useState } from 'react';
import { ChartLine, House } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button, FilterChip } from '@butler/ui';
import { FilterChips } from '../components/CommunityBoard/FilterChips';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetMarketPrices } from '../hooks/useGetMarketPrices';
import { usePostMarketPriceCollection } from '../hooks/usePostMarketPriceCollection';
import { getErrorMessage } from '../utils/getErrorMessage';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { InfoParts } from '../components/CommunityLayout/InfoParts';
import { slashDate } from '../../../shared/displayDate';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { CollectingDescription } from '../components/CommunityMarket/CollectingDescription';
import { MarketSource } from '../components/CommunityMarket/MarketSource';
import { PartialBasis } from '../components/CommunityMarket/PartialBasis';
import { AreaMixNote } from '../components/CommunityMarket/AreaMixNote';
import { ChartLegend, MissingLegend, PriceChart } from '../components/CommunityMarket/PriceChart';
import {
  areaBandsOf,
  chartMonths,
  chartSeries,
  DEAL_TYPES,
  formatWon,
  getDealTypeLabel,
  recentSummary,
  resolveAreaBand,
  singleAreaBandText,
} from '../utils/communityMarketSummary';
import { collectingNotice, hasNoPartialDeals, partialCoverage, partialMarketEmptyText } from '../utils/communityMarketCollecting';

// 시세 화면.
// 데이터는 useGetMarketPrices(시세 API — 국토교통부 실거래가). 거래 유형 · 면적대를 바꾸면 그 조합으로 다시 가져온다.
// 거래 유형은 주소(?dealType=JEONSE|MONTHLY, 매매는 안 씀)에 두어 새로고침 · 건물 바꾸기에도 남고,
// 면적대는 건물마다 기본 선택으로 다시 시작한다(건물마다 보이는 칩 · 내 면적대가 다르다 — 규칙은 utils/communityMarketSummary "면적대 칩").
// 배치(하우스 로그와 같은 틀 — 위 전체 폭 회색 카드, 아래 카드 없는 목록): 도구 줄(거래 유형 | 면적대 — 둘 다 공용 FilterChip 칩)
// → 시세 카드(전체 폭) · 출처 줄 → 최근 거래 표(흰 바탕, 게시판 · 투표 목록과 같은 머리 줄 · 줄 모양). 두 칸으로 나누지 않아 아래 빈 칸이 생기지 않는다.

// 한 거래의 금액 표기: 매매 가격 / 전세 보증금 / 월세 "보증금 1억 / 월 280만"
export const formatDealAmount = (deal, dealType) => {
  if (dealType === 'SALE') return formatWon(deal.price);
  if (dealType === 'JEONSE') return formatWon(deal.deposit);
  return `보증금 ${formatWon(deal.deposit)} / 월 ${formatWon(deal.monthlyRent)}`;
};
export const AMOUNT_HEADER = { SALE: '금액', JEONSE: '보증금', MONTHLY: '보증금 / 월세' };

// 내 호실이 있는 면적대 표시 — 작은 집 아이콘. 색은 놓인 글자 색을 따른다(고른 칩 위에서는 흰색).
// 아이콘은 읽지 않고, 화면 읽기용 글자 ", 내 호실"을 면적대 이름 뒤에 둔다
const OwnedMark = () => <House size={14} strokeWidth={2} className="flex-none" aria-hidden="true" />;
const OwnedLabel = () => <span className="sr-only">, 내 호실</span>;

// 면적대 칩 줄 — 공용 FilterChip(고르면 초록 면 + 흰 글자, 넘치면 가로 스크롤). 하나는 늘 골라져 있다
// (고른 칩을 다시 눌러도 그대로). 내 호실이 있는 면적대는 칩 앞에 집 아이콘
const AreaChipGroup = ({ bands, owned, value, onChange }) => (
  <div role="group" aria-label="면적대" className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
    {bands.map((band) => {
      const isActive = band.key === value;
      const isOwned = owned.has(band.key);
      return (
        <FilterChip key={band.key} selected={isActive} onClick={() => onChange(band.key)}>
          <span className="inline-flex items-center gap-1">
            {isOwned && <OwnedMark />}
            {band.label}
            {isOwned && <OwnedLabel />}
          </span>
        </FilterChip>
      );
    })}
  </div>
);

// 면적 칩 앞 집 아이콘(내 호실이 있는 면적대)의 범례 — 출처 줄 아래 작은 글자
const OwnedLegend = () => (
  <p className="flex items-center gap-1 text-sub text-ink-3">
    <OwnedMark />
    내 호실이 있는 면적대
  </p>
);

// 면적대 칩 — 그 단지가 가진 면적대만(bands). 하나만 남으면 칩 대신 글자("전용 60㎡ 이하") — utils/communityMarketSummary "면적대 칩"
const AreaChips = ({ bands, owned, value, onChange }) =>
  bands.length === 1 ? (
    <span className="flex min-h-9 flex-none items-center gap-1 whitespace-nowrap text-label font-semibold text-ink-2">
      {owned.has(bands[0].key) && <OwnedMark />}
      {singleAreaBandText(bands[0])}
      {owned.has(bands[0].key) && <OwnedLabel />}
    </span>
  ) : (
    <AreaChipGroup bands={bands} owned={owned} value={value} onChange={onChange} />
  );

// 대표 숫자 카드: 최근 3개월 평균(지난달까지) + 증감률 + 무엇의 평균인지 한 줄 + 차트(지난달까지).
// 이번 달은 신고가 덜 들어와 빼고, 이번 달 거래는 오른쪽 "최근 거래" 표에만 보인다(utils/communityMarketSummary "이번 달 빼기").
// 매매는 전세 선과 전세 평균을 함께(전세 조회를 하나 더 한다), 전세 · 월세는 그 유형만.
// 일부만 모았으면 못 모은 달은 차트에서 비우고("수집 중" 띠 · 범례), 최근 3개월이 다 모이지 않았으면 큰 숫자 대신 "모으는 중"
export const priceSeries = ({ prices, jeonse, dealType, months }) => {
  const series = [
    {
      label: dealType === 'MONTHLY' ? '월세(월)' : getDealTypeLabel(dealType),
      strokeClass: 'stroke-accent',
      fillClass: 'fill-accent',
      dotClass: 'bg-accent',
      ...chartSeries(prices, months, dealType),
    },
  ];
  if (dealType === 'SALE' && jeonse?.monthly.length) {
    series.push({ label: '전세', strokeClass: 'stroke-ink-3', fillClass: 'fill-ink-3', dotClass: 'bg-ink-3', ...chartSeries(jeonse, months, 'JEONSE') });
  }
  return series;
};

// 차트 그림 폭을 칸 폭(px)과 같게 그린다 — 전체 폭 카드에서 축 글자(text-chip 12)가 창 폭을 따라 커지거나 줄지 않게
// (하우스 로그 타임라인과 같은 방식: 칸 폭을 재고 ResizeObserver 로 따라간다). 높이는 240 그대로. 재기 전에는 기본 폭(640)
const CHART_HEIGHT = 240;
const FitPriceChart = ({ months, series }) => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const update = () => setWidth(Math.round(node.getBoundingClientRect().width));
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="mt-4">
      <PriceChart months={months} series={series} {...(width > 0 ? { width } : {})} height={CHART_HEIGHT} />
    </div>
  );
};

const PriceCard = ({ building, prices, jeonse, dealType, band }) => {
  const summary = recentSummary({ prices, jeonse, dealType, band });
  const months = chartMonths(prices.coveredFromYearMonth);
  const series = priceSeries({ prices, jeonse, dealType, months });

  return (
    <CommunityCard className="flex flex-col gap-1 px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-label font-semibold text-ink-2">{getDealTypeLabel(dealType)} 시세</span>
        {/* 계산에 쓴 마지막 달(지난달) */}
        <span className="font-num text-sub font-medium tabular-nums text-ink-3">{slashDate(summary.endMonth)}</span>
      </div>
      {/* 핵심 숫자는 accent */}
      {summary.headline && <div className="font-num text-kpi font-bold tabular-nums leading-tight text-accent">{summary.headline}</div>}
      <div className="flex items-baseline gap-2">
        {/* 증감은 색이 아니라 ▲▼ 와 비교 대상으로(utils/communityMarketSummary formatChange) */}
        {summary.changeText && <span className="font-num text-body font-medium tabular-nums text-ink-2">{summary.changeText}</span>}
        <span className="font-num text-sub leading-tight tabular-nums text-ink-3">
          <InfoParts parts={summary.captionParts} />
        </span>
      </div>
      {/* 고른 면적대 안에 평형이 둘 이상이면 한 줄 — 대표 숫자가 있을 때만 */}
      {summary.headline && <AreaMixNote building={building} band={band} />}
      <FitPriceChart months={months} series={series} />
      <div className="mt-1 flex items-center gap-3.5">
        {series.map((line) => (
          <ChartLegend key={line.label} colorClass={line.dotClass} label={line.label} />
        ))}
        <MissingLegend series={series} />
      </div>
    </CommunityCard>
  );
};

// 최근 거래(시세 카드 아래, 카드 없이 흰 바탕 표 — 게시판 · 투표 목록과 같은 머리 줄 · 줄 모양).
// 머리 줄 왼쪽 "최근 거래 n건"(n = 받은 거래 수, 서버 최대 20), 오른쪽은 줄과 같은 칸에 칸 이름. 날짜는 넓은 첫 칸.
// 글자는 틀 끝에 붙고(첫 칸 pl-0, 끝 칸 pr-0), 선은 줄마다 위. 처음에는 10줄 + [더 보기](받은 거래를 펼친다)
const DEALS_FIRST_SHOWN = 10;
const DealTable = ({ deals, dealType }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? deals : deals.slice(0, DEALS_FIRST_SHOWN);
  return (
    <section aria-label="최근 거래">
      <table className="w-full text-body">
        <thead>
          <tr className="text-left">
            <th className="pb-2 pl-0 pr-4 pt-0 font-normal">
              <span className="flex items-baseline gap-2">
                <span className="text-section font-bold text-ink">최근 거래</span>
                <span className="font-num text-body tabular-nums text-ink-3">{deals.length}건</span>
              </span>
            </th>
            <th className="w-28 px-4 pb-2 pt-0 align-bottom text-right text-label font-normal text-ink-3">전용</th>
            <th className="w-20 px-4 pb-2 pt-0 align-bottom text-right text-label font-normal text-ink-3">층</th>
            <th className="w-56 pb-2 pl-4 pr-0 pt-0 align-bottom text-right text-label font-normal text-ink-3">{AMOUNT_HEADER[dealType]}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((deal) => (
            <tr key={`${deal.contractDate}-${deal.floor}-${deal.exclusiveArea}`} className="border-t border-line">
              <td className="py-3 pl-0 pr-4 font-num tabular-nums text-ink">{slashDate(deal.contractDate)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right text-ink-2">
                <span className="font-num tabular-nums">{Math.floor(deal.exclusiveArea)}</span>㎡
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right text-ink-2">
                <span className="font-num tabular-nums">{deal.floor}</span>층
              </td>
              <td className="whitespace-nowrap py-3 pl-4 pr-0 text-right font-num font-medium tabular-nums text-ink">
                {formatDealAmount(deal, dealType)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* 더 보기: 다른 웹 목록과 같은 끝 처리(위 선 + 16px, 44px 보조 버튼) */}
      {!expanded && deals.length > DEALS_FIRST_SHOWN && (
        <div className="border-t border-line pt-4 text-center">
          <Button variant="secondary" size="h44" onClick={() => setExpanded(true)}>
            더 보기
          </Button>
        </div>
      )}
    </section>
  );
};

// 시세 화면의 데이터 · 면적대 선택 · 상태(모으는 중 · 빈 상태). 앱 시세(app CommunityAppMarketPage)도 같은 것을 쓴다.
export const useMarketBodyState = ({ building, dealType }) => {
  // 보이는 칩 · 기본 선택은 my-buildings 의 unitAreas(내 활성 호실 · 면적 있는 것만) + dealAreas(그 단지 실거래 면적)로 —
  // 규칙은 utils/communityMarketSummary "면적대 칩"(브리핑 · 앱과 같은 함수)
  const areaBands = areaBandsOf(building);
  const [chosenKey, setBandKey] = useState(areaBands.defaultKey);
  // 고른 칩이 보이는 칩에서 빠지면(건물 목록을 다시 받아 dealAreas 가 바뀜) 기본 선택으로
  const band = resolveAreaBand(areaBands, chosenKey);
  const bandKey = band.key;
  const { bands, owned } = areaBands;
  const query = { complexId: building.complexId, areaMin: band.areaMin, areaMax: band.areaMax };
  const prices = useGetMarketPrices({ ...query, dealType });
  // 매매 화면의 전세 선 · "최근 3개월 · 전세" 용. 전세 · 월세 화면에서는 부르지 않는다.
  const jeonse = useGetMarketPrices({ ...query, dealType: 'JEONSE', enabled: dealType === 'SALE' });

  const data = prices.data;
  // 처음 보는 지역(하나도 못 모음)이면 그 자리에서 바로 모은다 — 모으는 동안 collectingNow, 끝나면 다시 조회
  const collectingNow = usePostMarketPriceCollection({ complexId: building.complexId, prices: data });
  const isCollecting = data?.collectionStatus === 'COLLECTING';
  // 일부만 모았으면 안내 대신 모은 달의 데이터를 보인다 — 안내(collecting)는 모은 달 데이터가 없을 때만
  const partial = isCollecting ? partialCoverage(data) : null;
  const collecting = isCollecting && !partial ? collectingNotice(data, { collectingNow }) : null;
  // 빈 상태: 다 모았는데 거래 없음 / 일부 모음인데 모은 달에 거래 없음(범위를 밝힌 문구 — emptyTitle)
  const isEmpty = Boolean(data) && (partial ? hasNoPartialDeals(data) : !isCollecting && data.recentDeals.length === 0 && data.monthly.length === 0);
  const emptyTitle = partial
    ? `${partialMarketEmptyText(partial, band.label, getDealTypeLabel(dealType))}.`
    : `${band.label}에는 최근 ${getDealTypeLabel(dealType)} 거래가 없습니다.`;
  const showData = Boolean(data) && (!isCollecting || Boolean(partial)) && !isEmpty;
  return { bands, owned, bandKey, setBandKey, band, prices, jeonse, data, isCollecting, collectingNow, collecting, partial, isEmpty, emptyTitle, showData };
};

// 거래 유형(?dealType=JEONSE|MONTHLY, 매매는 안 씀) — 앱 시세도 같은 주소 규칙
export const useMarketDealType = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const dealType = DEAL_TYPES.some((type) => type.value === searchParams.get('dealType')) ? searchParams.get('dealType') : 'SALE';
  const setDealType = (value) =>
    setSearchParams(value === 'SALE' ? new URLSearchParams() : new URLSearchParams({ dealType: value }), { replace: true });
  return [dealType, setDealType];
};

// 건물마다 새로 시작하도록 key={complexId} 로 그린다(면적대 선택이 건물을 따라가지 않게).
const MarketBody = ({ building, dealType, onDealTypeChange }) => {
  const { bands, owned, bandKey, setBandKey, band, prices, jeonse, data, collecting, isEmpty, emptyTitle, showData } = useMarketBodyState({ building, dealType });
  // 출처 줄 + (일부만 모았으면) "최근 13개월 중 8개월 기준 · 나머지는 내일 새벽 2시에 채워요" — 감싸지 않고 차트 카드의 형제로(출처 줄이 카드 바로 다음)
  const source =
    data?.source && data.asOf ? (
      <>
        <MarketSource source={data.source} asOf={data.asOf} />
        <PartialBasis prices={data} />
      </>
    ) : null;

  return (
    <>
      {/* 도구 줄: 거래 유형 칩 | 면적 칩(그 단지가 가진 면적대만, 하나면 글자). 칩 묶음 사이는 세로 선(게시판 "내 글"과 같은 모양) */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="거래 유형" options={DEAL_TYPES} value={dealType} onChange={onDealTypeChange} />
        <div className="flex min-w-0 border-l border-line pl-3">
          <AreaChips bands={bands} owned={owned} value={bandKey} onChange={setBandKey} />
        </div>
      </div>

      {prices.isPending && <LoadingStatus />}
      {prices.isError && <NoticeBox>{getErrorMessage(prices.error)}</NoticeBox>}
      {/* 아직 모으지 못한 시군구(처음 보는 단지). 처음 열면 그 자리에서 바로 모으고("지금 실거래를 모으는 중이에요", 읽어 주게 status),
          다 못 채운 달은 정기 실행이 매일 새벽 채운다 — 빈 상태(거래 없음)와 다른 문구.
          일부 모음이면 "모으는 중 · 최근 13개월 중 n개월을 모았어요 · {다음 수집}에 이어서", 하나도 못 모았는데 받기가 실패한 달이 있으면
          "아직 못 불러옴 · {다음 수집}에 다시 시도 · 마지막 시도 날짜"(문구 · 이유는 utils/communityMarketCollecting) */}
      {collecting && (
        <div role={collecting.kind === 'NOW' ? 'status' : undefined}>
          <EmptyState icon={ChartLine} title={collecting.title} description={<CollectingDescription notice={collecting} />} />
        </div>
      )}
      {/* 다 모았는데 거래 없음 / 일부 모음인데 모은 달에 거래 없음(범위를 밝힌 문구) */}
      {isEmpty && <EmptyState icon={ChartLine} title={emptyTitle} />}
      {/* 출처 줄(활용신청서의 출처 표시). 모은 날(asOf)이 있을 때만 — 하나도 못 모았으면 없다. 차트 카드 바로 아래(스크롤 없이 보이게) */}
      {isEmpty && source}

      {/* 다 모았거나(READY) 일부만 모았을 때(모은 달의 데이터, 틀릴 수 있는 숫자는 utils/communityMarketSummary 가 막는다) */}
      {showData && (
        <>
          <div className="space-y-2">
            <PriceCard building={building} prices={data} jeonse={dealType === 'SALE' ? jeonse.data : null} dealType={dealType} band={band} />
            {source}
            {/* 면적 칩 앞 집 아이콘의 뜻 — 도구 줄에 한 줄을 두지 않고 출처 줄 아래 범례로 */}
            {owned.size > 0 && <OwnedLegend />}
          </div>
          {/* 거래 유형 · 면적대를 바꾸면 다시 10줄부터 */}
          <DealTable key={`${dealType}-${bandKey}`} deals={data.recentDeals} dealType={dealType} />
        </>
      )}
    </>
  );
};

export const CommunityMarketPage = ({ frame, building }) => {
  const [dealType, setDealType] = useMarketDealType();

  return (
    <CommunityFrame frame={frame} section="market">
      <MarketBody key={building.complexId} building={building} dealType={dealType} onDealTypeChange={setDealType} />
    </CommunityFrame>
  );
};
