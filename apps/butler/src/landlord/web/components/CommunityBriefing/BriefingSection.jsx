import { ChevronRight } from 'lucide-react';
import { CommunityCard } from '../CommunityLayout/CommunityCard';

// 브리핑 섹션 한 칸 — 웹 회색 카드(design.md §7-2 · 웹 홈 오른쪽 카드와 같은 머리). 섹션마다 따로 불러오고 따로 비거나 실패한다.
// 머리: 제목 18/700 + 바로 옆 범위(14 ink-3), 오른쪽 끝 "모두 보기 ›"(14/700 accent). 줄 목록은 카드 끝까지 닿고 줄마다 위쪽 1px line.
// title: 섹션 이름 · scope: 범위(잠실동, 송파구 …) — 여러 개면 배열로 주면 가운데 점 없이 간격으로 나눈다(12/8 "AI 특유의 점")
// onMore: 해당 탭으로 · aside: 머리 오른쪽에 더 둘 것. 단지 이름은 머리 줄 드롭다운에 있어 카드마다 다시 쓰지 않는다(#433)
export const BriefingSection = ({ title, scope, onMore, aside, className = '', children }) => (
  <CommunityCard as="section" aria-label={title} className={`flex flex-col overflow-hidden ${className}`}>
    <div className="flex items-baseline gap-2 px-6 pb-3 pt-5">
      {/* 제목은 줄어들지 않는다 — 범위 글이 길면 범위만 말줄임(제목이 "시 / 세" 로 꺾이지 않게) */}
      <h2 className="flex-none whitespace-nowrap text-section font-bold text-ink">{title}</h2>
      {scope && (
        <span className="flex min-w-0 gap-x-2 truncate text-body text-ink-3">
          {[].concat(scope).map((part) => (
            <span key={part} className="truncate">
              {part}
            </span>
          ))}
        </span>
      )}
      <span className="ml-auto flex flex-none items-center gap-3 self-center">
        {aside}
        <button
          type="button"
          onClick={onMore}
          aria-label={`${title} 모두 보기`}
          className="inline-flex items-center text-body font-bold text-accent hover:text-accent-strong"
        >
          모두 보기
          <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </span>
    </div>
    <div className="flex-1">{children}</div>
  </CommunityCard>
);
