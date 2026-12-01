import { CommunityCard } from './CommunityCard';

// 빈 상태: 카드 가운데 정렬 — 제목 한 줄 + 설명 한 줄 + 필요하면 버튼. 카드는 웹 회색 · 앱 흰 카드(CommunityCard, design.md §7-2).
// 데이터가 없어도 카드 자리를 유지하고 안쪽에 안내만 둔다(design.md §6-1). bare 면 카드 없이 안쪽만(카드 안의 빈 상태).
export const EmptyState = ({ title, description, children, bare = false }) => {
  const content = (
    <>
      <p className="text-card font-semibold text-ink">{title}</p>
      {description && <p className="text-body text-ink-2">{description}</p>}
      {children}
    </>
  );
  if (bare) return <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">{content}</div>;
  return <CommunityCard className="flex flex-col items-center gap-3 px-6 py-16 text-center">{content}</CommunityCard>;
};
