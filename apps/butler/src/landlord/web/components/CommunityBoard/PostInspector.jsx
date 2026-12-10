import { useRef, useState } from 'react';
import { Flag, MessageSquareText, Pencil } from 'lucide-react';
import { Button, PageSkeleton, TextField } from '@butler/ui';
import { usePostDetailState } from '../../hooks/usePostDetailState';
import { getBlockedMessage, getCategoryLabel } from '../../utils/communityBoardLabels';
import { formatKstDateTime } from '../../utils/communityFormat';
import { getErrorMessage } from '../../utils/getErrorMessage';
import { EmptyState } from '../EmptyState/EmptyState';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { DetailPanel, PanelConfirmRow, PanelDeleteRow, PanelInfoRow, TextButton } from '../CommunityLayout/DetailPanel';
import { LockedCard } from '../CommunityLayout/LockedCard';
import { VerificationBadge } from '../CommunityLayout/VerificationBadge';
import { AuthorName } from '../CommunityNickname/AuthorName';
import { ReportDialog } from './ReportDialog';

const PANEL_LABEL = '글 상세';
const MAX_COMMENT_LENGTH = 1000; // CommunityComment.body VarChar(1000)

// 고른 글 한 편. 위에서부터 제목(+ 닫기) → 정보 줄(분류 · 작성자 · 작성일 · 댓글 수) → 선 아래 본문 → 댓글(목록 + 맨 아래 입력칸)
// → 맨 아래 버튼(내 글: 패널 폭 [수정] + 글자 버튼 "글 삭제" / 남의 글: 글자 버튼 "신고").
// 자격이 없어도 내 글·댓글 삭제는 된다(수정 · 댓글 등록 · 신고는 안 됨).
// 인증 전 미리보기(locked)면 서버가 본문 · 댓글을 주지 않는다 — 본문 자리에 잠금 안내, 신고 · 댓글 없음(정보 줄은 그대로).
const PostDetail = ({ postId, frame, building, heightMemo, onClose, onEdit, onDeleted }) => {
  const {
    post,
    data,
    canWrite,
    addComment,
    removeComment,
    removePost,
    draft,
    setDraft,
    isReportOpen,
    setIsReportOpen,
    isReported,
    setIsReported,
    actionError,
    submitComment,
    deleteCommentConfirmed,
    deletePostConfirmed,
  } = usePostDetailState({ postId, frame, building, onBack: onDeleted });
  // 확인 줄을 연 댓글(한 번에 하나)
  const [confirmingCommentId, setConfirmingCommentId] = useState(null);

  const title = data ? <h2 className="break-words pt-0.5 text-section font-bold text-ink">{data.title}</h2> : null;

  return (
    <DetailPanel label={PANEL_LABEL} head={title} onClose={onClose} heightMemo={heightMemo} holdHeight={post.isPending}>
      {post.isPending && <PageSkeleton variant="text" rows={4} />}
      {post.isError && <NoticeBox>{getErrorMessage(post.error)}</NoticeBox>}

      {data && (
        <>
          <dl className="mt-3">
            <PanelInfoRow label="분류">
              <span className="font-semibold">{getCategoryLabel(data.category)}</span>
            </PanelInfoRow>
            <PanelInfoRow label="작성자">
              <AuthorName nickname={data.authorNickname} label={data.authorLabel} truncateLabel={false} />
              {/* 글쓴이 표기 — 글은 인증을 마친 임대인만 쓴다 */}
              <VerificationBadge />
            </PanelInfoRow>
            <PanelInfoRow label="작성일">
              <span className="font-num font-medium tabular-nums text-ink-2">{formatKstDateTime(data.createdAt)}</span>
            </PanelInfoRow>
            {!data.locked && (
              <PanelInfoRow label="댓글">
                <span className="font-num font-medium tabular-nums text-ink-2">{data.commentCount}개</span>
              </PanelInfoRow>
            )}
          </dl>

          <div className="mt-4 border-t border-line pt-4">
            {data.locked ? (
              <LockedCard description="권리자 인증을 마치면 글 본문과 댓글을 볼 수 있어요" onVerify={frame.verify} />
            ) : (
              <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-ink">{data.body}</p>
            )}
          </div>

          {(isReported || actionError) && (
            <div className="mt-4 space-y-2">
              {isReported && <NoticeBox tone="info">신고가 접수되었습니다.</NoticeBox>}
              {actionError && <NoticeBox>{actionError}</NoticeBox>}
            </div>
          )}

          {!data.locked && (
            <section aria-labelledby="community-comments-title" className="mt-5 space-y-3 border-t border-line pt-4">
              <h3 id="community-comments-title" className="text-card-sm font-bold text-ink">
                댓글 <span className="font-num tabular-nums">{data.commentCount}</span>
              </h3>
              {data.comments.length > 0 && (
                <ul>
                  {data.comments.map((comment) => (
                    <li key={comment.id} className="border-t border-line py-3 first:border-t-0 first:pt-0">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                          <AuthorName nickname={comment.authorNickname} label={comment.authorLabel} truncateLabel={false} />
                          <span className="flex-none whitespace-nowrap font-num text-sub font-medium tabular-nums text-ink-3">
                            {formatKstDateTime(comment.createdAt)}
                          </span>
                        </span>
                        {comment.isMine && (
                          <TextButton onClick={() => setConfirmingCommentId(comment.id)} disabled={removeComment.isPending}>
                            삭제
                          </TextButton>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words text-body text-ink">{comment.body}</p>
                      {/* 댓글 삭제도 글 삭제처럼 패널 안 확인 줄에서 한 번 더 묻는다(브라우저 확인창 없음) */}
                      {confirmingCommentId === comment.id && (
                        <div className="mt-2">
                          <PanelConfirmRow
                            question="이 댓글을 삭제할까요? 삭제하면 되돌릴 수 없어요."
                            busy={removeComment.isPending}
                            onCancel={() => setConfirmingCommentId(null)}
                            onConfirm={async () => {
                              if (await deleteCommentConfirmed(comment.id)) setConfirmingCommentId(null);
                            }}
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={submitComment} className="flex items-start gap-2 border-t border-line pt-4">
                <TextField
                  className="min-w-0 flex-1"
                  aria-label="댓글"
                  placeholder="댓글을 입력하세요"
                  maxLength={MAX_COMMENT_LENGTH}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  disabled={!canWrite || addComment.isPending}
                  hint={canWrite ? undefined : getBlockedMessage(data.writeBlockedReason)}
                />
                <Button type="submit" className="h-12 flex-none" disabled={!canWrite || !draft.trim() || addComment.isPending}>
                  등록
                </Button>
              </form>
            </section>
          )}

          {/* 버튼은 패널 폭 전체(유지보수 요청 · 하우스 로그 패널과 같은 순서): 수정(주요) → 삭제(글자 버튼, 패널 안에서 한 번 더 묻는다).
              남의 글은 신고(글자 버튼) */}
          {(data.isMine || !data.locked) && (
            <div className="mt-5 space-y-2">
              {data.isMine ? (
                <>
                  <Button size="h44" className="w-full" onClick={() => onEdit(data.id)} disabled={!canWrite}>
                    <Pencil size={15} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
                    수정
                  </Button>
                  <PanelDeleteRow label="글 삭제" question="이 글을 삭제할까요? 삭제하면 되돌릴 수 없어요." busy={removePost.isPending} onConfirm={deletePostConfirmed} />
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  disabled={!canWrite || isReported}
                  className="mx-auto flex min-h-11 items-center gap-1.5 px-3 text-body font-semibold text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-ink-3"
                >
                  <Flag size={16} strokeWidth={2} aria-hidden="true" />
                  신고
                </button>
              )}
            </div>
          )}
        </>
      )}

      {isReportOpen && (
        <ReportDialog
          postId={postId}
          onClose={() => setIsReportOpen(false)}
          onDone={() => {
            setIsReportOpen(false);
            setIsReported(true);
          }}
        />
      )}
    </DetailPanel>
  );
};

// 게시판 목록 오른쪽 글 상세 패널 — 웹의 글 상세는 이것뿐이다(따로 된 상세 화면 없음). 목록과 한 화면에서 본문 · 댓글 · 신고 · 수정 · 삭제.
// postId: 고른 글(없으면 고르라는 빈 상태) · onClose: 패널 닫기(선택 해제) · onEdit(postId): 글 수정으로 · onDeleted: 글을 지운 뒤
// 글이 바뀌면 상태(쓰던 댓글 · 신고 접수 표시)를 새로 시작한다(key).
export const PostInspector = ({ postId, ...props }) => {
  // 직전 패널 높이 — 다른 항목을 받는 동안 패널이 줄지 않게(DetailPanel)
  const heightMemo = useRef(0);
  if (!postId) {
    return (
      <DetailPanel label={PANEL_LABEL} heightMemo={heightMemo}>
        <EmptyState icon={MessageSquareText} title="글을 고르세요" description="목록에서 글을 누르면 본문·댓글을 여기서 봐요." />
      </DetailPanel>
    );
  }
  return <PostDetail key={postId} postId={postId} heightMemo={heightMemo} {...props} />;
};
