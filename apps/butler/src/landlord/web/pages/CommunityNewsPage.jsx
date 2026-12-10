import { Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityComplexNewsList } from '../hooks/useGetCommunityComplexNewsList';
import { useGetCommunityNewsList } from '../hooks/useGetCommunityNewsList';
import { useGetCommunityNewsSidoList } from '../hooks/useGetCommunityNewsSidoList';
import { getErrorMessage } from '../utils/getErrorMessage';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { NewsListItem } from '../components/CommunityNews/NewsListItem';
import { splitRegionName } from '../utils/communityFormat';
import { putComplexNewsFirst } from '../utils/communityNews';

// 뉴스 화면. 모든 단지가 같은 모양 — "우리 지역" · "전국 정책" 두 칸(PC 명세 4절). 모바일의 하위 탭(우리 지역 / 전국 정책)을
// 없애고 나란히 둔다. 기사는 newsProvider.js(구글 뉴스 RSS)가 모아 제목 낱말로 거른 것(규칙은 서버 newsRules.js).
// 수집 주기 문구는 두지 않는다 — cron 일정이 등록되면 넣는다.
//
// 두 칸은 흰 바탕 위 회색 카드(W-콘텐츠, 12/1 결정 D7) — 머리 제목 18/700 + 보조 14 ink-3, 기사 줄마다 위쪽 1px line.
//
// 왼쪽 "우리 지역": 맨 위에 우리 단지 기사(단지 이름이 제목에 들어간 기사) 최신순 최대 3건, 줄마다 "● 우리 단지"(점 + 글자).
// 그 아래 시·군·구 묶음(더 보기 누적) — 위에 올린 기사와 원문 주소가 같은 기사는 뺀다. 단지 기사가 없거나 못 불러오면
// 시·군·구 묶음만 보인다(빈 안내 없음). 시·군·구 묶음의 최근 30일 기사가 5건 미만이면(서버가 meta.sidoFallback 으로
// 알려 준다) 아래에 시·도 채움 묶음(머리말 "서울 전체", 최대 10건, 더 보기 없음).

// 우리 지역 맨 위에 올리는 우리 단지 기사 수 — 단지 기사가 많은 재건축 단지에서도 동네 기사가 밀려나지 않게
const LOCAL_COMPLEX_NEWS_SIZE = 3;
// 웹에서 칸마다 처음 보이는(그리고 "더 보기"마다 붙는) 기사 수 — 20건씩이면 두 칸이 화면 세 장 넘게 길어졌다(12/10 점검, #433). 앱은 기본(20) 그대로
const WEB_NEWS_PAGE_SIZE = 10;

const NewsList = ({ items, label }) => (
  <ul aria-label={label} className="px-6">
    {items.map((item) => (
      <NewsListItem key={item.id} item={item} isComplex={item.isComplex} />
    ))}
  </ul>
);

const MoreButton = ({ list }) =>
  list.hasNextPage && (
    <div className="border-t border-line p-4 text-center">
      <Button variant="secondary" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
        더 보기
      </Button>
    </div>
  );

const CardEmpty = ({ children }) => <p className="px-6 py-10 text-center text-body text-ink-3">{children}</p>;

// 회색 카드 안이라 뼈대는 카드 없는 글 줄 모양(LoadingStatus 는 카드째 그려 카드 안 카드가 된다)
const CardLoading = () => <PageSkeleton variant="text" rows={4} className="px-6 pb-6 pt-2" />;

// 기사 카드 한 칸(회색 카드): 머리(제목 18/700 + 보조 글 14 ink-3) + 내용. 줄은 카드 끝까지 닿고 첫 줄 위에도 line.
const NewsCard = ({ title, sub, children }) => (
  <CommunityCard className="overflow-hidden">
    <div className="flex items-baseline gap-2 px-6 pb-3 pt-5">
      <h2 className="text-section font-bold text-ink">{title}</h2>
      {sub && <span className="text-body text-ink-3">{sub}</span>}
    </div>
    {children}
  </CommunityCard>
);

// "우리 지역" 칸의 데이터 · 규칙(단지 기사 맨 위 · 중복 빼기 · 시·도 채움 · 기다렸다 함께 그리기 · 빈 상태).
// 앱 뉴스(app CommunityAppNewsPage)도 같은 것을 쓴다 — 규칙이 PC 와 같게.
// size: 한 번에 가져올 시·군·구 기사 수(주지 않으면 훅 기본값 — 앱)
export const useLocalNewsState = ({ building, size }) => {
  const list = useGetCommunityNewsList({ legalDongCode: building.legalDongCode, scope: 'SIGUNGU', size });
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
  return { list, meta, items, sidoItems, isReady, isEmpty };
};

const LocalNewsCard = ({ building, sigunguName }) => {
  const { list, meta, items, sidoItems, isReady, isEmpty } = useLocalNewsState({ building, size: WEB_NEWS_PAGE_SIZE });

  return (
    <NewsCard title="우리 지역" sub={meta?.region.sigunguName ?? sigunguName}>
      {!list.isError && !isReady && <CardLoading />}
      {list.isError && <NoticeBox className="m-5">{getErrorMessage(list.error)}</NoticeBox>}
      {isEmpty && <CardEmpty>수집된 기사가 없습니다.</CardEmpty>}
      {isReady && !isEmpty && (
        <>
          {items.length > 0 ? (
            <NewsList items={items} label={`${meta.region.sigunguName} 기사`} />
          ) : (
            <CardEmpty>최근 기사가 없습니다.</CardEmpty>
          )}
          <MoreButton list={list} />
          {sidoItems.length > 0 && (
            <section className="border-t border-line">
              {/* 회색 카드 안이라 회색 띠 대신 글자만 */}
              <h3 className="px-6 pb-2 pt-4 text-label font-semibold text-ink-2">{meta.region.sidoLabel} 전체</h3>
              <NewsList items={sidoItems} label={`${meta.region.sidoLabel} 전체 기사`} />
            </section>
          )}
        </>
      )}
    </NewsCard>
  );
};

const NationwideNewsCard = ({ building }) => {
  const list = useGetCommunityNewsList({ legalDongCode: building.legalDongCode, scope: 'NATIONWIDE', size: WEB_NEWS_PAGE_SIZE });
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <NewsCard title="전국 정책">
      {list.isPending && <CardLoading />}
      {list.isError && <NoticeBox className="m-5">{getErrorMessage(list.error)}</NoticeBox>}
      {list.isSuccess &&
        (items.length > 0 ? (
          <>
            <NewsList items={items} label="전국 정책 기사" />
            <MoreButton list={list} />
          </>
        ) : (
          <CardEmpty>수집된 기사가 없습니다.</CardEmpty>
        ))}
    </NewsCard>
  );
};

export const CommunityNewsPage = ({ frame, building }) => {
  const { sigungu } = splitRegionName(building.regionName);
  return (
    <CommunityFrame frame={frame} section="news">
      <div className="grid items-start gap-7 lg:grid-cols-2">
        <LocalNewsCard building={building} sigunguName={sigungu} />
        <NationwideNewsCard building={building} />
      </div>
    </CommunityFrame>
  );
};
