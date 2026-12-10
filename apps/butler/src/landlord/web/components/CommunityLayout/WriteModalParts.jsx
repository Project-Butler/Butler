import { Button } from '@butler/ui';

// 웹 쓰기 팝업(글쓰기 · 글 수정 · 투표 만들기)이 같이 쓰는 조각.

// "등록 전 확인" 안내 — 폼 위 회색 면 한 장. 이미 있는 규칙만 적는다(문장은 각 폼 훅의 guide).
export const WriteGuide = ({ items }) => (
  <aside aria-label="등록 전 확인" className="rounded-card bg-surface-2 px-5 py-4">
    <h3 className="text-body font-semibold text-ink">등록 전 확인</h3>
    <ul className="mt-2.5 list-disc space-y-1.5 break-keep pl-5 text-label text-ink-2">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </aside>
);

// 팝업 아래 오른쪽 버튼 줄: [취소] [등록 · 저장](하우스 로그 · 유지보수 팝업과 같은 순서 · 높이 48).
// 제출 버튼은 팝업 몸통의 form 과 form 속성(formId)으로 묶는다 — Enter 제출 · 검증이 폼 안 버튼과 같다.
// isReady: 필수 칸을 다 채웠는지 — 채우기 전에는 하우스 로그 [기록 저장]처럼 비활성(회색).
export const WriteModalFooter = ({ formId, submitLabel, isReady = true, isPending, onCancel }) => (
  <>
    <Button variant="secondary" size="h48" className="min-w-32" onClick={onCancel} disabled={isPending}>
      취소
    </Button>
    <Button type="submit" form={formId} size="h48" className="min-w-32" disabled={!isReady || isPending}>
      {submitLabel}
    </Button>
  </>
);
