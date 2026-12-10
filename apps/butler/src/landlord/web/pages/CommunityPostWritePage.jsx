import { useState } from 'react';
import { Button, TextField } from '@butler/ui';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { usePatchCommunityPost } from '../hooks/usePatchCommunityPost';
import { usePostCommunityPost } from '../hooks/usePostCommunityPost';
import { toApiError, toFieldErrors } from '../../../shared/apiError';
import { POST_CATEGORIES } from '../utils/communityBoardLabels';
import { ChipGroup } from '../components/CommunityBoard/ChipGroup';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { FormGuideLayout, FormSurface } from '../components/CommunityLayout/FormSurface';
import { splitRegionName } from '../utils/communityFormat';

const MAX_TITLE_LENGTH = 100; // CommunityPost.title VarChar(100)
const MAX_BODY_LENGTH = 5000; // 서버 검증과 같은 값

// 글쓰기 · 수정 화면. 전용 디자인이 없어 이미 있는 것을 조합했다:
// 폼은 W-폼(카드 없이 흰 바탕 — 앱은 흰 카드, FormSurface), 분류는 폼 칩(ChipGroup), 제목은 @butler/ui TextField, 내용은 BuildingEditPage 의 설명 칸 모양,
// 버튼은 폼 아래 오른쪽 [취소] [등록](A팀 관행), 오류는 NoticeBox.
// 웹은 두 칸(왼쪽 폼, 오른쪽 "등록 전 확인" 카드 — FormGuideLayout, #433). 앱은 폼만.
// 떠날 때 입력 확인은 두지 않는다.
// post 가 있으면 수정 — 작성자 표기는 서버가 바꾸지 않는다.
export const CommunityPostWritePage = ({ frame, building, post = null, defaultCategory, onBack, onSaved }) => {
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
  // 안내 카드 문장 — 이미 있는 규칙만(법정동 게시판 · 작성자 표기 · 인증 전 미리보기)
  const dongName = splitRegionName(building.regionName).dong;
  const guide = [
    `${dongName} 임대인 게시판에 올라가 같은 동네 다른 단지 임대인도 봅니다.`,
    '작성자는 닉네임 (단지명 동 임대인) 으로 보입니다.',
    '권리자 인증 전인 임대인에게는 제목과 작성자만 보입니다.',
  ];
  const updateField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!draft.title.trim()) nextErrors.title = '제목을 입력해 주세요.';
    if (!draft.body.trim()) nextErrors.body = '내용을 입력해 주세요.';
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

  return (
    <CommunityFrame frame={frame} section="board" onBack={onBack}>
      <FormGuideLayout items={guide}>
        <form onSubmit={submit} noValidate>
          <FormSurface className="space-y-6">
            <h2 className="text-section font-bold text-ink">{post ? '글 수정' : '글쓰기'}</h2>
            <div className="flex flex-col gap-1.5">
              <span className="text-label font-semibold text-ink">분류</span>
              <ChipGroup
                label="분류"
                options={POST_CATEGORIES}
                value={draft.category}
                onChange={(value) => updateField('category', value)}
                disabled={mutation.isPending}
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
              disabled={mutation.isPending}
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
                disabled={mutation.isPending}
                aria-invalid={fieldErrors.body ? true : undefined}
                className={`rounded-input border px-4 py-3 text-card text-ink outline-none focus:border-accent ${
                  fieldErrors.body ? 'border-crit' : 'border-dash'
                }`}
              />
              {fieldErrors.body && <p className="text-chip text-crit-ink">{fieldErrors.body}</p>}
            </div>

            {errorMessage && <NoticeBox>{errorMessage}</NoticeBox>}

            <div className="flex justify-end gap-3 border-t border-line pt-5">
              <Button variant="secondary" onClick={onBack} disabled={mutation.isPending}>
                취소
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {post ? '수정' : '등록'}
              </Button>
            </div>
          </FormSurface>
        </form>
      </FormGuideLayout>
    </CommunityFrame>
  );
};
