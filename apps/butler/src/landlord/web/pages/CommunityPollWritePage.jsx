import { Button } from '@butler/ui';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { FormSurface } from '../components/CommunityLayout/FormSurface';
import { PollFormFields, usePollForm } from '../components/CommunityPoll/PollForm';

// 앱 투표 만들기 화면(임대인 앱이 바꿔 끼우지 않고 그대로 쓰는 전체 화면). 웹은 목록 위 팝업(components/CommunityPoll/PollCreateModal).
// 폼 입력 · 검증 · 등록은 웹 팝업과 같은 것(PollForm). 흰 카드(FormSurface) 안에 제목 "투표 만들기"(투표 목록의 버튼 이름)
// → 입력 칸 → 아래 오른쪽 [취소] [등록](다른 웹 폼과 같은 순서).
export const CommunityPollWritePage = ({ frame, building, onBack, onSaved }) => {
  const form = usePollForm({ frame, building, onSaved });

  return (
    <CommunityFrame frame={frame} section="polls">
      <form onSubmit={form.submit} noValidate>
        <FormSurface className="space-y-6">
          <h2 className="text-section font-bold text-ink">투표 만들기</h2>
          <PollFormFields form={form} building={building} />

          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <Button variant="secondary" onClick={onBack} disabled={form.isBusy}>
              취소
            </Button>
            <Button type="submit" disabled={form.isBusy}>
              등록
            </Button>
          </div>
        </FormSurface>
      </form>
    </CommunityFrame>
  );
};
