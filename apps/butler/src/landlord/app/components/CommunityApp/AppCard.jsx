import { ChevronRight } from 'lucide-react';

// 앱 커뮤니티 카드 한 장 — 회색 바탕(ground) 위 흰 카드 · 모서리 20 · 테두리 · 그림자 없음(design.md §7-2 앱 흰 카드, 공용 Card tone="app" 과 같은 모양 —
// section · aria-label 이 필요해 같은 클래스를 쓴다, 공용 요청 목록 d).
// 머리: 제목 18/700(줄어들지 않음) · 그 아래 범위(13 ink-3, 길면 줄을 바꾼다 — 자르지 않음) · 오른쪽 "모두 보기 ›"(14 ink-3 + slot 꺾쇠, 누르는 곳 44px).
// 내용은 목록 한 줄(AppListRows) 또는 한 줄 안내(AppNote) — 카드 안에 카드를 넣지 않는다.
// title · scope · onMore 의 문구와 "{제목} 모두 보기" 이름은 PC 브리핑 칸(BriefingSection)과 같다.
export const AppCard = ({ title, scope, onMore, children, className = '' }) => (
  <section aria-label={title} className={`overflow-hidden rounded-panel bg-surface ${className}`}>
    {title && (
      <div className="flex items-start justify-between gap-3 pb-1 pl-4 pr-2 pt-2">
        <div className="min-w-0 py-1">
          <h2 className="whitespace-nowrap text-section font-bold text-ink">{title}</h2>
          {scope && <p className="break-words text-m-label text-ink-3">{scope}</p>}
        </div>
        {onMore && (
          <button
            type="button"
            onClick={onMore}
            aria-label={`${title} 모두 보기`}
            className="flex h-11 flex-none items-center whitespace-nowrap px-2 text-body text-ink-3"
          >
            모두 보기
            <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
          </button>
        )}
      </div>
    )}
    {children}
  </section>
);

// 카드 안 한 줄 안내(불러오는 중 · 빈 상태 · 오류). 큰 빈 상자 대신 — 문구는 PC 와 같다.
// tone: 'muted'(기본) | 'error'. 두 문장(제목 + 설명)이면 children 에 둘 다 — 줄은 바뀔 수 있어도 상자는 작다
export const AppNote = ({ tone = 'muted', children }) => (
  <p role={tone === 'error' ? 'alert' : 'status'} className={`px-4 py-3.5 text-m-label ${tone === 'error' ? 'text-crit-ink' : 'text-ink-3'}`}>
    {children}
  </p>
);

// 목록 끝 "더 보기"(이어 붙이기) — PC 와 같은 문구("더 보기" / "불러오는 중"), 폭 전체 · 높이 44px
export const AppMoreButton = ({ list }) =>
  list.hasNextPage ? (
    <button
      type="button"
      onClick={() => list.fetchNextPage()}
      disabled={list.isFetchingNextPage}
      className="flex h-11 w-full items-center justify-center border-t border-line text-m-label font-semibold text-ink-2 disabled:text-ink-3"
    >
      더 보기
    </button>
  ) : null;
