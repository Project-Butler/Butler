import { Button } from '@butler/ui';
import { PostFormFields, usePostForm } from '../components/CommunityBoard/PostForm';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { FormSurface } from '../components/CommunityLayout/FormSurface';

// 앱 글쓰기 · 수정 화면(임대인 앱이 바꿔 끼우지 않고 그대로 쓰는 전체 화면). 웹은 목록 위 팝업(components/CommunityBoard/PostWriteModal).
// 폼 입력 · 검증 · 등록은 웹 팝업과 같은 것(PostForm). 흰 카드(FormSurface) 안에 제목 → 입력 칸 → 아래 오른쪽 [취소] [등록](다른 웹 폼과 같은 순서).
// post 가 있으면 수정.
export const CommunityPostWritePage = ({ frame, building, post = null, defaultCategory, onBack, onSaved }) => {
  const form = usePostForm({ frame, building, post, defaultCategory, onSaved });

  return (
    <CommunityFrame frame={frame} section="board">
      <form onSubmit={form.submit} noValidate>
        <FormSurface className="space-y-6">
          <h2 className="text-section font-bold text-ink">{post ? '글 수정' : '글쓰기'}</h2>
          <PostFormFields form={form} />

          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <Button variant="secondary" onClick={onBack} disabled={form.isPending}>
              취소
            </Button>
            <Button type="submit" disabled={form.isPending}>
              {post ? '수정' : '등록'}
            </Button>
          </div>
        </FormSurface>
      </form>
    </CommunityFrame>
  );
};
