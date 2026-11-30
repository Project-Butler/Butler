// 단계 번호 칸(상황 안내 목차·단계 화면의 줄 그림). 분쟁 유형 그림과 같은 40 · 연한 초록 바탕.
export const StepNumber = ({ number }) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-accent-soft font-num text-card font-bold tabular-nums text-accent">
    {number}
  </span>
);
