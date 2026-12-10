import { useState } from 'react';
import { ExternalLink, Newspaper } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityComplexNewsList } from '../hooks/useGetCommunityComplexNewsList';
import { useGetCommunityNewsList } from '../hooks/useGetCommunityNewsList';
import { useGetCommunityNewsSidoList } from '../hooks/useGetCommunityNewsSidoList';
import { getErrorMessage } from '../utils/getErrorMessage';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { StatusDot } from '../components/CommunityLayout/StatusDot';
import { NewsListItem } from '../components/CommunityNews/NewsListItem';
import { formatKstShortDate, splitRegionName } from '../utils/communityFormat';
import { putComplexNewsFirst } from '../utils/communityNews';

// 뉴스 화면. 모든 단지가 같은 모양 — "우리 지역" · "전국 정책" 두 칸. 모바일의 하위 탭(우리 지역 / 전국 정책)을
// 없애고 나란히 둔다. 기사는 newsProvider.js(구글 뉴스 RSS)가 모아 제목 낱말로 거른 것(규칙은 서버 newsRules.js).
// 수집 주기 문구는 두지 않는다 — cron 일정이 등록되면 넣는다.
//
// 배치(다른 웹 목록 화면과 같게, grid-cols-home 1.95 : 1):
//   왼쪽 "우리 지역" — 카드 없이 흰 바탕 목록. 머리 줄 "우리 지역 {시·군·구} n건 │ 출처 · 날짜", 줄마다 위쪽 1px line,
//   "더 보기"는 위 선 + 44px 보조 버튼. 시·도 채움 묶음은 하우스 로그 달 머리처럼 글자 머리 + 같은 줄.
//   오른쪽 "전국 정책" — 회색 패널(rounded-card bg-surface-2 px-6 py-5). 좁은 칸이라 제목 두 줄 + 출처 · 날짜 줄(NewsListItem).
//   패널은 처음 5건만 보여 왼쪽 목록보다 짧게 둔다. 더 보기를 누르면 길어지므로 sticky 는 붙이지 않는다 — 붙이면 패널이
//   화면보다 길어졌을 때 새로 펼친 아래쪽이 왼쪽 목록 끝까지 내려가야 보인다(안쪽 스크롤도 두지 않는다).
//
// 왼쪽 "우리 지역": 맨 위에 우리 단지 기사(단지 이름이 제목에 들어간 기사) 최신순 최대 3건, 줄마다 "● 우리 단지"(점 + 글자).
// 그 아래 시·군·구 묶음(더 보기 누적) — 위에 올린 기사와 같은 기사는 서버가 빼서 준다(원문 주소 · 다듬은 제목). 단지 기사가 없거나 못 불러오면
// 시·군·구 묶음만 보인다(빈 안내 없음). 시·군·구 묶음의 최근 30일 기사가 5건 미만이면(서버가 meta.sidoFallback 으로
// 알려 준다) 아래에 시·도 채움 묶음(머리말 "서울 전체", 최대 10건, 더 보기 없음).

// 우리 지역 맨 위에 올리는 우리 단지 기사 수 — 단지 기사가 많은 재건축 단지에서도 동네 기사가 밀려나지 않게.
// 서버(newsRules LOCAL_COMPLEX_TOP)가 겹치는 기사를 빼고 건수를 셀 때 같은 값을 쓴다
const LOCAL_COMPLEX_NEWS_SIZE = 3;
// 웹에서 칸마다 처음 보이는(그리고 "더 보기"마다 붙는) 기사 수 — 20건씩이면 두 칸이 화면 세 장 넘게 길어진다. 앱은 기본(20) 그대로
const WEB_NEWS_PAGE_SIZE = 10;
// 오른쪽 패널에 처음 보이는(그리고 "더 보기"마다 늘어나는) 기사 수 — 좁은 칸은 한 건이 두 줄 제목이라 10건이면 왼쪽 목록보다 길어진다
const PANEL_STEP = 5;

// 왼쪽 목록과 머리 줄이 같이 쓰는 칸 폭: 제목(남는 폭) · 출처 · 날짜 · 바깥 링크 아이콘.
// 날짜는 월/일(하우스 로그 · 유지보수 요청 · 게시판 목록과 같은 표기 — 기사는 최근 30일 안이다)
const SOURCE_COL = 'w-36 flex-none';
const DATE_COL = 'w-16 flex-none text-right';

// 왼쪽 기사 한 줄(유지보수 요청 · 하우스 로그 줄과 같은 모양): 제목(두 줄까지) · 출처 · 날짜 · 아이콘. 줄 전체가 원문 링크(새 창).
// 줄 글자는 머리 줄과 같은 왼쪽 끝, hover 회색 면은 좌우 8px 넘친다(-mx-2 px-2). 우리 단지 기사는 제목 앞 "● 우리 단지".
const NewsRow = ({ item }) => (
  <li className="border-t border-line">
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group -mx-2 flex items-center gap-4 rounded-btn px-2 py-3 text-ink outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
    >
      <h3 className="line-clamp-2 min-w-0 flex-1 text-card-sm font-semibold">
        {item.isComplex && <StatusDot tone="accent" className="mr-2">우리 단지</StatusDot>}
        {item.title}
      </h3>
      <span className={`${SOURCE_COL} truncate text-label text-ink-3`}>{item.publisher}</span>
      <span className={`${DATE_COL} font-num text-label tabular-nums text-ink-3`}>{formatKstShortDate(item.publishedAt)}</span>
      <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" className="flex-none text-slot" />
    </a>
  </li>
);

const NewsRows = ({ items, label }) => (
  <ul aria-label={label}>
    {items.map((item) => (
      <NewsRow key={item.id} item={item} />
    ))}
  </ul>
);

// 더 보기: 다른 웹 목록과 같은 끝 처리(위 선 + 16px, 44px 보조 버튼)
const MoreButton = ({ show, onClick, disabled }) =>
  show && (
    <div className="border-t border-line pt-4 text-center">
      <Button variant="secondary" size="h44" onClick={onClick} disabled={disabled}>
        더 보기
      </Button>
    </div>
  );

// 서버 페이지를 그대로 붙이는 더 보기(왼쪽 목록)
const ListMoreButton = ({ list }) => (
  <MoreButton show={list.hasNextPage} onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage} />
);

// "우리 지역" 칸의 데이터 · 규칙(단지 기사 맨 위 · 중복 빼기 · 시·도 채움 · 기다렸다 함께 그리기 · 빈 상태).
// 앱 뉴스(app CommunityAppNewsPage)도 같은 것을 쓴다 — 규칙이 PC 와 같게.
// size: 한 번에 가져올 시·군·구 기사 수(주지 않으면 훅 기본값 — 앱)
export const useLocalNewsState = ({ building, size }) => {
  const list = useGetCommunityNewsList({ legalDongCode: building.legalDongCode, scope: 'SIGUNGU', size, complexId: building.complexId });
  const complexList = useGetCommunityComplexNewsList({ complexId: building.complexId, size: LOCAL_COMPLEX_NEWS_SIZE });
  const meta = list.data?.pages[0]?.meta;
  const sido = useGetCommunityNewsSidoList({ legalDongCode: building.legalDongCode, enabled: meta?.sidoFallback === true });
  const { items, sidoItems } = putComplexNewsFirst({
    complexItems: complexList.data?.pages[0]?.data,
    sigunguItems: list.data?.pages.flatMap((page) => page.data),
    sidoItems: (meta?.sidoFallback && sido.data?.data) || [],
    max: LOCAL_COMPLEX_NEWS_SIZE,
  });
  // 단지 기사를 기다렸다가 함께 그린다 — 지역 기사가 먼저 뜬 뒤 단지 기사가 위로 끼어들며 줄이 밀리지 않게
  const isReady = list.isSuccess && !complexList.isLoading;
  const isEmpty = isReady && items.length === 0 && sidoItems.length === 0 && !sido.isFetching;
  // 머리 줄 n건 = 서버가 센 우리 단지 기사 + 겹치는 것을 뺀 시·군·구 기사(보이는 줄과 같은 기준). 단지 기사를 못 받았으면 시·군·구 수
  const total = complexList.isSuccess ? (meta?.localTotal ?? meta?.total) : meta?.total;
  return { list, meta, items, sidoItems, isReady, isEmpty, total };
};

// 왼쪽 "우리 지역" 목록(카드 없음). n건 = 맨 위 우리 단지 기사 + 시·군·구 기사(같은 기사는 한 번, useLocalNewsState total)
const LocalNewsList = ({ building, sigunguName }) => {
  const { list, meta, items, sidoItems, isReady, isEmpty, total } = useLocalNewsState({ building, size: WEB_NEWS_PAGE_SIZE });
  const sigungu = meta?.region.sigunguName ?? sigunguName;

  return (
    <section aria-label="우리 지역" className="min-w-0">
      {/* 머리 줄(유지보수 요청 · 하우스 로그 목록과 같은 모양): 왼쪽 이름 · 범위 · 건수, 오른쪽은 줄과 같은 칸에 칸 이름 */}
      <div className="flex items-end gap-4 pb-2" data-testid="news-list-head">
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <h2 className="flex-none text-section font-bold text-ink">우리 지역</h2>
          {sigungu && <span className="truncate text-body text-ink-3">{sigungu}</span>}
          {isReady && total !== undefined && <span className="flex-none font-num text-body tabular-nums text-ink-3">{total}건</span>}
        </div>
        <span className={`${SOURCE_COL} text-label text-ink-3`}>출처</span>
        <span className={`${DATE_COL} text-label text-ink-3`}>날짜</span>
        <span aria-hidden="true" className="w-4 flex-none" />
      </div>
      {!list.isError && !isReady && <PageSkeleton variant="text" rows={4} className="pt-2" />}
      {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}
      {isEmpty && <EmptyState icon={Newspaper} title="수집된 기사가 없습니다." />}
      {isReady && !isEmpty && (
        <>
          {items.length > 0 ? (
            <NewsRows items={items} label={`${meta.region.sigunguName} 기사`} />
          ) : (
            <p className="border-t border-line py-10 text-center text-body text-ink-3">최근 기사가 없어요</p>
          )}
          <ListMoreButton list={list} />
          {sidoItems.length > 0 && (
            <section aria-label={`${meta.region.sidoLabel} 전체`}>
              {/* 묶음 머리는 하우스 로그 달 머리와 같은 글자 머리 */}
              <h3 className="pb-1.5 pt-4 text-body font-semibold text-ink-2">{meta.region.sidoLabel} 전체</h3>
              <NewsRows items={sidoItems} label={`${meta.region.sidoLabel} 전체 기사`} />
            </section>
          )}
        </>
      )}
    </section>
  );
};

// 오른쪽 "전국 정책" 회색 패널. 좁은 칸이라 기사 줄은 제목 두 줄 + 출처 · 날짜(NewsListItem).
// 받기는 왼쪽과 같은 10건씩, 보이기는 5건씩 — 더 보기는 받아 둔 것을 먼저 펼치고, 다 보였으면 다음 페이지를 받는다.
const NationwideNewsPanel = ({ building }) => {
  const list = useGetCommunityNewsList({ legalDongCode: building.legalDongCode, scope: 'NATIONWIDE', size: WEB_NEWS_PAGE_SIZE });
  const [visibleCount, setVisibleCount] = useState(PANEL_STEP);
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];
  const hasHidden = items.length > visibleCount;
  const showMore = () => {
    if (!hasHidden) list.fetchNextPage();
    setVisibleCount((count) => count + PANEL_STEP);
  };
  return (
    <CommunityCard as="section" aria-label="전국 정책" className="px-6 py-5">
      <h2 className="pb-3 text-section font-bold text-ink">전국 정책</h2>
      {list.isPending && <PageSkeleton variant="text" rows={4} />}
      {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}
      {list.isSuccess &&
        (items.length > 0 ? (
          <>
            <ul aria-label="전국 정책 기사">
              {items.slice(0, visibleCount).map((item) => (
                <NewsListItem key={item.id} item={item} />
              ))}
            </ul>
            <MoreButton show={hasHidden || list.hasNextPage} onClick={showMore} disabled={list.isFetchingNextPage} />
          </>
        ) : (
          <p className="border-t border-line py-10 text-center text-body text-ink-3">수집된 기사가 없어요</p>
        ))}
    </CommunityCard>
  );
};

export const CommunityNewsPage = ({ frame, building }) => {
  const { sigungu } = splitRegionName(building.regionName);
  return (
    <CommunityFrame frame={frame} section="news">
      <div className="grid items-start gap-7 lg:grid-cols-home">
        <LocalNewsList building={building} sigunguName={sigungu} />
        {/* 건물을 바꾸면 펼친 수를 처음(5건)으로 */}
        <NationwideNewsPanel key={building.complexId} building={building} />
      </div>
    </CommunityFrame>
  );
};
