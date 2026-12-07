import { Badge } from '@butler/ui';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { CATEGORY_LABELS, TYPE_LABELS } from '../../utils/disputeReference';

// 분쟁 참고자료 목록 한 칸. 본문을 누르면 상세로 가고(design.md §5 카드),
// 첫 줄(유형·분류) 오른쪽 끝 "원문 보기"는 판례·법령·사례집 원문을 새 탭으로 연다.
// 버튼 안에 링크를 둘 수 없어 버튼 위에 겹쳐 둔다(absolute) — 줄을 따로 쓰면 자료마다 36px씩 길어진다.
// 배경 hover는 마우스가 있는 기기에서만([@media(hover:hover)]) — 휴대폰은 누른 뒤에도 hover가 남아
// 카드가 회색으로 남고 유형 배지 배경이 묻힌다. 분쟁 화면의 다른 hover:bg도 같은 규칙.
// 웹은 카드가 아니라 흰 바탕 위 목록 줄(design.md §6-2 W-목록, §7-3): 위쪽 1px line, 위아래 16.
// 목록(ul)이 마지막 줄 아래 선(border-b border-line)을 긋는다 — REFERENCE_LIST_CLASS. 웹 상황 안내·자료 찾기에서만 쓴다(앱은 AppRow).
export const REFERENCE_LIST_CLASS = 'flex flex-col border-b border-line';

export const ReferenceCard = ({ reference, onOpen }) => {
  const sourceLink = reference.sourceUrl && (
    <a
      href={reference.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="absolute right-10 top-2.5 inline-flex min-h-9 items-center gap-1 text-label font-semibold text-accent hover:text-accent-strong"
    >
      원문 보기
      <ExternalLink size={14} aria-hidden="true" />
      <span className="sr-only">(새 탭, {reference.sourceTitle})</span>
    </a>
  );

  return (
    <div className="relative border-t border-line transition-colors [@media(hover:hover)]:hover:bg-surface-2">
      <button type="button" onClick={() => onOpen(reference.id)} className="flex w-full items-center gap-4 px-2 py-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <Badge>{TYPE_LABELS[reference.type] ?? '참고자료'}</Badge>
            <span className="text-label text-ink-3">{CATEGORY_LABELS[reference.category]}</span>
          </span>
          <span className="mt-2 block break-keep text-card-sm font-semibold text-ink">{reference.title}</span>
          <span className="mt-1 line-clamp-2 text-label text-ink-3">{reference.summary}</span>
        </span>
        {/* 목록 끝 꺾쇠(design.md §7-3: 16, slot) */}
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
      </button>
      {sourceLink}
    </div>
  );
};
