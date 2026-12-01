import { TicketPictogram } from '@butler/ui';

// 하우스 로그 유형 → 색 그림(docs/24 시안): 수리 → 수리, 점검 → 점검, 메모 → 기타, 수리 요청 완료 → 완료(초록 체크).
const CATEGORY_OF = { REPAIR: 'REPAIR', INSPECTION: 'INSPECTION', NOTE: 'OTHER' };

export const LogPictogram = ({ type, size = 40, className = '' }) => (
  <TicketPictogram category={CATEGORY_OF[type] ?? 'OTHER'} done={type === 'TICKET_SUMMARY'} size={size} className={className} />
);
