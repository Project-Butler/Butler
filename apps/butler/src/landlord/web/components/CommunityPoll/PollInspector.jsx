import { useRef } from 'react';
import { Vote } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { usePollDetailState } from '../../hooks/usePollDetailState';
import { OptionRadio } from './OptionRadio';
import { formatKstDateTime } from '../../utils/communityFormat';
import { getErrorMessage } from '../../utils/getErrorMessage';
import { EmptyState } from '../EmptyState/EmptyState';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { DetailPanel, PanelDeleteRow, PanelInfoRow } from '../CommunityLayout/DetailPanel';
import { InfoParts } from '../CommunityLayout/InfoParts';
import { LockedCard } from '../CommunityLayout/LockedCard';
import { AuthorName } from '../CommunityNickname/AuthorName';
import { DdayBadge } from './DdayBadge';
import { PollDisclaimer } from './PollDisclaimer';
import { PollResults } from './PollResults';
import { scopeLabel } from './ScopeChip';

const PANEL_LABEL = '투표 상세';

const num = (value) => <span className="font-num font-medium tabular-nums">{value}</span>;

// 고른 투표 하나. 위에서부터 제목(+ 닫기) → 정보 줄(범위 · 마감 · 참여 · 만든 사람) → 설명 → 선 아래 참여 자격 안내
// → 선택지 · [투표하기](마감 뒤에는 결과) → 면책 문구 → 맨 아래 글자 버튼 "투표 삭제"(본인 · 참여 0명일 때만, 패널 안에서 한 번 더 묻는다).
// 범위는 회색 패널 위라 칩 대신 글자(회색 칩이 면과 같은 색이 된다).
// 마감 전에는 서버가 득표를 주지 않는다. 참여했으면 내 선택을 보여 주고 버튼은 "참여함 · N표"로 잠근다.
// 인증 전 미리보기(locked)면 서버가 선택지 · 내 참여 · 결과를 주지 않는다 — 선택지 자리에 잠금 안내.
const PollDetail = ({ pollId, frame, heightMemo, onClose, onDeleted }) => {
  const { poll, data, vote, removePoll, setSelected, selected, submit, deletePollConfirmed, eligibilityTarget, chosen } = usePollDetailState({
    pollId,
    onBack: onDeleted,
  });

  const title = data ? <h2 className="break-words pt-0.5 text-section font-bold text-ink">{data.title}</h2> : null;

  return (
    <DetailPanel label={PANEL_LABEL} head={title} onClose={onClose} heightMemo={heightMemo} holdHeight={poll.isPending}>
      {poll.isPending && <PageSkeleton variant="text" rows={4} />}
      {poll.isError && <NoticeBox>{getErrorMessage(poll.error)}</NoticeBox>}

      {data && (
        <>
          <dl className="mt-3">
            <PanelInfoRow label="범위">
              <span className="font-semibold">{scopeLabel(data.scope, data.region.dongName)}</span>
            </PanelInfoRow>
            <PanelInfoRow label="마감">
              <DdayBadge closesAt={data.closesAt} isClosed={data.isClosed} />
              <span className="font-num font-medium tabular-nums text-ink-2">{formatKstDateTime(data.closesAt)}</span>
            </PanelInfoRow>
            <PanelInfoRow label="참여">
              <span className="text-ink-2">{num(data.voteCount)}명</span>
            </PanelInfoRow>
            {/* 만든 사람 — 글 작성자와 같은 "닉네임 (괄호 표기)". 미리보기(locked)에는 서버가 주지 않는다 */}
            {data.authorLabel && (
              <PanelInfoRow label="만든 사람">
                <AuthorName nickname={data.authorNickname} label={data.authorLabel} truncateLabel={false} />
              </PanelInfoRow>
            )}
          </dl>
          {data.description && (
            <p className="mt-3 whitespace-pre-wrap break-keep text-body leading-relaxed text-ink-2">{data.description}</p>
          )}

          <div className="mt-4 space-y-1.5 border-t border-line pt-4">
            <p className="break-keep text-body text-ink">{eligibilityTarget} 임대인만 참여할 수 있는 투표입니다.</p>
            {!data.isClosed && !data.locked && !data.hasVoted && data.myUnitCount > 0 && (
              <p className="break-keep text-sub text-ink-2">
                인증한 호실 {num(data.myUnitCount)}개이므로 {num(data.myUnitCount)}표로 반영됩니다.
              </p>
            )}
          </div>

          <div className="mt-4">
            {data.locked ? (
              <LockedCard description="권리자 인증을 마치면 선택지를 보고 투표에 참여할 수 있어요" onVerify={frame.verify} />
            ) : data.isClosed ? (
              <div className="space-y-3">
                <PollResults
                  options={data.options}
                  voteCount={data.voteCount}
                  weightTotal={data.weightTotal}
                  myOptionId={data.myOptionId}
                  myWeight={data.myWeight}
                  onPanel
                />
                <div className="flex h-11 items-center justify-center rounded-btn border border-dashed border-dash bg-surface text-sub font-semibold text-ink-3">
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
                {data.canVote && <p className="text-sub text-ink-2">가진 표 {num(data.myWeight)}표를 한 선택지에 모두 반영합니다</p>}
                <Button size="h44" className="w-full" onClick={submit} disabled={!data.canVote || !selected || vote.isPending}>
                  {data.hasVoted ? (
                    <InfoParts parts={['참여함', <><span className="font-num tabular-nums">{data.myWeight}</span>표</>]} className="gap-x-1.5" />
                  ) : (
                    '투표하기'
                  )}
                </Button>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-line pt-3">
            <PollDisclaimer />
          </div>
          {/* 삭제는 맨 아래 글자 버튼, 패널 안에서 한 번 더 묻는다(글 상세 "글 삭제"와 같은 모양). 참여자가 생기면 지울 수 없다 */}
          {data.isMine && data.voteCount === 0 && (
            <div className="mt-3">
              <PanelDeleteRow label="투표 삭제" question="이 투표를 삭제할까요? 삭제하면 되돌릴 수 없어요." busy={removePoll.isPending} onConfirm={deletePollConfirmed} />
            </div>
          )}
          {removePoll.isError && (
            <div className="mt-3">
              <NoticeBox>{getErrorMessage(removePoll.error)}</NoticeBox>
            </div>
          )}
        </>
      )}
    </DetailPanel>
  );
};

// 투표 목록 오른쪽 투표 상세 패널 — 웹의 투표 상세는 이것뿐이다(따로 된 상세 화면 없음). 목록과 한 화면에서 선택지 · 참여 · 결과 · 삭제.
// pollId: 고른 투표(없으면 고르라는 빈 상태) · onClose: 패널 닫기(선택 해제) · onDeleted: 투표를 지운 뒤
// 투표가 바뀌면 상태(고르던 선택지)를 새로 시작한다(key).
export const PollInspector = ({ pollId, ...props }) => {
  // 직전 패널 높이 — 다른 항목을 받는 동안 패널이 줄지 않게(DetailPanel)
  const heightMemo = useRef(0);
  if (!pollId) {
    return (
      <DetailPanel label={PANEL_LABEL} heightMemo={heightMemo}>
        <EmptyState icon={Vote} title="투표를 고르세요" description="목록에서 투표를 누르면 선택지·결과를 여기서 봐요." />
      </DetailPanel>
    );
  }
  return <PollDetail key={pollId} pollId={pollId} heightMemo={heightMemo} {...props} />;
};
