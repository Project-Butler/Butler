import { CommunityCard } from './CommunityCard';
import { useCommunitySurface } from './CommunitySurface';

// 글쓰기 · 글 수정 · 투표 만들기 폼의 바탕.
//   웹: 카드 없이 흰 바탕, 섹션 제목 + 입력. 폭은 두 칸 틀(FormGuideLayout)의 왼쪽 칸을 다 쓴다(12/10 #433 — 왼쪽에 붙은 672px 폼을 바꿈)
//   앱: 앱도 이 폼을 그대로 쓴다(CommunityAppLayout — 바꿔 끼우지 않은 화면). 회색 바탕(ground) 위라 흰 카드 안에(A-폼, 테두리 없음)
export const FormSurface = ({ className = '', children }) => {
  const { isApp } = useCommunitySurface();
  return <div className={`${isApp ? 'rounded-panel bg-surface px-4 py-4' : ''} ${className}`}>{children}</div>;
};

// 웹 폼 두 칸 틀 — 왼쪽 폼, 오른쪽 회색 안내 카드(관리자 단지 등록 #413 의 "등록 전 확인"과 같은 모양, 1.95 : 1).
// 앱은 안내 카드 없이 폼만(앱 화면은 그대로).
// items: 안내 문장 목록
export const FormGuideLayout = ({ title = '등록 전 확인', items, children }) => {
  const { isApp } = useCommunitySurface();
  if (isApp) return children;
  return (
    <div className="grid items-start gap-7 lg:grid-cols-home">
      <div className="min-w-0">{children}</div>
      <CommunityCard as="aside" aria-label={title} className="px-6 py-5">
        <h3 className="text-body font-semibold text-ink">{title}</h3>
        <ul className="mt-2.5 list-disc space-y-1.5 break-keep pl-5 text-label text-ink-2">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </CommunityCard>
    </div>
  );
};
