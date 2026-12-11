import { TAB_ICONS } from './tabIcons';

// 모바일 하단 탭 (Figma TabBar/Mobile). items: [{ key, label, icon: 'home'|'building'|'users'|'user'|'wrench'|'scale'|'document', active, onClick }]
// 칸마다 아이콘 22px 위 · 글자 11px(tab) 아래, 위 10px · 아래 20px 여백, 위쪽 선은 line. 선택은 진한 글자(ink) 600 — 초록을 쓰지 않는다(#311).
export const TabBar = ({ items }) => (
  <nav aria-label="하단 메뉴" className="sticky bottom-0 z-10 flex items-start border-t border-line bg-surface pb-5 pt-2.5">
    {items.map(({ key, label, icon, active, onClick }) => {
      const icons = TAB_ICONS[icon];
      if (!icons) throw new Error(`TabBar: 알 수 없는 아이콘 '${icon}' (${Object.keys(TAB_ICONS).join(' · ')} 중 하나)`);
      return (
        <button key={key} type="button" aria-current={active ? 'page' : undefined} onClick={onClick} className="flex min-w-0 flex-1 flex-col items-center gap-[3px]">
          <img src={icons[active ? 'on' : 'off']} alt="" width={22} height={22} />
          <span className={`text-tab ${active ? 'font-semibold text-ink' : 'font-medium text-ink-3'}`}>{label}</span>
        </button>
      );
    })}
  </nav>
);
