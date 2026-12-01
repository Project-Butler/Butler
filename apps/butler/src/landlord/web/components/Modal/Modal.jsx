import { useEffect, useId, useRef } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { IconTile } from '../IconTile/IconTile';

// 가운데 팝업(권리자 인증·기록 추가·수정). 그림자 없이 선과 Surface로 면을 나눈다(design.md §4).
// - Esc · 바깥 클릭 · 닫기 버튼으로 onClose. 주소에 팝업이 묶인 화면은 onClose에서 뒤로 가면 뒤로가기로도 닫힌다.
// - 열리면 패널에 포커스를 옮겨 키보드로 바로 다룰 수 있게 한다.
// - footer: 오른쪽 아래 버튼 줄. size: md(인증 동의) · lg(기록 입력) · xl(서류 미리보기)
// - variant: 'default'(지금 모양) | 'form'(docs/24 새 디자인 폼 팝업: 폭 640, 테두리·아이콘 없이 흰 면, 제목 20/700, 칸 안쪽 28, 버튼 48).
//   화면을 새 디자인으로 옮길 때 하나씩 'form'으로 바꾼다(인증 동의·서류 미리보기 등 다른 팝업은 그대로).
// - onBack(form 전용): 주면 제목 앞에 뒤로(<) 버튼. 팝업 안에서 화면을 바꿀 때(주소 검색 등, docs/25 D-04) 팝업을 겹치지 않으려고 쓴다.
const SIZE_CLASS = { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-5xl' };

export const Modal = ({ title, subtitle, icon, iconTone = 'accent', onClose, onBack, footer, size = 'md', variant = 'default', children }) => {
  if (variant === 'form') return <FormModal title={title} subtitle={subtitle} onClose={onClose} onBack={onBack} footer={footer}>{children}</FormModal>;
  return <DefaultModal title={title} subtitle={subtitle} icon={icon} iconTone={iconTone} onClose={onClose} footer={footer} size={size}>{children}</DefaultModal>;
};

// 열리면 패널에 포커스, Esc 로 닫기(두 모양 공통).
const useModalFocus = (onClose) => {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    panelRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  return panelRef;
};

const FormModal = ({ title, subtitle, onClose, onBack, footer, children }) => {
  const titleId = useId();
  const panelRef = useModalFocus(onClose);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="flex max-h-full w-full max-w-[640px] flex-col rounded-panel bg-surface outline-none">
        <div className="flex items-start gap-3 px-7 pb-2 pt-6">
          {onBack && (
            <button
              type="button"
              aria-label="뒤로"
              onClick={onBack}
              className="-ml-3 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <ChevronLeft size={22} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-m-title font-bold text-ink">
              {title}
            </h2>
            {subtitle && <p className="text-label text-ink-3">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="-mr-3 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-7 pb-5 pt-2">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-7 pb-6 pt-4">{footer}</div>}
      </div>
    </div>
  );
};

const DefaultModal = ({ title, subtitle, icon, iconTone, onClose, footer, size, children }) => {
  const titleId = useId();
  // onClose가 렌더마다 새로 만들어져도 포커스를 다시 옮기지 않도록 최신 값만 ref로 읽는다(입력 중 포커스 뺏김 방지).
  const panelRef = useModalFocus(onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-full w-full flex-col rounded-card border border-line bg-surface outline-none ${SIZE_CLASS[size]}`}
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          {icon && <IconTile icon={icon} tone={iconTone} />}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-section font-semibold text-ink">
              {title}
            </h2>
            {subtitle && <p className="truncate text-sub text-ink-3">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
};
