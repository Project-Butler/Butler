import { Inbox } from 'lucide-react';
import { toWebEmptyTone } from '../../utils/communityFormat';
import { EmptyState as WebEmptyState } from '../EmptyState/EmptyState';
import { CommunityCard } from './CommunityCard';
import { useCommunitySurface } from './CommunitySurface';

// 빈 상태: 제목 한 줄 + 설명 한 줄 + 필요하면 버튼.
//   웹: 다른 웹 화면(계약 · 내 부동산)과 같은 웹 EmptyState — 카드 없이 아이콘 + 글자(큰 회색 카드를 두지 않는다). 제목은 웹 말투(toWebEmptyTone).
//   앱: 흰 카드 가운데(CommunityCard). bare 면 카드 없이 안쪽만(카드 안의 빈 상태).
// icon: lucide 아이콘(웹에만 보인다, 없으면 받은편지함)
// className: 웹에서만 웹 EmptyState 로 넘긴다(예: 본문 가운데 정렬 #458)
export const EmptyState = ({ title, description, icon = Inbox, children, bare = false, className }) => {
  const { isApp } = useCommunitySurface();
  if (!isApp) return <WebEmptyState className={className} icon={icon} title={toWebEmptyTone(title)} description={description} action={children} />;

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
