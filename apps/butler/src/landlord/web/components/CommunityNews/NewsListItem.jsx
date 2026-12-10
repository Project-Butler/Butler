import { ExternalLink } from 'lucide-react';
import { formatKstDateText } from '../../utils/communityFormat';
import { InfoParts } from '../CommunityLayout/InfoParts';
import { StatusDot } from '../CommunityLayout/StatusDot';

// 뉴스 화면의 기사 한 줄: 제목(두 줄까지) / 출처 · 날짜 + 바깥 링크 아이콘. 줄 전체가 링크라 누르면 원문을 새 창으로 연다.
// 줄마다 위쪽 1px line(첫 줄도 — 카드 머리와 나눈다, design.md §5-3 목록 한 줄).
// isComplex: 우리 단지 기사면 제목 앞에 "● 우리 단지"(목록 줄이라 칩 대신 점 + 글자 — 브리핑 최근 뉴스와 같은 모양). 주지 않으면 지금 모습 그대로.
export const NewsListItem = ({ item, isComplex = false }) => (
  <li className="border-t border-line">
    <a href={item.url} target="_blank" rel="noopener noreferrer" className="group flex items-start justify-between gap-3 py-3.5 text-ink">
      <span className="min-w-0">
        <h3 className="mb-1 line-clamp-2 text-body font-semibold group-hover:underline">
          {isComplex && <StatusDot tone="accent" className="mr-2">우리 단지</StatusDot>}
          {item.title}
        </h3>
        <span className="block text-sub text-ink-3">
          <InfoParts parts={[item.publisher, <span key="date" className="font-num font-medium tabular-nums">{formatKstDateText(item.publishedAt)}</span>]} />
        </span>
      </span>
      <ExternalLink size={16} strokeWidth={2} aria-hidden="true" className="mt-0.5 flex-none text-ink-3" />
    </a>
  </li>
);
