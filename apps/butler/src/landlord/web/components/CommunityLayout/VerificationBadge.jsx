import { Check } from 'lucide-react';
import { Badge } from '@butler/ui';

// 인증 칩(.claude/design.md §2-2 · §5 상태 칩) — 머리 오른쪽의 보는 사람 자격, 건물 바꾸기 줄 · 건물 선택 카드(건물의 verificationStatus),
// 글 상세의 작성자(글은 인증한 임대인만 쓴다)가 같이 쓴다.
// blockedReason 없음 = 인증 완료: 남색(seal — "증명된 것"에만) + 체크. 'UNVERIFIED' = 미인증: 점선 회색. 'EXPIRED' = 인증 만료:
// 문서 표에 없는 상태라 "확인 필요"와 같은 주황 짝 + 점(12/1 결정).
// 체크 아이콘은 공용 Badge(tone="verified")가 넣어 주지 않아 여기서 붙인다 — 공용 요청 목록(docs-b/COMMUNITY_REDESIGN_PLAN.md 8절)
export const VerificationBadge = ({ blockedReason = null }) => {
  if (blockedReason === 'UNVERIFIED') {
    return (
      <Badge tone="pending" className="whitespace-nowrap">
        미인증
      </Badge>
    );
  }
  if (blockedReason === 'EXPIRED') {
    return (
      <Badge tone="warning" className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <i aria-hidden="true" className="block h-1.5 w-1.5 rounded-full bg-warn" />
        인증 만료
      </Badge>
    );
  }
  return (
    <Badge tone="verified" className="inline-flex items-center gap-1 whitespace-nowrap">
      <Check size={12} strokeWidth={2.5} aria-hidden="true" />
      인증 완료
    </Badge>
  );
};
