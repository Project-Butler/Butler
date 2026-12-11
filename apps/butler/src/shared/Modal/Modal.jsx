import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import { IconTile } from '../IconTile/IconTile';

// 가운데 팝업(권리자 인증·기록 추가·수정). 그림자 없이 선과 Surface로 면을 나눈다(design.md §4).
// - Esc · 바깥 클릭 · 닫기 버튼으로 onClose. 주소에 팝업이 묶인 화면은 onClose에서 뒤로 가면 뒤로가기로도 닫힌다.
// - footer: 오른쪽 아래 버튼 줄. size: md(인증 동의) · lg(기록 입력) · xl(서류 미리보기)
// - width(default 전용, #462): 패널 폭(px)을 직접 준다(미리보기 팝업이 사진 크기에 맞출 때). 주면 size 최대 폭 대신 화면 폭까지만 줄어든다.
// - variant: 'default'(지금 모양) | 'form'(docs/24 새 디자인 폼 팝업: 폭 640, 테두리·아이콘 없이 흰 면, 제목 20/700, 칸 안쪽 28, 버튼 48).
//   화면을 새 디자인으로 옮길 때 하나씩 'form'으로 바꾼다(인증 동의·서류 미리보기 등 다른 팝업은 그대로).
// - onBack(form 전용): 주면 제목 앞에 뒤로(<) 버튼. 팝업 안에서 화면을 바꿀 때(주소 검색 등, docs/25 D-04) 팝업을 겹치지 않으려고 쓴다.
// - variant 'dialog'(#456): 작은 확인 창. 폭 448, 선 1px · 둥글기 16 · 안쪽 24, 머리 줄 · 버튼 줄 없이 안의 제목 · 문구 · 버튼을 children 이 그린다
//   (재인증 안내 · 관리자 사유 · 커뮤니티 닉네임 · 신고). 제목은 text-card(16) font-semibold 로 맞추고 id 를 labelledBy 로 넘긴다.
//   as: 'div' | 'form' · onSubmit: form 일 때 · labelledBy · describedBy · panelRef: 안에서 포커스를 다룰 때 · closeDisabled: 저장 중 Esc · 바깥 클릭으로 닫지 않음
//
// 어느 화면에 넣어도 같은 자리 · 같은 동작이 되도록 지키는 것(useModalBehavior):
// - document.body 에 그린다(portal). 화면 틀의 간격 클래스(space-y 등)가 덮개에 위 여백을 주면 그 틈으로 흰 상단 바가 보인다.
// - 열려 있는 동안 뒤 화면은 스크롤되지 않는다. 스크롤 막대 자리는 남겨 두어 뒤 화면이 옆으로 밀리지 않는다.
// - 여러 팝업이 겹치면 나중에 연 것이 위에 그려지고, Esc 는 맨 위 팝업만 닫는다.
// - 바깥 클릭은 누르기와 떼기가 모두 덮개 위일 때만 닫는다(패널 안 글자를 끌어 고르다 바깥에서 떼도 닫히지 않게).
// - 열리면 패널에 포커스를 옮기고, Tab 은 패널 안에서만 돈다. 닫히면 열기 전 포커스로 돌아간다.
const SIZE_CLASS = { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-5xl' };

export const Modal = ({
  title,
  subtitle,
  icon,
  iconTone = 'accent',
  onClose,
  onBack,
  footer,
  size = 'md',
  width,
  variant = 'default',
  as,
  onSubmit,
  labelledBy,
  describedBy,
  panelRef,
  closeDisabled = false,
  children,
}) => {
  const modal =
    variant === 'dialog' ? (
      <DialogModal as={as} onSubmit={onSubmit} labelledBy={labelledBy} describedBy={describedBy} panelRef={panelRef} closeDisabled={closeDisabled} onClose={onClose}>
        {children}
      </DialogModal>
    ) : variant === 'form' ? (
      <FormModal title={title} subtitle={subtitle} onClose={onClose} onBack={onBack} footer={footer}>
        {children}
      </FormModal>
    ) : (
      <DefaultModal title={title} subtitle={subtitle} icon={icon} iconTone={iconTone} onClose={onClose} footer={footer} size={size} width={width}>
        {children}
      </DefaultModal>
    );
  return createPortal(modal, document.body);
};

// 지금 열려 있는 팝업(연 순서). 맨 끝이 맨 위 팝업이다.
const openStack = [];
const isTopmost = (token) => openStack[openStack.length - 1] === token;

// 뒤 화면 스크롤 잠금. 팝업이 겹쳐도 처음 열 때 잠그고 마지막을 닫을 때 푼다.
let savedRootStyle = null;
const lockScroll = () => {
  const root = document.documentElement;
  const hasScrollbar = window.innerWidth > root.clientWidth;
  savedRootStyle = { overflow: root.style.overflow, scrollbarGutter: root.style.scrollbarGutter };
  // 스크롤 막대가 있던 화면만 그 자리를 남긴다(없던 화면에 자리를 만들면 반대로 밀린다).
  if (hasScrollbar) root.style.scrollbarGutter = 'stable';
  root.style.overflow = 'hidden';
};
const unlockScroll = () => {
  if (!savedRootStyle) return;
  const root = document.documentElement;
  root.style.overflow = savedRootStyle.overflow;
  root.style.scrollbarGutter = savedRootStyle.scrollbarGutter;
  savedRootStyle = null;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, video[controls], [tabindex]:not([tabindex="-1"])';
// 화면에 보이는 칸만(감춘 단계 · display:none 은 뺀다). checkVisibility 가 없는 환경은 보이는 것으로 둔다.
const isShown = (element) => !element.closest('[hidden]') && (typeof element.checkVisibility !== 'function' || element.checkVisibility());
const focusableIn = (panel) => [...panel.querySelectorAll(FOCUSABLE)].filter(isShown);
// 포커스가 이 패널이 아닌 다른 모달 창(커뮤니티 닉네임 · 초대 한도 안내 등, 이 팝업 위에 뜬 것) 안에 있으면 그 창이 키를 맡는다.
const focusInOtherDialog = (panel) => {
  const dialog = document.activeElement?.closest?.('[aria-modal="true"]');
  return Boolean(dialog && dialog !== panel);
};

// 모든 모양 공통 동작. panelRef 는 role="dialog" 패널에, overlayProps 는 덮개에 붙인다.
// closeDisabled: 저장 중처럼 Esc · 바깥 클릭으로 닫지 않을 때(닫기 · 취소 버튼은 각 팝업이 막는다).
const useModalBehavior = (onClose, closeDisabled = false) => {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const pressedOnOverlayRef = useRef(false);
  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  });

  useEffect(() => {
    const token = {};
    const previousFocus = document.activeElement;
    openStack.push(token);
    if (openStack.length === 1) lockScroll();
    panelRef.current?.focus();

    const handleKeyDown = (event) => {
      if (!isTopmost(token) || focusInOtherDialog(panelRef.current)) return;
      if (event.key === 'Escape') {
        if (!closeDisabledRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = focusableIn(panelRef.current);
      if (items.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panelRef.current.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openStack.splice(openStack.indexOf(token), 1);
      if (openStack.length === 0) unlockScroll();
      // 열기 전 자리가 아직 화면에 있으면 그리로 돌려준다(다른 팝업이 위에 남아 있으면 그 팝업이 포커스를 가진다).
      if (openStack.length === 0 && previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const overlayProps = {
    onPointerDown: (event) => {
      pressedOnOverlayRef.current = event.target === event.currentTarget;
    },
    onClick: (event) => {
      const pressedOnOverlay = pressedOnOverlayRef.current;
      pressedOnOverlayRef.current = false;
      if (pressedOnOverlay && event.target === event.currentTarget && !closeDisabledRef.current) onCloseRef.current();
    },
  };
  return { panelRef, overlayProps };
};

// 작은 확인 창(#456). 안의 제목 · 문구 · 버튼은 children 이 그린다.
const DialogModal = ({ as: Element = 'div', onSubmit, labelledBy, describedBy, panelRef: outerRef, closeDisabled, onClose, children }) => {
  const { panelRef, overlayProps } = useModalBehavior(onClose, closeDisabled);
  // 바깥에서 받은 ref(포커스 다루기)와 공통 동작의 ref 를 같은 패널에 붙인다.
  const setPanel = (element) => {
    panelRef.current = element;
    if (typeof outerRef === 'function') outerRef(element);
    else if (outerRef) outerRef.current = element;
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6" {...overlayProps}>
      <Element
        ref={setPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onSubmit={onSubmit}
        className="flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-6 outline-none"
      >
        {children}
      </Element>
    </div>
  );
};

const FormModal = ({ title, subtitle, onClose, onBack, footer, children }) => {
  const titleId = useId();
  const { panelRef, overlayProps } = useModalBehavior(onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-6" {...overlayProps}>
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
        <div className="flex-1 overflow-y-auto overscroll-contain px-7 pb-5 pt-2">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-7 pb-6 pt-4">{footer}</div>}
      </div>
    </div>
  );
};

const DefaultModal = ({ title, subtitle, icon, iconTone, onClose, footer, size, width, children }) => {
  const titleId = useId();
  // onClose가 렌더마다 새로 만들어져도 포커스를 다시 옮기지 않도록 최신 값만 ref로 읽는다(입력 중 포커스 뺏김 방지).
  const { panelRef, overlayProps } = useModalBehavior(onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6" {...overlayProps}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-full w-full flex-col rounded-card border border-line bg-surface outline-none ${width ? 'max-w-full' : SIZE_CLASS[size]}`}
        style={width ? { width } : undefined}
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
        <div className="flex-1 overflow-y-auto overscroll-contain p-6">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
};
