import { PageSkeleton } from '@butler/ui';
import { CommunityCard } from './CommunityCard';

// 불러오는 동안의 뼈대 — 목록·상세 어디서든 쓰므로 글 줄 뼈대로 자리를 잡는다.
// 공용 PageSkeleton 의 'list' 모양은 아직 개편 전 테두리 카드라, 글 줄('text') 뼈대를
// 커뮤니티 카드(웹 회색 · 앱 흰색, 테두리 없음) 안에 둔다 — 공용 요청 목록(계획서 8절 a)
export const LoadingStatus = () => (
  <CommunityCard className="px-6 py-5">
    <PageSkeleton variant="text" rows={4} />
  </CommunityCard>
);
