import { PageSkeleton } from '@butler/ui';
import { toWebEmptyTone } from '../../utils/communityFormat';

// 브리핑 섹션 안의 짧은 상태 한 줄 — 비었음 · 실패. 불러오는 동안은 BriefingLoading(뼈대)을 쓴다. 실패는 그 섹션 카드 안에서만 보인다(다른 섹션은 그대로).
// tone: 'muted'(기본) | 'error'. 비었음 문구는 웹 말투(toWebEmptyTone — 상수는 앱 브리핑과 같이 쓴다)
export const BriefingNote = ({ children, tone = 'muted' }) => (
  <p
    role={tone === 'error' ? 'alert' : 'status'}
    className={`px-6 py-8 text-center text-body ${tone === 'error' ? 'text-crit-ink' : 'text-ink-3'}`}
  >
    {tone === 'error' ? children : toWebEmptyTone(children)}
  </p>
);

export const BRIEFING_ERROR_TEXT = '불러오지 못했어요. 잠시 뒤 다시 열어 주세요';

// 브리핑 섹션을 불러오는 동안의 뼈대. 글자 없이 줄만 보인다(스크린 리더에는 "불러오는 중입니다" 한 줄).
export const BriefingLoading = ({ className = 'px-6 pb-6 pt-2' }) => <PageSkeleton variant="text" rows={3} className={className} />;
