// Created: 2026-12-02 17:08
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, Clock, Plus } from 'lucide-react';
import { Badge, BuildingArt, Button, Card, FilterChip, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetContractList } from '../../web/hooks/useGetContractList';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { getTodayKST } from '../../web/utils/contract';
import searchIcon from '../assets/icon-search.svg';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { RemainBar } from '../components/RemainBar/RemainBar';
import { countSegments, filterAssets, groupByComplex, SEGMENTS, toAssetCards } from '../utils/assets';
import { useGoTo } from '../utils/navigation';

// 홈과 같은 크기(목록 API 최대 100건)로 한 번에 받는다. 넘으면 앞 100건만 보인다(페이지 나누기는 후속).
const LIST_SIZE = 100;

const SEGMENT_OPTIONS = [
  { value: SEGMENTS.ALL, label: '전체' },
  { value: SEGMENTS.LEASED, label: '계약 중' },
  { value: SEGMENTS.VACANT, label: '공실' },
];

// 흰 요약 카드: 계약 중 n / m곳(초록 큰 숫자) + 공실 n(주황 칩, 0이면 두지 않는다).
const SummaryCard = ({ counts }) => (
  <Card tone="app">
    <section aria-label="요약" className="flex items-end justify-between gap-3">
      <p className="flex items-baseline gap-1.5 text-section font-bold text-ink">
        계약 중
        <b className="font-num text-kpi font-extrabold tabular-nums text-accent">{counts[SEGMENTS.LEASED]}</b>
        <span className="font-num text-card-sm font-medium tabular-nums text-ink-2">/ {counts[SEGMENTS.ALL]}곳</span>
      </p>
      {counts[SEGMENTS.VACANT] > 0 && (
        <Badge mobile tone="warning" className="shrink-0 font-num tabular-nums">
          공실 {counts[SEGMENTS.VACANT]}
        </Badge>
      )}
    </section>
  </Card>
);

// 호실 한 줄: 동·호(+ ● 인증 필요) · 오른쪽 임차인 · 보증금/월세 → 남은 기간 막대 · 종료일 · n일 남음. 줄 전체가 부동산 상세로 간다.
const UnitRow = ({ card, onOpen }) => (
  <li className="border-t border-line">
    <button type="button" onClick={onOpen} aria-label={`${card.property.displayName} 상세`} className="flex w-full flex-col py-2.5 text-left">
      <span className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-card-sm font-medium text-ink">{card.unitLabel}</span>
          {card.verifyNeedLabel && (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-m-chip font-semibold text-ink">
              <i aria-hidden="true" className="h-2 w-2 rounded-full bg-warn" />
              {card.verifyNeedLabel}
            </span>
          )}
        </span>
        <span className="min-w-0 truncate font-num text-m-sub tabular-nums text-ink-2">{card.tenantLine}</span>
      </span>
      {card.remain && !card.remain.upcoming && <RemainBar remain={card.remain} left={`${card.remain.endDate} 종료`} />}
      {card.remain?.upcoming && (
        <span className="mt-1 font-num text-tab tabular-nums text-ink-3">{card.remain.startDate} 시작</span>
      )}
    </button>
  </li>
);

// 단지 카드: 머리(건물 그림 44 타일 · 단지 이름 · n곳 · 공실 n) 아래 호실 줄.
const ComplexCard = ({ group, onOpen }) => (
  <li>
    <Card tone="app">
      <section aria-label={group.name}>
        <div className="flex items-center gap-3 pb-2">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-ground">
            <BuildingArt index={group.index} size={36} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-card font-semibold text-ink">{group.name}</span>
            <span className="block font-num text-m-label tabular-nums text-ink-3">
              {group.total}곳{group.vacant > 0 && ` · 공실 ${group.vacant}`}
            </span>
          </span>
        </div>
        <ul aria-label={`${group.name} 호실`}>
          {group.cards.map((card) => (
            <UnitRow key={card.id} card={card} onOpen={() => onOpen(card.id)} />
          ))}
        </ul>
      </section>
    </Card>
  </li>
);

// 임대인 앱 내 자산 (앱 C안: 흰 요약 카드 → 검색·거르기 → 단지별 흰 카드). 웹 내 부동산과 같은 호실 목록 API에, 홈과 같은 계약 목록을 붙인다.
// 권리자 인증은 부동산 상세에서 한다. 목록에는 인증이 필요한 호실에만 "● 인증 필요"를 둔다.
// 등록 직후 안내(history state notice)는 한 번만 보여 준다. topBar: 홈형 상단 바 props(아바타 등). 라우트가 넘긴다.
export const BuildingListPage = ({ topBar, onUnauthorized }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const goTo = useGoTo();
  const [notice] = useState(() => location.state?.notice ?? null);
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState(SEGMENTS.ALL);

  const hookOptions = { onUnauthorized };
  const properties = useGetPropertyList({ relation: 'OWNER', size: LIST_SIZE }, hookOptions);
  const contracts = useGetContractList(
    { status: 'UPCOMING,ACTIVE,EXPIRING_SOON', sort: 'endDate:asc', size: LIST_SIZE, activeOwnership: 'true' },
    hookOptions,
  );

  // 예전 소유 호실 수만 센다(1건만 받는다). 0이거나 아직 못 받았으면 줄을 두지 않는다.
  const formerTotal = useGetPropertyList({ relation: 'FORMER_OWNER', size: 1 }, hookOptions).data?.meta.total ?? 0;
  const cards = properties.data ? toAssetCards(properties.data.items, contracts.data?.items ?? [], getTodayKST()) : [];
  const counts = countSegments(cards);
  const groups = groupByComplex(filterAssets(cards, { query, segment }), cards);
  const goRegister = () => goTo('propertyRegister');

  return (
    <AppTabShell topBar={topBar}>
      <div className="flex flex-col gap-3">
        {notice && (
          <p role="status" className="rounded-input bg-accent-soft px-4 py-3 text-body font-medium text-accent-strong">
            {notice}
          </p>
        )}

        <div className="flex items-center justify-between gap-3">
          <h1 className="text-m-title font-bold text-ink">내 자산</h1>
          <Button size="h44" onClick={goRegister}>
            <Plus size={16} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
            등록
          </Button>
        </div>

        <label className="flex h-12 items-center gap-2 rounded-full border border-dash bg-surface px-4 focus-within:border-accent">
          <input
            type="search"
            aria-label="주소·단지명 검색"
            placeholder="주소·단지명 검색"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
          />
          <img src={searchIcon} alt="" width={18} height={18} />
        </label>

        {properties.data && cards.length > 0 && <SummaryCard counts={counts} />}

        {properties.data && cards.length > 0 && (
          <div role="group" aria-label="계약 상태" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {SEGMENT_OPTIONS.map((option) => (
              <FilterChip key={option.value} onGround selected={segment === option.value} onClick={() => setSegment(option.value)}>
                {option.label} <span className="font-num tabular-nums">{counts[option.value]}</span>
              </FilterChip>
            ))}
          </div>
        )}

        {properties.error && <NoticeBox>{properties.error.message}</NoticeBox>}
        {contracts.error && <NoticeBox>{contracts.error.message}</NoticeBox>}
        {!properties.data && !properties.error && <PageSkeleton variant="list" rows={4} className="rounded-panel bg-surface px-4 py-3" />}

        {properties.data && cards.length === 0 && (
          <Card tone="app">
            <section aria-label="부동산 없음" className="flex flex-col items-center gap-3 py-9 text-center">
              <p className="text-card font-semibold text-ink">등록한 부동산이 없어요</p>
              <p className="text-body text-ink-2">주소와 동·호를 입력해 첫 부동산을 등록해 보세요.</p>
              <Button size="h44" onClick={goRegister}>
                부동산 등록
              </Button>
            </section>
          </Card>
        )}

        {cards.length > 0 && groups.length === 0 && <p className="py-10 text-center text-body text-ink-3">조건에 맞는 부동산이 없어요</p>}

        {groups.length > 0 && (
          <ul aria-label="부동산 목록" className="flex flex-col gap-3">
            {groups.map((group) => (
              <ComplexCard key={group.id} group={group} onOpen={(propertyId) => goTo('propertyDetail', { propertyId })} />
            ))}
          </ul>
        )}

        {formerTotal > 0 && (
          <button
            type="button"
            onClick={() => goTo('properties', { relation: 'FORMER_OWNER' })}
            className="flex items-center gap-2.5 rounded-panel bg-transparent px-4 py-3.5 text-left text-card-sm font-semibold text-ink-2 shadow-[inset_0_0_0_1px_var(--dash)]"
          >
            <Clock size={18} aria-hidden="true" className="text-ink-3" />
            예전 소유 호실
            <span className="ml-auto font-num text-body font-normal tabular-nums text-ink-3">{formerTotal}곳</span>
            <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
          </button>
        )}
      </div>
    </AppTabShell>
  );
};
