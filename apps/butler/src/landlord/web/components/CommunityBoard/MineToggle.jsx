// 게시판 목록의 "내 글" 토글. 디자인에 꺼진 모양만 있어 켜진 모양은 accent 바탕 + 손잡이 오른쪽으로만 바꾼다.
// 글자는 옆 칩 줄과 같은 13/500, 높이 36(칩과 같은 줄). 손잡이 자리는 기본 눈금으로: 몸 32(w-8, 테두리 안 30) − 손잡이 14 − 여백 2 = 14(left-3.5)
export const MineToggle = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label="내 글 보기"
    onClick={() => onChange(!checked)}
    className="flex min-h-9 flex-none items-center gap-1.5 whitespace-nowrap border-l border-line pl-2.5 pr-1 text-label font-medium text-ink-2"
  >
    <span>내 글</span>
    <i aria-hidden="true" className={`relative block h-5 w-8 rounded-full border ${checked ? 'border-accent bg-accent' : 'border-dash bg-surface-2'}`}>
      <i className={`absolute top-0.5 block h-3.5 w-3.5 rounded-full border border-dash bg-surface transition-all ${checked ? 'left-3.5' : 'left-0.5'}`} />
    </i>
  </button>
);
