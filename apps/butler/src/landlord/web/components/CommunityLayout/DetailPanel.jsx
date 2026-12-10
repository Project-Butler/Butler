import { X } from 'lucide-react';

// 웹 목록 오른쪽 상세 패널의 틀(하우스 로그 · 유지보수 요청의 오른쪽 패널과 같은 모양).
// 회색 면 한 장, 화면을 내려도 위에 붙어 있다(sticky).
// 댓글이 많아 패널이 화면보다 길어질 때만 패널 안에서 스크롤한다 — 위에 붙는 자리(top-6)와 같은 여백을 아래에도 두어
// 패널 끝이 화면 아래로 나가지 않게. 짧은 패널은 지금처럼 내용 높이 그대로.
// label: 패널 이름(화면 읽기 프로그램용, 닫기 버튼 이름에도 쓴다)
// head · onClose: 고른 항목이 있을 때 맨 위 한 줄 — 왼쪽 head(제목), 오른쪽 끝 닫기 X
export const DetailPanel = ({ label, head, onClose, children }) => (
  // max-h: 화면 높이 - (위 top-6 1.5rem + 아래 같은 여백 1.5rem). 화면 높이에 묶인 값이라 눈금 클래스로 쓸 수 없다
  <aside className="sticky top-6 max-h-[calc(100vh-3rem)] self-start overflow-y-auto overscroll-contain rounded-card bg-surface-2 px-6 py-5" aria-label={label}>
    {onClose && (
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{head}</div>
        <button
          type="button"
          aria-label={`${label} 닫기`}
          onClick={onClose}
          className="-mr-3 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 hover:bg-surface hover:text-ink"
        >
          <X size={18} />
        </button>
      </div>
    )}
    {children}
  </aside>
);

// 패널 위쪽 정보 줄: 이름 · 값 한 줄(아이콘 없이). dl 안에 둔다.
export const PanelInfoRow = ({ label, children }) => (
  <div className="flex items-center gap-4 py-1 text-body">
    <dt className="w-16 flex-none text-ink-3">{label}</dt>
    <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-ink">{children}</dd>
  </div>
);

// 패널 아래 구분선 아래 작은 글자 버튼(수정 · 삭제 · 신고). 글자가 꺾이지 않게 nowrap.
export const TextButton = ({ children, ...props }) => (
  <button
    type="button"
    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap text-label font-semibold text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-ink-3"
    {...props}
  >
    {children}
  </button>
);
