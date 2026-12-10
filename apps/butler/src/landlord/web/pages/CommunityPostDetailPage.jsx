import { useState } from 'react';
import { useDeleteCommunityComment } from '../hooks/useDeleteCommunityComment';
import { useDeleteCommunityPost } from '../hooks/useDeleteCommunityPost';
import { useGetCommunityPost } from '../hooks/useGetCommunityPost';
import { usePostCommunityComment } from '../hooks/usePostCommunityComment';
import { getErrorMessage } from '../utils/getErrorMessage';

// 글 상세의 데이터 · 댓글 쓰기/지우기 · 글 지우기 · 신고 상태.
// 웹은 게시판 목록 오른쪽 패널(components/CommunityBoard/PostInspector), 앱은 글 상세 화면(app CommunityAppPostDetailPage)이 같이 쓴다 — 동작이 같게.
// onBack: 글을 지운 뒤 부른다(웹은 패널을 닫고, 앱은 목록으로 돌아간다).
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

  // 묻지 않고 지운다 — 웹 패널은 댓글 아래 확인 줄에서 확인받은 뒤 부른다. 지웠으면 true
  const deleteCommentConfirmed = async (commentId) => {
    setActionError('');
    try {
      await removeComment.mutateAsync({ commentId, postId });
      return true;
    } catch (error) {
      setActionError(getErrorMessage(error));
      return false;
    }
  };

  // 앱 글 상세: 브라우저 확인창으로 묻고 지운다
  const deleteComment = async (commentId) => {
    if (!window.confirm('이 댓글을 삭제할까요?')) return;
    await deleteCommentConfirmed(commentId);
  };

  // 묻지 않고 지운다 — 웹 패널은 패널 안 확인 줄에서 확인받은 뒤 부른다
  const deletePostConfirmed = async () => {
    setActionError('');
    try {
      await removePost.mutateAsync(postId);
      onBack();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  // 앱 글 상세: 브라우저 확인창으로 묻고 지운다
  const deletePost = async () => {
    if (!window.confirm('이 글을 삭제할까요?')) return;
    await deletePostConfirmed();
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
    deleteCommentConfirmed,
    deletePost,
    deletePostConfirmed,
  };
};
