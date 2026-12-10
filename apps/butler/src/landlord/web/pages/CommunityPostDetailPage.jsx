import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button, TextField } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useDeleteCommunityComment } from '../hooks/useDeleteCommunityComment';
import { useDeleteCommunityPost } from '../hooks/useDeleteCommunityPost';
import { useGetCommunityPost } from '../hooks/useGetCommunityPost';
import { usePostCommunityComment } from '../hooks/usePostCommunityComment';
import { getErrorMessage } from '../utils/getErrorMessage';
import { ReportDialog } from '../components/CommunityBoard/ReportDialog';
import { CommunityCard } from '../components/CommunityLayout/CommunityCard';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { LoadingStatus } from '../components/CommunityLayout/LoadingStatus';
import { LockedCard } from '../components/CommunityLayout/LockedCard';
import { VerificationBadge } from '../components/CommunityLayout/VerificationBadge';
import { AuthorName } from '../components/CommunityNickname/AuthorName';
import { getBlockedMessage, getCategoryLabel } from '../utils/communityBoardLabels';
import { formatKstDateTimeText } from '../utils/communityFormat';

const MAX_COMMENT_LENGTH = 1000; // CommunityComment.body VarChar(1000)

// 작은 글자 버튼(글 상세의 "신고" 모양). 내 글이면 같은 모양으로 "수정"·"삭제". 좁은 화면(앱)에서도 글자가 꺾이지 않게 nowrap.
const TextButton = ({ children, ...props }) => (
  <button
    type="button"
    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap text-label font-semibold text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-ink-3"
    {...props}
  >
    {children}
  </button>
);

// 글 상세 화면(W-상세 — 투표 상세와 같은 두 칸 1.95 : 1, 12/10 #433 에서 한 칸 768px 을 바꿈).
// 왼쪽(카드 없이 흰 바탕): 제목 → 선 아래 본문 → 댓글 섹션(제목 18/700 + 목록 + 맨 아래 입력칸).
// 오른쪽 회색 카드: 분류 · 작성자(+ '인증 완료' — 글쓴이 표기, 글은 인증을 마친 임대인만 쓴다) · 작성일 · 댓글 수,
// 그 아래 작은 글자 버튼(내 글: 수정 · 삭제 / 남의 글: 신고). 잠금 안내는 왼쪽 회색 카드(LockedCard).
// 머리의 배지는 보는 사람의 이 법정동 자격(writeBlockedReason)이다. 자격이 없어도 내 글·댓글 삭제는 된다(수정은 안 됨).
// 인증 전 미리보기(locked)면 서버가 본문 · 댓글을 주지 않는다 — 제목 아래 잠금 카드, 신고 · 댓글 없음(글 정보 카드는 그대로).
// 글 상세의 데이터 · 댓글 쓰기/지우기 · 글 지우기 · 신고 상태. 앱 글 상세(app CommunityAppPostDetailPage)도 같은 것을 쓴다 — 동작이 PC 와 같게.
export const usePostDetailState = ({ postId, frame, building, onBack }) => {
  const post = useGetCommunityPost(postId);
  const addComment = usePostCommunityComment();
  const removeComment = useDeleteCommunityComment();
  const removePost = useDeleteCommunityPost();
  const [draft, setDraft] = useState('');
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const [actionError, setActionError] = useState('');

  const data = post.data;
  const canWrite = data?.canWrite ?? false;

  const sendComment = async () => {
    const body = draft.trim();
    if (!body) return;
    setActionError('');
    try {
      await addComment.mutateAsync({ postId, complexId: building.complexId, body });
      setDraft('');
    } catch (error) {
      // 닉네임이 없어 막혔으면 닉네임 대화상자가 열린다 — 쓰던 댓글은 그대로 둔다
      if (!frame.nickname.handleWriteError(error)) setActionError(getErrorMessage(error));
    }
  };

  // 닉네임이 없으면 대화상자를 먼저 띄운다. 저장하면 쓰던 댓글이 그대로 남은 입력칸으로 돌아온다(바로 보내지 않는다)
  const submitComment = (event) => {
    event.preventDefault();
    if (!draft.trim()) return;
    frame.nickname.ensure(sendComment, { afterSave: null });
  };

  const deleteComment = async (commentId) => {
    if (!window.confirm('이 댓글을 삭제할까요?')) return;
    setActionError('');
    try {
      await removeComment.mutateAsync({ commentId, postId });
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const deletePost = async () => {
    if (!window.confirm('이 글을 삭제할까요?')) return;
    setActionError('');
    try {
      await removePost.mutateAsync(postId);
      onBack();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  return {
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
    deleteComment,
    deletePost,
  };
};

export const CommunityPostDetailPage = ({ postId, frame, building, onBack, onEdit }) => {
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
    deleteComment,
    deletePost,
  } = usePostDetailState({ postId, frame, building, onBack });

  return (
    <CommunityFrame frame={frame} section="board" blockedReason={data?.writeBlockedReason ?? null} onBack={onBack}>
      {post.isPending && <LoadingStatus />}
      {post.isError && <NoticeBox>{getErrorMessage(post.error)}</NoticeBox>}

      {data && (
        <div className="grid items-start gap-7 lg:grid-cols-home">
          {/* 왼쪽: 제목 · 본문 · 댓글(카드 없이 흰 바탕) */}
          <div className="min-w-0 space-y-6">
            <article className="space-y-4">
              <h2 className="break-words text-section font-bold text-ink">{data.title}</h2>
              {data.locked ? (
                <LockedCard description="권리자 인증을 마치면 글 본문과 댓글을 볼 수 있어요" onVerify={frame.verify} />
              ) : (
                <div className="border-t border-line pt-5">
                  <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-ink">{data.body}</p>
                </div>
              )}
            </article>

            {isReported && <NoticeBox tone="info">신고가 접수되었습니다.</NoticeBox>}
            {actionError && <NoticeBox>{actionError}</NoticeBox>}

            {!data.locked && (
              <section aria-labelledby="community-comments-title" className="space-y-3 border-t border-line pt-6">
                <h2 id="community-comments-title" className="text-section font-bold text-ink">
                  댓글 <span className="font-num tabular-nums">{data.commentCount}</span>
                </h2>
                {data.comments.length > 0 && (
                  <ul>
                    {data.comments.map((comment) => (
                      <li key={comment.id} className="border-t border-line py-3 first:border-t-0 first:pt-0">
                        <div className="mb-1 flex items-center gap-2.5">
                          <AuthorName nickname={comment.authorNickname} label={comment.authorLabel} />
                          <span className="flex-none whitespace-nowrap font-num text-sub font-medium tabular-nums text-ink-3">
                            {formatKstDateTimeText(comment.createdAt)}
                          </span>
                          {comment.isMine && (
                            <span className="ml-auto">
                              <TextButton onClick={() => deleteComment(comment.id)} disabled={removeComment.isPending}>
                                삭제
                              </TextButton>
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words text-body text-ink">{comment.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={submitComment} className="flex items-start gap-2 border-t border-line pt-4">
                  <TextField
                    className="flex-1"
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
          </div>

          {/* 오른쪽 회색 카드: 글 정보(분류 · 작성자 · 작성일 · 댓글 수) + 작은 글자 버튼(내 글: 수정 · 삭제 / 남의 글: 신고) — 투표 상세와 같은 틀 */}
          <CommunityCard as="aside" aria-label="글 정보" className="space-y-4 px-6 py-5">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 text-body">
              <dt className="text-label text-ink-3">분류</dt>
              <dd className="font-semibold text-ink">{getCategoryLabel(data.category)}</dd>
              <dt className="text-label text-ink-3">작성자</dt>
              <dd className="flex min-w-0 flex-wrap items-center gap-2">
                <AuthorName nickname={data.authorNickname} label={data.authorLabel} />
                {/* 글쓴이 표기 — 글은 인증을 마친 임대인만 쓴다 */}
                <VerificationBadge />
              </dd>
              <dt className="text-label text-ink-3">작성일</dt>
              <dd className="font-num font-medium tabular-nums text-ink-2">{formatKstDateTimeText(data.createdAt)}</dd>
              {!data.locked && (
                <>
                  <dt className="text-label text-ink-3">댓글</dt>
                  <dd className="font-num font-medium tabular-nums text-ink-2">{data.commentCount}개</dd>
                </>
              )}
            </dl>
            {(data.isMine || !data.locked) && (
              <div className="flex gap-4 border-t border-line pt-3">
                {data.isMine ? (
                  <>
                    <TextButton onClick={() => onEdit(data)} disabled={!canWrite}>
                      수정
                    </TextButton>
                    <TextButton onClick={deletePost} disabled={removePost.isPending}>
                      삭제
                    </TextButton>
                  </>
                ) : (
                  <TextButton onClick={() => setIsReportOpen(true)} disabled={!canWrite || isReported}>
                    <Flag size={16} strokeWidth={2} aria-hidden="true" />
                    신고
                  </TextButton>
                )}
              </div>
            )}
          </CommunityCard>
        </div>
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
    </CommunityFrame>
  );
};
