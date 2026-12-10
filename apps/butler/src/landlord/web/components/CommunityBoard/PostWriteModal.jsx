import { useId } from 'react';
import { PageSkeleton } from '@butler/ui';
import { useGetCommunityPost } from '../../hooks/useGetCommunityPost';
import { getErrorMessage } from '../../utils/getErrorMessage';
import { Modal } from '../../../../shared/Modal/Modal';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { WriteGuide, WriteModalFooter } from '../CommunityLayout/WriteModalParts';
import { PostFormFields, usePostForm } from './PostForm';

// 글쓰기 · 글 수정 폼 팝업. 위에서부터 "등록 전 확인" → 분류 · 제목 · 내용, 아래 [취소] [등록 · 저장].
// 입력 중에 닫아도 묻지 않는다(하우스 로그 · 유지보수 팝업과 같다).
const PostFormModal = ({ frame, building, post = null, defaultCategory, onClose, onSaved }) => {
  const formId = useId();
  const form = usePostForm({ frame, building, post, defaultCategory, onSaved });
  // 닉네임 대화상자가 위에 떠 있으면 Esc 는 그 대화상자만 닫는다(팝업은 그대로 — 쓰던 내용이 남게)
  const close = () => {
    if (frame.nickname?.dialog) return;
    onClose();
  };

  return (
    <Modal
      variant="form"
      title={post ? '글 수정' : '글쓰기'}
      onClose={close}
      footer={<WriteModalFooter formId={formId} submitLabel={post ? '저장' : '등록'} isReady={form.isReady} isPending={form.isPending} onCancel={onClose} />}
    >
      <form id={formId} onSubmit={form.submit} noValidate className="space-y-6">
        <WriteGuide items={form.guide} />
        <PostFormFields form={form} />
      </form>
    </Modal>
  );
};

// 수정은 상세 캐시(없으면 다시 불러온 것)로 폼을 채운다. 받기 전에는 같은 팝업 틀에 뼈대 · 오류만.
const PostEditModal = ({ postId, onClose, ...props }) => {
  const post = useGetCommunityPost(postId);
  if (!post.data) {
    return (
      <Modal variant="form" title="글 수정" onClose={onClose}>
        {post.isError ? <NoticeBox>{getErrorMessage(post.error)}</NoticeBox> : <PageSkeleton variant="text" rows={4} />}
      </Modal>
    );
  }
  return <PostFormModal key={postId} post={post.data} onClose={onClose} {...props} />;
};

// 게시판 목록 위 쓰기 팝업(웹). postId 가 있으면 그 글 수정, 없으면 글쓰기(defaultCategory: 처음 고른 분류).
// onClose: 취소 · X · Esc · 바깥 · onSaved(저장한 글): 등록 · 저장 뒤
export const PostWriteModal = ({ postId, ...props }) =>
  postId ? <PostEditModal postId={postId} {...props} /> : <PostFormModal {...props} />;
