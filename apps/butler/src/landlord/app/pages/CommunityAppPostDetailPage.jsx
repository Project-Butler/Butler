import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button, TextField } from '@butler/ui';
import { CategoryChip } from '../../web/components/CommunityBoard/CategoryChip';
import { ReportDialog } from '../../web/components/CommunityBoard/ReportDialog';
import { LoadingStatus } from '../../web/components/CommunityLayout/LoadingStatus';
import { VerificationBadge } from '../../web/components/CommunityLayout/VerificationBadge';
import { AuthorName } from '../../web/components/CommunityNickname/AuthorName';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { usePostDetailState } from '../../web/hooks/usePostDetailState';
import { getBlockedMessage } from '../../web/utils/communityBoardLabels';
import { formatKstDateTime } from '../../web/utils/communityFormat';
import { getErrorMessage } from '../../web/utils/getErrorMessage';
import { AppNote } from '../components/CommunityApp/AppCard';
import { AppTextButton } from '../components/CommunityApp/AppControls';
import { AppDeleteSheet } from '../components/CommunityApp/AppDeleteSheet';
import { AppLockedNotice } from '../components/CommunityApp/AppLockedNotice';
import { CommunityAppSubFrame } from '../components/CommunityApp/CommunityAppFrame';

const MAX_COMMENT_LENGTH = 1000; // CommunityComment.body VarChar(1000) — 웹 글 상세 패널과 같다

// 앱 글 상세 — 웹 글 상세 패널(PostInspector)의 휴대폰 배치. 데이터 · 댓글 쓰기/지우기 · 글 지우기 · 신고 · 닉네임 확인은
// 웹과 같은 훅(usePostDetailState), 문구도 같다. 배치만:
//   주제별 흰 카드 — 글 카드(제목 18/700 · 분류 · 작성자 / 인증 칩 · 날짜 · 오른쪽 끝 신고(수정 · 삭제) → 선 아래 본문) → 댓글 카드
//   신고(수정 · 삭제)는 제목을 좁히지 않게 작성일 줄 오른쪽 끝에 작은 버튼으로. 잠금(미인증)은 글 카드 아래 작은 안내 카드. 신고는 아래 시트(같은 문구)
//   [등록]은 댓글 카드 안 입력 옆에 둔다(하단 고정 버튼으로 옮기지 않음 — 입력과 떨어지면 무엇을 등록하는지 흐려진다)
export const CommunityAppPostDetailPage = ({ postId, frame, building, onBack, onEdit }) => {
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
  } = usePostDetailState({ postId, frame, building, onBack });
  // 삭제 확인 시트: null · { kind: 'post' } · { kind: 'comment', commentId }
  const [deleting, setDeleting] = useState(null);

  return (
    <CommunityAppSubFrame frame={frame} blockedReason={data?.writeBlockedReason ?? null}>
      {post.isPending && <LoadingStatus />}
      {post.isError && (
        <div className="overflow-hidden rounded-panel bg-surface">
          <AppNote tone="error">{getErrorMessage(post.error)}</AppNote>
        </div>
      )}

      {data && (
        <>
          <article className="space-y-3 rounded-panel bg-surface px-4 py-3">
            <div className="space-y-2">
              <h2 className="break-words text-section font-bold text-ink">{data.title}</h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-m-label">
                <CategoryChip category={data.category} />
                <AuthorName nickname={data.authorNickname} label={data.authorLabel} wrap />
              </div>
              {/* 둘째 줄: 인증 칩 · 작성일 · 오른쪽 끝 신고(내 글이면 수정 · 삭제) — 버튼이 혼자 한 줄을 차지하지 않게.
                  버튼은 누르는 곳 44px 그대로, 위아래로 넘친 만큼(-my-2.5) 줄 높이를 늘리지 않는다 */}
              <div data-post-meta className="flex items-center justify-between gap-2 text-m-label">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  {/* 인증 칩 — 웹과 같은 부품(남색 + 체크) */}
                  <VerificationBadge />
                  <span className="whitespace-nowrap font-num font-medium tabular-nums text-ink-3">{formatKstDateTime(data.createdAt)}</span>
                </span>
                {(data.isMine || !data.locked) && (
                  <span className="-my-2.5 -mr-1 flex flex-none">
                    {data.isMine ? (
                      <>
                        <AppTextButton onClick={() => onEdit(data)} disabled={!canWrite}>
                          수정
                        </AppTextButton>
                        <AppTextButton onClick={() => setDeleting({ kind: 'post' })} disabled={removePost.isPending}>
                          삭제
                        </AppTextButton>
                      </>
                    ) : (
                      <AppTextButton onClick={() => setIsReportOpen(true)} disabled={!canWrite || isReported}>
                        <Flag size={16} strokeWidth={2} aria-hidden="true" />
                        신고
                      </AppTextButton>
                    )}
                  </span>
                )}
              </div>
            </div>
            {!data.locked && (
              <div className="border-t border-line pt-3">
                <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-ink">{data.body}</p>
              </div>
            )}
          </article>
          {data.locked && <AppLockedNotice description="권리자 인증을 마치면 글 본문과 댓글을 볼 수 있어요" onVerify={frame.verify} />}

          {isReported && <NoticeBox tone="info">신고가 접수되었습니다.</NoticeBox>}
          {actionError && <NoticeBox>{actionError}</NoticeBox>}

          {!data.locked && (
            <section aria-labelledby="community-comments-title" className="overflow-hidden rounded-panel bg-surface">
              <h2 id="community-comments-title" className="px-4 pb-2 pt-3 text-section font-bold text-ink">
                댓글 <span className="font-num tabular-nums">{data.commentCount}</span>
              </h2>
              {data.comments.length > 0 && (
                <ul>
                  {data.comments.map((comment) => (
                    <li key={comment.id} className="space-y-1 border-t border-line px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1 text-m-label">
                          <AuthorName nickname={comment.authorNickname} label={comment.authorLabel} wrap />
                          <span className="whitespace-nowrap font-num font-medium tabular-nums text-ink-3">{formatKstDateTime(comment.createdAt)}</span>
                        </span>
                        {comment.isMine && (
                          <span className="-my-2.5 flex-none">
                            <AppTextButton onClick={() => setDeleting({ kind: 'comment', commentId: comment.id })} disabled={removeComment.isPending}>
                              삭제
                            </AppTextButton>
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words text-body text-ink">{comment.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={submitComment} className="flex items-start gap-2 border-t border-line px-4 py-3 [&_.rounded-input>input]:min-h-11">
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
                <Button type="submit" size="h48" className="flex-none" disabled={!canWrite || !draft.trim() || addComment.isPending}>
                  등록
                </Button>
              </form>
            </section>
          )}
        </>
      )}

      {deleting && (
        <AppDeleteSheet
          label={deleting.kind === 'post' ? '글 삭제' : '댓글 삭제'}
          question={deleting.kind === 'post' ? '이 글을 삭제할까요?' : '이 댓글을 삭제할까요?'}
          busy={deleting.kind === 'post' ? removePost.isPending : removeComment.isPending}
          error={actionError}
          onConfirm={() => (deleting.kind === 'post' ? deletePostConfirmed() : deleteCommentConfirmed(deleting.commentId))}
          onClose={() => setDeleting(null)}
        />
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
    </CommunityAppSubFrame>
  );
};
