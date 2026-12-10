import { useState } from 'react';
import { Button } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useDeleteCommunityPoll } from '../hooks/useDeleteCommunityPoll';
import { useGetCommunityPoll } from '../hooks/useGetCommunityPoll';
import { usePostCommunityVote } from '../hooks/usePostCommunityVote';
import { getErrorMessage } from '../utils/getErrorMessage';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { LockedCard } from '../components/CommunityLayout/LockedCard';
import { DdayBadge } from '../components/CommunityPoll/DdayBadge';
import { ScopeChip } from '../components/CommunityPoll/ScopeChip';
import { PollDisclaimer } from '../components/CommunityPoll/PollDisclaimer';
import { PollResults } from '../components/CommunityPoll/PollResults';
import { AuthorName } from '../components/CommunityNickname/AuthorName';
import { formatKstDateTime } from '../utils/communityFormat';
import { InfoParts } from '../components/CommunityLayout/InfoParts';

// 선택지 한 줄: 원형 라디오 + 문구, 고르면 accent-soft 바탕 + accent 테두리. 높이 48 이상(긴 선택지는 줄을 바꾼다)
export const OptionRadio = ({ option, checked, disabled, onChange }) => (
  <label
    className={`flex min-h-12 items-center gap-3 rounded-btn border px-3.5 py-3 text-body font-medium text-ink ${
      checked ? 'border-accent bg-accent-soft' : 'border-dash bg-surface'
    } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 flex-none items-center justify-center rounded-full border-2 bg-surface ${
        checked ? 'border-accent' : 'border-dash'
      }`}
    >
      {checked && <i className="block h-2.5 w-2.5 rounded-full bg-accent" />}
    </span>
    <input
      type="radio"
      name="community-poll-option"
      value={option.id}
      checked={checked}
      disabled={disabled}
      onChange={() => onChange(option.id)}
      className="sr-only"
    />
    <span>{option.label}</span>
  </label>
);

// 투표 상세 · 참여 화면(웹 홈과 같은 2열 1.95 : 1).
// 왼쪽(카드 없이 흰 바탕)에 질문 · 선택지 · [투표하기] 또는 결과(마감 뒤 표 수 · 비율 막대), 오른쪽 회색 카드에 자격 안내
// (참여 범위 · 내 표 수 · 마감 시각 · 면책 문구)와 그 아래 삭제(본인 · 참여 0명일 때만).
// 투표권 = 범위 안 인증 호실 수: 한 사람 한 번, 가진 표를 한 선택지에 모두.
// 마감 전에는 서버가 득표를 주지 않는다. 참여했으면 내 선택을 보여 주고 버튼은 "참여함 · N표"로 잠근다.
// 인증 전 미리보기(locked)면 서버가 선택지 · 내 참여 · 결과를 주지 않는다 — 질문 · 범위 · 마감 · 참여 인원 아래에 잠금 카드.
// 투표 상세의 데이터 · 고르기 · 참여 · 지우기. 앱 투표 상세(app CommunityAppPollDetailPage)도 같은 것을 쓴다 — 동작이 PC 와 같게.
export const usePollDetailState = ({ pollId, onBack }) => {
  const poll = useGetCommunityPoll(pollId);
  const vote = usePostCommunityVote();
  const removePoll = useDeleteCommunityPoll();
  const [selected, setSelected] = useState(null);
  const data = poll.data;

  const submit = async () => {
    try {
      await vote.mutateAsync({ pollId, optionId: selected });
    } catch {
      // 오류는 vote.error 로 아래에 보여 준다(이미 참여 409, 마감 409, 자격 403 포함)
    }
  };

  // 등록자 본인이고 참여자가 0명일 때만 지울 수 있다(서버가 같은 규칙으로 막는다).
  const deletePoll = async () => {
    if (!window.confirm('이 투표를 삭제할까요?')) return;
    try {
      await removePoll.mutateAsync(pollId);
      onBack();
    } catch {
      // 오류는 removePoll.error 로 아래에 보여 준다(그사이 누가 참여했으면 409)
    }
  };

  const eligibilityTarget = data?.scope === 'COMPLEX' ? data.complexName : data?.region.dongName;
  const chosen = data?.hasVoted ? data.myOptionId : selected;
  return { poll, data, vote, removePoll, setSelected, selected, submit, deletePoll, eligibilityTarget, chosen };
};

export const CommunityPollDetailPage = ({ pollId, frame, onBack }) => {
  const { poll, data, vote, removePoll, setSelected, selected, submit, deletePoll, eligibilityTarget, chosen } = usePollDetailState({
    pollId,
    onBack,
  });
  const num = (value) => <span className="font-num font-medium tabular-nums">{value}</span>;

  return (
    <CommunityFrame frame={frame} section="polls" blockedReason={data?.writeBlockedReason ?? null} onBack={onBack}>
      {poll.isPending && <LoadingStatus />}
      {poll.isError && <NoticeBox>{getErrorMessage(poll.error)}</NoticeBox>}

      {data && (
        <div className="grid items-start gap-7 lg:grid-cols-home">
          <div className="space-y-5">
            <div className="space-y-2">
              <ScopeChip scope={data.scope} dongName={data.region.dongName} size="md" />
              <h2 className="break-words text-section font-bold text-ink">{data.title}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <DdayBadge closesAt={data.closesAt} isClosed={data.isClosed} />
                <span className="text-sub text-ink-3">참여 {num(data.voteCount)}명</span>
                {/* 만든 사람 — 글 작성자와 같은 "닉네임 (괄호 표기)". 미리보기(locked)에는 서버가 주지 않는다 */}
                {data.authorLabel && <AuthorName nickname={data.authorNickname} label={data.authorLabel} />}
              </div>
            </div>
            {data.description && (
              <p className="whitespace-pre-wrap break-keep text-body leading-relaxed text-ink-2">{data.description}</p>
            )}

            {data.locked ? null : data.isClosed ? (
              <div className="space-y-3">
                <PollResults
                  options={data.options}
                  voteCount={data.voteCount}
                  weightTotal={data.weightTotal}
                  myOptionId={data.myOptionId}
                  myWeight={data.myWeight}
                />
                <div className="flex h-11 items-center justify-center rounded-btn border border-dashed border-dash bg-surface-2 text-sub font-semibold text-ink-3">
                  마감된 투표입니다
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">선택지</legend>
                  {data.options.map((option) => (
                    <OptionRadio
                      key={option.id}
                      option={option}
                      checked={chosen === option.id}
                      disabled={!data.canVote || vote.isPending}
                      onChange={setSelected}
                    />
                  ))}
                </fieldset>
                {vote.isError && <NoticeBox>{getErrorMessage(vote.error)}</NoticeBox>}
                <div className="flex flex-col items-end gap-2">
                  {data.canVote && (
                    <p className="text-sub text-ink-2">가진 표 {num(data.myWeight)}표를 한 선택지에 모두 반영합니다</p>
                  )}
                  <Button onClick={submit} disabled={!data.canVote || !selected || vote.isPending}>
                    {data.hasVoted ? (
                      <InfoParts parts={['참여함', <><span className="font-num tabular-nums">{data.myWeight}</span>표</>]} className="gap-x-1.5" />
                    ) : (
                      '투표하기'
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {data.locked && (
            <div className="lg:col-start-1">
              <LockedCard description="권리자 인증을 마치면 선택지를 보고 투표에 참여할 수 있어요" onVerify={frame.verify} />
            </div>
          )}

          <div className="space-y-3 lg:col-start-2 lg:row-start-1">
            <CommunityCard className="space-y-3 px-6 py-5">
              <p className="break-keep text-body text-ink">{eligibilityTarget} 임대인만 참여할 수 있는 투표입니다.</p>
              {!data.isClosed && !data.locked && !data.hasVoted && data.myUnitCount > 0 && (
                <p className="break-keep text-sub text-ink-2">
                  인증한 호실 {num(data.myUnitCount)}개이므로 {num(data.myUnitCount)}표로 반영됩니다.
                </p>
              )}
              <p className="text-sub text-ink-2">
                <span className="font-num font-medium tabular-nums">{formatKstDateTime(data.closesAt)}</span> 마감
              </p>
              <div className="border-t border-line pt-3">
                <PollDisclaimer />
              </div>
              {/* 처리 버튼은 패널 안 아래(글 상세 "수정 · 삭제"와 같은 줄). 참여자가 생기면 지울 수 없다 */}
              {data.isMine && data.voteCount === 0 && (
                <div className="flex gap-4 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={deletePoll}
                    disabled={removePoll.isPending}
                    className="inline-flex h-8 items-center text-label font-semibold text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    삭제
                  </button>
                </div>
              )}
            </CommunityCard>
            {removePoll.isError && <NoticeBox>{getErrorMessage(removePoll.error)}</NoticeBox>}
          </div>
        </div>
      )}
    </CommunityFrame>
  );
};
