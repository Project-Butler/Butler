import { CommunityCard } from '../CommunityLayout/CommunityCard';
import { StatusDot } from '../CommunityLayout/StatusDot';
import { DdayText } from './DdayBadge';
import { scopeLabel } from './ScopeChip';

// 투표 한 장(웹 투표 목록 · 브리핑 최근 투표): 범위 · D-day / 제목 / 참여 N명 · 내 참여. 카드 전체가 눌린다.
// 목록 안이라 색 칩 대신 글자 · 점 + 글자(design.md §8 — 12/1 결정 D3). 상세 화면은 칩 그대로(ScopeChip · DdayBadge). 앱 투표 줄(AppPollRow)도 같은 부품.
// 참여 인원은 투표의 참여자 수다(머리말에 두지 않는 "커뮤니티 인원 수"와는 다르다).
// onPanel: 브리핑처럼 회색 카드 안에 놓일 때 — 흰 면(테두리 없음). 아니면 흰 바탕 위 회색 카드(CommunityCard). hover 는 제목 밑줄
export const PollCard = ({ poll, dongName, onOpen, onPanel = false }) => {
  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-label font-semibold text-ink-2">{scopeLabel(poll.scope, dongName)}</span>
        <DdayText closesAt={poll.closesAt} isClosed={poll.isClosed} />
      </span>
      <h3 className="text-card-sm font-semibold group-hover:underline">{poll.title}</h3>
      <span className="mt-auto flex items-center justify-between gap-3 pt-1">
        <span className="text-label text-ink-3">
          참여 <span className="font-num tabular-nums">{poll.voteCount}</span>명
        </span>
        <StatusDot tone={poll.hasVoted ? 'ok' : 'muted'}>{poll.hasVoted ? '참여함' : '미참여'}</StatusDot>
      </span>
    </>
  );
  const pressable = 'group flex h-full w-full flex-col gap-2 p-5 text-left text-ink';
  return (
    <li>
      {onPanel ? (
        <button type="button" onClick={() => onOpen(poll.id)} className={`${pressable} rounded-btn bg-surface`}>
          {body}
        </button>
      ) : (
        <CommunityCard as="button" type="button" onClick={() => onOpen(poll.id)} className={pressable}>
          {body}
        </CommunityCard>
      )}
    </li>
  );
};
