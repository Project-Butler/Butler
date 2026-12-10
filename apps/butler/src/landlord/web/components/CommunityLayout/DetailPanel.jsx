import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@butler/ui';

// 웹 목록 오른쪽 상세 패널의 틀(하우스 로그 · 유지보수 요청의 오른쪽 패널과 같은 모양).
// 회색 면 한 장, 화면을 내려도 위에 붙어 있다(sticky).
// 댓글이 많아 패널이 화면보다 길어질 때만 패널 안에서 스크롤한다. 짧은 패널은 내용 높이 그대로.
// 최대 높이는 화면 높이에서 위에 붙는 자리(top-6)와 두 칸 아래 페이지 끝까지의 여백을 뺀 값 — 목록이 패널보다 짧아
// 패널이 두 칸 끝에 닿은 채 페이지 끝까지 내려도 패널 머리가 화면 위로 밀려 가려지지 않게.
// label: 패널 이름(화면 읽기 프로그램용, 닫기 버튼 이름에도 쓴다)
// head · onClose: 고른 항목이 있을 때 맨 위 한 줄 — 왼쪽 head(제목), 오른쪽 끝 닫기 X
// heightMemo · holdHeight: 다른 항목을 고르면 새 내용을 받는 동안 패널이 뼈대로 줄어든다. 그때 페이지 높이가 줄어
// 내려 둔 화면이 위로 붙지 않게, 받는 동안(holdHeight)은 직전 패널 높이(heightMemo, 항목이 바뀌어도 남는 ref)를 최소 높이로 둔다.
export const DetailPanel = ({ label, head, onClose, heightMemo, holdHeight = false, children }) => {
  const panelRef = useRef(null);
  // 다 그린 패널의 높이를 적어 둔다(받는 동안의 뼈대 높이는 적지 않는다)
  useLayoutEffect(() => {
    if (!heightMemo || holdHeight || !panelRef.current) return;
    heightMemo.current = panelRef.current.getBoundingClientRect().height;
  });
  // 재어 본 높이라 클래스로 쓸 수 없어 style 로 둔다
  const minHeight = holdHeight && heightMemo?.current ? heightMemo.current : undefined;
  return (
    // max-h: 화면 높이 - (위 top-6 1.5rem + 두 칸 아래 여백 4.5rem — 커뮤니티 틀 pb-10 2.5rem + 화면 틀 아래 여백 2rem).
    // 화면 높이에 묶인 값이라 눈금 클래스로 쓸 수 없다
    <aside
      ref={panelRef}
      style={minHeight ? { minHeight } : undefined}
      className="sticky top-6 max-h-[calc(100vh-6rem)] self-start overflow-y-auto overscroll-contain rounded-card bg-surface-2 px-6 py-5"
      aria-label={label}
    >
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
};

// 패널 위쪽 정보 줄: 이름 · 값 한 줄(아이콘 없이). dl 안에 둔다.
export const PanelInfoRow = ({ label, children }) => (
  <div className="flex items-center gap-4 py-1 text-body">
    <dt className="w-16 flex-none text-ink-3">{label}</dt>
    <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-ink">{children}</dd>
  </div>
);

// 작은 글자 버튼(댓글 삭제 — 누르면 그 댓글 아래 확인 줄). 글자가 꺾이지 않게 nowrap.
export const TextButton = ({ children, ...props }) => (
  <button
    type="button"
    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap text-label font-semibold text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-ink-3"
    {...props}
  >
    {children}
  </button>
);

// 패널 안 확인 줄(유지보수 요청 패널의 "요청 취소" 확인과 같은 모양): 문구 + [취소] [삭제].
// question: 문구 · busy: 지우는 중 · onCancel: 확인 줄 닫기 · onConfirm: [삭제]
export const PanelConfirmRow = ({ question, busy = false, onCancel, onConfirm }) => (
  <div className="w-full space-y-2 rounded-input bg-surface p-3">
    <p className="text-sub text-ink-2">{question}</p>
    <div className="flex justify-end gap-2">
      <Button variant="secondary" size="h44" disabled={busy} onClick={onCancel}>
        취소
      </Button>
      <Button size="h44" disabled={busy} onClick={onConfirm}>
        {busy ? '삭제하는 중' : '삭제'}
      </Button>
    </div>
  </div>
);

// 패널 맨 아래 삭제: 가운데 글자 버튼 → 누르면 패널 안 확인 줄에서 한 번 더 묻는다.
// label: 글자 버튼 · question: 확인 줄 문구 · busy: 지우는 중 · onConfirm: 확인 줄의 [삭제]
export const PanelDeleteRow = ({ label, question, busy = false, onConfirm }) => {
  const [isConfirming, setIsConfirming] = useState(false);
  if (!isConfirming) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setIsConfirming(true)}
        className="mx-auto block min-h-11 px-3 text-body font-semibold text-ink-3 hover:text-ink disabled:opacity-50"
      >
        {label}
      </button>
    );
  }
  return <PanelConfirmRow question={question} busy={busy} onCancel={() => setIsConfirming(false)} onConfirm={onConfirm} />;
};
