import { useEffect, useRef, useState } from 'react';
import { Plus, SearchX, Vote } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { COMMUNITY_PATH } from '../routes';
import { Button } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetCommunityPoll } from '../hooks/useGetCommunityPoll';
import { useGetCommunityPollList } from '../hooks/useGetCommunityPollList';
import { getErrorMessage } from '../utils/getErrorMessage';
import { FilterChips } from '../components/CommunityBoard/FilterChips';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { EmptyState } from '../components/CommunityLayout/EmptyState';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { StatusDot } from '../components/CommunityLayout/StatusDot';
import { DdayText } from '../components/CommunityPoll/DdayBadge';
import { PollDisclaimer } from '../components/CommunityPoll/PollDisclaimer';
import { PollCreateModal } from '../components/CommunityPoll/PollCreateModal';
import { PollInspector } from '../components/CommunityPoll/PollInspector';
import { scopeLabel } from '../components/CommunityPoll/ScopeChip';
import { StatusSegment } from '../components/CommunityPoll/StatusSegment';
import { getBlockedMessage } from '../utils/communityBoardLabels';
import { splitRegionName } from '../utils/communityFormat';

const SCOPE_ALL = 'ALL';

// 투표 목록의 데이터 · 필터 · 이동(열기 · 만들기). 앱 투표 목록(app CommunityAppPollsPage)도 같은 것을 쓴다 — 동작이 PC 와 같게.
// openPoll · openCreate 는 투표 상세 · 투표 만들기 주소로 이동한다(앱 — 목록 → 상세 · 만들기가 화면 이동).
// 웹은 줄을 누르면 오른쪽 패널만 바꾸고, 투표 만들기는 목록 위 팝업이다(CommunityPollListPage).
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

// 칸 너비 — 머리 줄과 줄이 같은 값을 써서 칸 이름이 줄의 칸 위에 온다.
const VOTES_COLUMN = 'w-14 flex-none';
const MINE_COLUMN = 'w-20 flex-none';
const CLOSES_COLUMN = 'w-12 flex-none';

// 투표 한 줄(게시판 · 하우스 로그 · 유지보수 요청 줄과 같은 모양). 줄 선은 li 에, 칠 · 포커스는 안쪽 버튼에 둔다 —
// 버튼만 양옆으로 8px 넓혀(-mx-2 + 폭 1rem 더하기) 둥근 칠이 글자에 붙지 않게 하고, 줄 선은 틀 폭 그대로 둔다.
// w-[calc(100%+1rem)] 는 눈금에 없는 계산 폭이라 임의 값으로 둔다(하우스 로그 · 유지보수 요청 줄과 같은 값). 제목은 한 줄 말줄임.
const PollRow = ({ poll, dongName, isSelected, onSelect }) => (
  <li className="border-t border-line">
    <button
      type="button"
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => onSelect(poll.id)}
      className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-btn px-2 py-3 text-left text-body outline-none transition-colors focus-visible:bg-surface-2 ${
        isSelected ? 'bg-surface-2' : 'hover:bg-surface-2'
      }`}
    >
      <span className="w-20 flex-none truncate text-label font-semibold text-ink-2">{scopeLabel(poll.scope, dongName)}</span>
      <span className="min-w-0 flex-1 truncate font-semibold text-ink">{poll.title}</span>
      <span className={`${VOTES_COLUMN} whitespace-nowrap text-right text-label text-ink-3`}>
        <span className="font-num tabular-nums">{poll.voteCount}</span>명
      </span>
      <span className={MINE_COLUMN}>
        <StatusDot tone={poll.hasVoted ? 'ok' : 'muted'}>{poll.hasVoted ? '참여함' : '미참여'}</StatusDot>
      </span>
      <span className={`${CLOSES_COLUMN} text-right`}>
        <DdayText closesAt={poll.closesAt} isClosed={poll.isClosed} />
      </span>
    </button>
  </li>
);

// 투표 목록 화면(웹) — 왼쪽 목록 · 오른쪽 투표 상세 패널(게시판과 같은 두 칸).
// 도구 줄(두 칸 위 전체 폭): 범위 칩(전체 · 우리 단지 · 법정동) | 진행중/마감 칩(둘 다 공용 FilterChip) + 오른쪽 끝 [투표 만들기],
// 왼쪽 칸에 카드 없이 흰 바탕 위 목록(게시판 · 유지보수 요청 목록과 같은 머리 줄 · 줄 모양, PollRow), 그 아래 면책 문구(상시).
// 머리 줄 왼쪽은 고른 상태 이름 · 건수("진행 중인 투표 n건" — 유지보수 요청의 "처리할 요청 n건"처럼), 오른쪽은 칸 이름.
// 칸: 범위 · 제목 · 참여(N명) · 내 참여(● 참여함/미참여) · 마감(D-day / 마감). 줄 안이라 칩 대신 글자 · 점 + 글자.
// 필터는 주소 쿼리(?scope=COMPLEX|REGION&status=CLOSED)에 둔다. "우리 단지"는 현재 건물의 단지다.
// 만들기 버튼은 법정동 자격이 있을 때만(목록 meta canWrite).
// 줄을 누르면 화면 안에서 오른쪽 패널만 바꾼다(주소는 그대로). 고른 투표가 지금 필터에 없어도 패널은 그 투표를 보여 준다.
// 투표 만들기는 목록 위 팝업(PollCreateModal) — 뒤 목록 · 패널은 그대로 보인다.
// selectedPollId: 주소의 투표(/polls/:pollId) — 처음 열 투표이고, 주소가 바뀌면 그 투표로 맞춘다
//   (만들기 팝업 주소로 가거나 팝업을 닫고 돌아올 때는 지금 고른 투표를 그대로 둔다 — 팝업 뒤 패널이 그대로)
// isCreateOpen: 투표 만들기 팝업이 열렸는지 · onOpenCreate: 팝업 열기 · onCloseCreate: 팝업 닫기
// onSaved(만든 투표): 등록 뒤 · onPollDeleted: 투표를 지운 뒤(패널은 이 화면이 닫는다)
export const CommunityPollListPage = ({ frame, building, selectedPollId, isCreateOpen = false, onOpenCreate, onCloseCreate, onSaved, onPollDeleted }) => {
  const { scope, status, setFilter, list, polls, dongName, canWrite, blockedReason, scopeOptions } = usePollListState({
    frame,
    building,
  });
  const [selectedId, setSelectedId] = useState(selectedPollId ?? null);
  // syncedId: 마지막으로 맞춘 상세 주소의 투표. 팝업을 닫고 같은 상세 주소로 돌아와도 그 사이 고른 투표를 그대로 두고,
  // 다른 투표 주소(등록 뒤 새 투표 등)로 바뀔 때만 그 투표로 맞춘다.
  const [entry, setEntry] = useState({ pollId: selectedPollId, hasModal: isCreateOpen, syncedId: selectedPollId });
  if (entry.pollId !== selectedPollId || entry.hasModal !== isCreateOpen) {
    let { syncedId } = entry;
    if (!isCreateOpen && selectedPollId && selectedPollId !== syncedId) {
      setSelectedId(selectedPollId);
      syncedId = selectedPollId;
    } else if (!isCreateOpen && !selectedPollId && !entry.hasModal) {
      setSelectedId(null);
      syncedId = undefined;
    }
    setEntry({ pollId: selectedPollId, hasModal: isCreateOpen, syncedId });
  }
  // 마감된 투표의 주소로 들어오면 목록 상태도 "마감"으로 맞춰 고른 줄이 목록에 보이게 한다.
  // 주소의 투표마다 한 번만 — 그 뒤 사용자가 상태 칩을 바꾸면 그대로 둔다. 상세는 패널과 같은 조회라 요청이 늘지 않는다.
  const entryPoll = useGetCommunityPoll(isCreateOpen ? null : selectedPollId);
  const statusSyncedFor = useRef(null);
  useEffect(() => {
    if (!entryPoll.data || statusSyncedFor.current === selectedPollId) return;
    statusSyncedFor.current = selectedPollId;
    if (entryPoll.data.isClosed && status !== 'CLOSED') setFilter({ status: 'CLOSED' });
  }, [entryPoll.data, selectedPollId, status, setFilter]);
  // 닉네임이 없으면 닉네임 대화상자를 먼저 — 저장하면 투표 만들기 팝업이 열린다
  const openCreate = () => frame.nickname.ensure(onOpenCreate);

  const total = list.data?.pages[0]?.meta.total;

  return (
    <CommunityFrame frame={frame} section="polls" blockedReason={blockedReason}>
      {/* 도구 줄: 범위 칩 | 상태 칩 · 오른쪽 끝 [투표 만들기]. 칩 묶음 사이는 세로 선(게시판 "내 글"과 같은 모양) */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="투표 범위" options={scopeOptions} value={scope} onChange={(value) => setFilter({ scope: value })} />
        <div className="flex-none border-l border-line pl-3">
          <StatusSegment value={status} onChange={(value) => setFilter({ status: value })} />
        </div>
        {list.isSuccess && !canWrite && <span className="ml-auto text-sub text-ink-3">{getBlockedMessage(blockedReason, 'poll')}</span>}
        <Button size="h44" className={list.isSuccess && !canWrite ? '' : 'ml-auto'} onClick={openCreate} disabled={!list.isSuccess || !canWrite}>
          <Plus size={16} strokeWidth={2.2} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
          투표 만들기
        </Button>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-home">
        <section aria-label="투표 목록" className="min-w-0 space-y-5">
          {list.isPending && <LoadingStatus />}
          {list.isError && <NoticeBox>{getErrorMessage(list.error)}</NoticeBox>}

          {list.isSuccess && (
            <div>
              {/* 머리 줄(게시판 · 유지보수 요청 목록과 같은 모양): 왼쪽 고른 상태 이름 · 건수, 오른쪽은 줄과 같은 칸에 칸 이름.
                  0건이어도 남긴다. 머리 줄 아래 선은 첫 줄의 선 */}
              <div className="flex items-end gap-4 pb-2" data-testid="poll-list-head">
                <div className="flex min-w-0 flex-1 items-baseline gap-2">
                  <h2 className="text-section font-bold text-ink">{status === 'CLOSED' ? '마감된 투표' : '진행 중인 투표'}</h2>
                  {total !== undefined && <span className="font-num text-body tabular-nums text-ink-3">{total}건</span>}
                </div>
                <span className={`${VOTES_COLUMN} text-right text-label text-ink-3`}>참여</span>
                <span className={`${MINE_COLUMN} text-label text-ink-3`}>내 참여</span>
                <span className={`${CLOSES_COLUMN} text-right text-label text-ink-3`}>마감</span>
              </div>
              {polls.length === 0 ? (
                scope !== SCOPE_ALL ? (
                  <EmptyState icon={SearchX} title="조건에 맞는 투표가 없어요" description="범위나 진행 상태를 바꿔 보세요." />
                ) : (
                  <EmptyState icon={Vote} title={status === 'CLOSED' ? '마감된 투표가 없어요' : '진행 중인 투표가 없어요'} />
                )
              ) : (
                <>
                  <ul>
                    {polls.map((poll) => (
                      <PollRow key={poll.id} poll={poll} dongName={dongName} isSelected={poll.id === selectedId} onSelect={setSelectedId} />
                    ))}
                  </ul>
                  {/* 더 보기: 다른 웹 목록과 같은 끝 처리(위 선 + 16px, 44px 보조 버튼) */}
                  {list.hasNextPage && (
                    <div className="border-t border-line pt-4 text-center">
                      <Button variant="secondary" size="h44" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                        더 보기
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {/* 면책 문구(상시) — 도구 줄 아래 한 줄을 차지하지 않게 목록 아래로(왼쪽 칸) */}
          {list.isSuccess && <PollDisclaimer />}
        </section>
        <PollInspector
          pollId={selectedId}
          frame={frame}
          onClose={() => setSelectedId(null)}
          onDeleted={() => {
            setSelectedId(null);
            onPollDeleted?.();
          }}
        />
        {/* 팝업은 고정 위치라 두 칸 틀 안에 두어도 칸을 차지하지 않는다(화면 틀의 space-y 간격도 받지 않는다) */}
        {isCreateOpen && <PollCreateModal frame={frame} building={building} onClose={onCloseCreate} onSaved={onSaved} />}
      </div>
    </CommunityFrame>
  );
};
