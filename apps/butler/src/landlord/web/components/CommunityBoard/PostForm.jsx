import { useState } from 'react';
import { TextField } from '@butler/ui';
import { toApiError, toFieldErrors } from '../../../../shared/apiError';
import { usePatchCommunityPost } from '../../hooks/usePatchCommunityPost';
import { usePostCommunityPost } from '../../hooks/usePostCommunityPost';
import { POST_CATEGORIES } from '../../utils/communityBoardLabels';
import { splitRegionName } from '../../utils/communityFormat';
import { useCommunitySurface } from '../CommunityLayout/CommunitySurface';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { ChipGroup } from './ChipGroup';

const MAX_TITLE_LENGTH = 100; // CommunityPost.title VarChar(100)
const MAX_BODY_LENGTH = 5000; // 서버 검증과 같은 값
// 웹 팝업의 여러 줄 칸: 유지보수 요청 팝업 입력칸과 같은 바탕 · 포커스(다크에서 브라우저 기본 회색이 되지 않게). 앱 쓰기 화면에는 붙이지 않는다
export const WEB_TEXTAREA_CLASS = 'bg-surface focus:ring-1 focus:ring-inset focus:ring-accent';
// 앱 쓰기 화면 여러 줄 칸 바탕 — 앱의 다른 여러 줄 칸(유지보수 요청 등록 · 관리 기록)과 같은 흰 바탕, 막혔을 때 회색.
// 바탕을 주지 않으면 다크에서 브라우저 기본 칸 색이 나온다. 포커스는 테두리 초록(focus:border-accent, 칸 클래스에 있음)
export const APP_TEXTAREA_CLASS = 'bg-surface disabled:bg-surface-2';

// 글쓰기 · 수정 폼의 입력값 · 검증 · 등록. 웹 팝업(PostWriteModal)과 앱 글쓰기 화면(pages/CommunityPostWritePage)이 같이 쓴다.
// post 가 있으면 수정 — 작성자 표기는 서버가 바꾸지 않는다. 떠날 때 입력 확인은 두지 않는다.
// guide: "등록 전 확인" 문장 — 이미 있는 규칙만(법정동 게시판 · 작성자 표기 · 인증 전 미리보기)
// 비어 있으면 안 되는 칸의 오류. [등록]을 누를 때의 검사와 [등록] 버튼 비활성(채우기 전 회색)이 같은 조건을 쓴다.
const getRequiredErrors = (draft) => {
  const errors = {};
  if (!draft.title.trim()) errors.title = '제목을 입력해 주세요.';
  if (!draft.body.trim()) errors.body = '내용을 입력해 주세요.';
  return errors;
};

export const usePostForm = ({ frame, building, post = null, defaultCategory, onSaved }) => {
  const create = usePostCommunityPost();
  const patch = usePatchCommunityPost();
  const [draft, setDraft] = useState({
    category: post?.category ?? defaultCategory ?? POST_CATEGORIES[0].value,
    title: post?.title ?? '',
    body: post?.body ?? '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');

  const mutation = post ? patch : create;
  const dongName = splitRegionName(building.regionName).dong;
  const guide = [
    `${dongName} 임대인 게시판에 올라가 같은 동네 다른 단지 임대인도 봅니다.`,
    '작성자는 닉네임 (단지명 동 임대인) 으로 보입니다.',
    '권리자 인증 전인 임대인에게는 제목과 작성자만 보입니다.',
  ];
  const updateField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = getRequiredErrors(draft);
    setFieldErrors(nextErrors);
    setErrorMessage('');
    if (Object.keys(nextErrors).length > 0) return;

    const fields = { category: draft.category, title: draft.title.trim(), body: draft.body.trim() };
    try {
      const saved = post
        ? await patch.mutateAsync({ postId: post.id, ...fields })
        : await create.mutateAsync({ legalDongCode: building.legalDongCode, complexId: building.complexId, ...fields });
      onSaved(saved);
    } catch (error) {
      // 닉네임이 없어 막혔으면 닉네임 대화상자가 열린다 — 쓰던 내용은 그대로, 저장한 뒤 다시 [등록]
      if (frame.nickname.handleWriteError(error)) return;
      const apiError = toApiError(error);
      setFieldErrors(toFieldErrors(apiError));
      setErrorMessage(apiError.message);
    }
  };

  // isReady: 필수 칸을 다 채웠는지(웹 팝업 [등록] 버튼 활성)
  const isReady = Object.keys(getRequiredErrors(draft)).length === 0;
  return { draft, updateField, fieldErrors, errorMessage, submit, isPending: mutation.isPending, isReady, guide };
};

// 글 폼의 입력 칸: 분류(폼 칩 ChipGroup) · 제목(@butler/ui TextField) · 내용(BuildingEditPage 의 설명 칸 모양) · 오류(NoticeBox).
// 감싸는 요소 없이 그린다 — 앱 화면은 폼 바탕(FormSurface) 안에, 웹 팝업은 form 안에 바로 둔다.
// form: usePostForm 결과
export const PostFormFields = ({ form }) => {
  const { isApp } = useCommunitySurface();
  const { draft, updateField, fieldErrors, errorMessage, isPending } = form;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-label font-semibold text-ink">분류</span>
        <ChipGroup
          label="분류"
          options={POST_CATEGORIES}
          value={draft.category}
          onChange={(value) => updateField('category', value)}
          disabled={isPending}
          wrap
        />
      </div>
      <TextField
        label="제목"
        required
        maxLength={MAX_TITLE_LENGTH}
        value={draft.title}
        onChange={(event) => updateField('title', event.target.value)}
        error={fieldErrors.title}
        disabled={isPending}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="community-post-body" className="text-label font-semibold text-ink">
          내용
        </label>
        <textarea
          id="community-post-body"
          rows={10}
          maxLength={MAX_BODY_LENGTH}
          value={draft.body}
          onChange={(event) => updateField('body', event.target.value)}
          disabled={isPending}
          aria-invalid={fieldErrors.body ? true : undefined}
          className={`rounded-input border px-4 py-3 text-card text-ink outline-none focus:border-accent ${
            fieldErrors.body ? 'border-crit' : 'border-dash'
          } ${isApp ? APP_TEXTAREA_CLASS : WEB_TEXTAREA_CLASS}`}
        />
        {fieldErrors.body && <p className="text-chip text-crit-ink">{fieldErrors.body}</p>}
      </div>

      {errorMessage && <NoticeBox>{errorMessage}</NoticeBox>}
    </>
  );
};
