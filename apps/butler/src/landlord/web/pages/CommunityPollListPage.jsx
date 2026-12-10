import { Plus, Vote } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { COMMUNITY_PATH } from '../routes';
import { Button } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityPollList } from '../hooks/useGetCommunityPollList';
import { getErrorMessage } from '../utils/getErrorMessage';
import { FilterChips } from '../components/CommunityBoard/FilterChips';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { PollCard } from '../components/CommunityPoll/PollCard';
import { PollDisclaimer } from '../components/CommunityPoll/PollDisclaimer';
import { StatusSegment } from '../components/CommunityPoll/StatusSegment';
import { getBlockedMessage } from '../utils/communityBoardLabels';
import { splitRegionName } from '../utils/communityFormat';

const SCOPE_ALL = 'ALL';

// 투표 목록의 데이터 · 필터 · 이동(열기 · 만들기). 앱 투표 목록(app CommunityAppPollsPage)도 같은 것을 쓴다 — 동작이 PC 와 같게.
export const usePollListState = ({ frame, building }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = ['COMPLEX', 'REGION'].includes(searchParams.get('scope')) ? searchParams.get('scope') : SCOPE_ALL;
  const status = searchParams.get('status') === 'CLOSED' ? 'CLOSED' : 'OPEN';
  const list = useGetCommunityPollList({
    legalDongCode: building.legalDongCode,
    scope: scope === SCOPE_ALL ? undefined : scope,
    status,
    complexId: building.complexId,
  });

  const firstMeta = list.data?.pages[0]?.meta;
  const dongName = firstMeta?.region.dongName ?? splitRegionName(building.regionName).dong;
  const canWrite = firstMeta?.canWrite ?? false;
  const blockedReason = firstMeta?.writeBlockedReason ?? null;
  const polls = list.data?.pages.flatMap((page) => page.data) ?? [];

  // 기본값(전체·진행중)은 주소에 쓰지 않는다.
  const setFilter = (next) => {
    const filter = { scope, status, ...next };
    const query = new URLSearchParams();
    if (filter.scope !== SCOPE_ALL) query.set('scope', filter.scope);
    if (filter.status === 'CLOSED') query.set('status', 'CLOSED');
    setSearchParams(query, { replace: true });
  };
  const scopeOptions = [
    { value: SCOPE_ALL, label: '전체' },
    { value: 'COMPLEX', label: '우리 단지' },
    { value: 'REGION', label: dongName || '법정동' },
  ];
  // 닉네임이 없으면 닉네임 대화상자를 먼저 — 저장하면 투표 만들기로 간다
  const openCreate = () => frame.nickname.ensure(() => navigate(`${COMMUNITY_PATH}/polls/new`));
  const openPoll = (id) => navigate(`${COMMUNITY_PATH}/polls/${id}`);
  return { scope, status, setFilter, list, polls, dongName, canWrite, blockedReason, scopeOptions, openCreate, openPoll };
};

// 투표 목록 화면.
// 도구 줄: 범위 칩(전체 · 우리 단지 · 법정동) | 진행중/마감 칩(둘 다 공용 FilterChip) + 오른쪽 끝 [투표 만들기],
// 흰 바탕 위 회색 카드 두 칸(카드 안은 칩 대신 글자 · 점 + 글자 — PollCard), 맨 아래 면책 문구(상시).
// 필터는 주소 쿼리(?scope=COMPLEX|REGION&status=CLOSED)에 둔다. "우리 단지"는 현재 건물의 단지다.
// 만들기 버튼은 법정동 자격이 있을 때만(목록 meta canWrite).
export const CommunityPollListPage = ({ frame, building }) => {
  const { scope, status, setFilter, list, polls, dongName, canWrite, blockedReason, scopeOptions, openCreate, openPoll } = usePollListState({
    frame,
    building,
  });

  return (
    <CommunityFrame frame={frame} section="polls" blockedReason={blockedReason}>
      {/* 도구 줄: 범위 칩 | 상태 칩 · 오른쪽 끝 [투표 만들기]. 칩 묶음 사이는 세로 선(게시판 "내 글"과 같은 모양) */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="투표 범위" options={scopeOptions} value={scope} onChange={(value) => setFilter({ scope: value })} />
        <div className="flex-none border-l border-line pl-3">
          <StatusSegment value={status} onChange={(value) => setFilter({ status: value })} />
        </div>
        {list.isSuccess && !canWrite && <span className="ml-auto text-sub text-ink-3">{getBlockedMessage(blockedReason, 'poll')}</span>}
        <Button className={list.isSuccess && !canWrite ? '' : 'ml-auto'} onClick={openCreate} disabled={!list.isSuccess || !canWrite}>
          <Plus size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
          투표 만들기
        </Button>
      </div>

      {list.isPending && <LoadingStatus />}
      {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}

      {list.isSuccess &&
        (polls.length === 0 ? (
          <EmptyState icon={Vote} title={status === 'CLOSED' ? '마감된 투표가 없습니다.' : '진행 중인 투표가 없습니다.'} />
        ) : (
          <>
            <ul aria-label="투표" className="grid gap-5 lg:grid-cols-2">
              {polls.map((poll) => (
                <PollCard key={poll.id} poll={poll} dongName={dongName} onOpen={openPoll} />
              ))}
            </ul>
            {list.hasNextPage && (
              <div className="text-center">
                <Button variant="secondary" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                  더 보기
                </Button>
              </div>
            )}
          </>
        ))}
      {/* 면책 문구(상시) — 도구 줄 아래 한 줄을 차지하지 않게 목록 아래로(#410 · #413 "설명은 아래로") */}
      {list.isSuccess && <PollDisclaimer />}
    </CommunityFrame>
  );
};
