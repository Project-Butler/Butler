import { useGetCommunityPollList } from '../../hooks/useGetCommunityPollList';
import { StatusDot } from '../CommunityLayout/StatusDot';
import { DdayText } from '../CommunityPoll/DdayBadge';
import { scopeLabel } from '../CommunityPoll/ScopeChip';
import { BRIEFING_ERROR_TEXT, BriefingLoading, BriefingNote } from './BriefingNote';
import { BriefingSection } from './BriefingSection';

export const BRIEFING_POLL_SIZE = 3;
export const BRIEFING_POLLS_EMPTY_TEXT = '아직 올라온 투표가 없습니다';

// 데이터 · 계산 — 앱 브리핑 카드도 같은 것을 쓴다(진행 중 먼저, 모자라면 마감으로 채움)
export const useBriefingPolls = ({ building }) => {
  const base = { legalDongCode: building.legalDongCode, complexId: building.complexId, size: BRIEFING_POLL_SIZE };
  const open = useGetCommunityPollList({ ...base, status: 'OPEN' });
  const openPolls = open.data?.pages[0]?.data ?? [];
  const needsClosed = open.isSuccess && openPolls.length < BRIEFING_POLL_SIZE;
  const closed = useGetCommunityPollList({ ...base, status: 'CLOSED', enabled: needsClosed });
  const polls = [...openPolls, ...((needsClosed && closed.data?.pages[0]?.data) || [])].slice(0, BRIEFING_POLL_SIZE);
  return { polls, isLoading: open.isPending || (needsClosed && closed.isPending), isError: open.isError };
};

// 브리핑 — 최근 투표: 진행 중인 것 먼저 최대 3개, 모자라면 최근 마감한 것으로 채운다.
// 같은 화면 "최근 게시글"과 같은 줄 목록(카드 안에 카드를 두지 않는다): 범위 · 제목(한 줄) · 참여 N명 · ● 참여함/미참여 · D-day.
// 줄을 누르면 투표 상세 — 미인증이면 서버가 선택지 · 결과를 주지 않아 잠금 화면이 된다.
export const BriefingPolls = ({ building, dongName, onOpen, onMore, className = '' }) => {
  const { polls, isLoading, isError } = useBriefingPolls({ building });

  let body;
  if (isLoading) body = <BriefingLoading />;
  else if (isError) body = <BriefingNote tone="error">{BRIEFING_ERROR_TEXT}</BriefingNote>;
  else if (polls.length === 0) body = <BriefingNote>{BRIEFING_POLLS_EMPTY_TEXT}</BriefingNote>;
  else {
    body = (
      <ul>
        {polls.map((poll) => (
          <li key={poll.id} className="border-t border-line">
            {/* 최근 게시글 줄과 같은 모양 — 회색 카드 안 줄이라 hover 는 흰 면, 범위는 칩 대신 글자 */}
            <button
              type="button"
              onClick={() => onOpen(poll.id)}
              className="flex w-full items-center gap-2.5 px-6 py-3 text-left hover:bg-surface"
            >
              <span className="flex-none whitespace-nowrap text-label font-semibold text-ink-2">{scopeLabel(poll.scope, dongName)}</span>
              <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{poll.title}</span>
              <span className="flex-none text-sub text-ink-3">
                참여 <span className="font-num tabular-nums">{poll.voteCount}</span>명
              </span>
              <StatusDot tone={poll.hasVoted ? 'ok' : 'muted'}>{poll.hasVoted ? '참여함' : '미참여'}</StatusDot>
              <DdayText closesAt={poll.closesAt} isClosed={poll.isClosed} />
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <BriefingSection title="최근 투표" scope={dongName} onMore={onMore} className={className}>
      {body}
    </BriefingSection>
  );
};
