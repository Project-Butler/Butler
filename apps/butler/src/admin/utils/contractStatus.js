import { isEndedByOwnership } from '../../shared/contractFormat';
import { CONTRACT_STATUS_LABEL, CONTRACT_STATUS_TONE } from '../constants/labels';

// 관리자 계약 상태 표시. 서버 status는 날짜 기준이라(api-contract 4장) 매도 등으로 소유 관계가 끝난 시작 전·진행 중 계약도 '진행 중'으로 온다.
// 그런 계약은 기록으로만 남으니 소유가 끝난 사유로 보여 준다(임대인·임차인 화면과 같은 판단 isEndedByOwnership).
const ENDED_LABEL = { SOLD: '매도로 종료', SUPERSEDED: '소유자 변경으로 종료' };
const ENDED_LABEL_DEFAULT = '소유 종료';

const ENDED_NOTICE = {
  SOLD: '임대인이 호실을 매도해 소유가 끝난 계약이에요. 기록으로만 남아 있어요.',
  SUPERSEDED: '소유자가 바뀌어 이전 소유가 끝난 계약이에요. 기록으로만 남아 있어요.',
};
const ENDED_NOTICE_DEFAULT = '임대인의 소유가 끝난 계약이에요. 기록으로만 남아 있어요.';

// contract: status와 endReason(소유 관계 종료 사유)을 가진 계약 응답·요약
export const getAdminContractBadge = (contract) => {
  if (isEndedByOwnership(contract))
    return {
      tone: 'default',
      label: ENDED_LABEL[contract.endReason] ?? ENDED_LABEL_DEFAULT,
    };
  return {
    tone: CONTRACT_STATUS_TONE[contract.status],
    label: CONTRACT_STATUS_LABEL[contract.status] ?? contract.status,
  };
};

// 소유가 끝나 기록으로만 남는 계약의 안내 한 줄. 아니면 null.
export const getAdminEndedNotice = (contract) => (isEndedByOwnership(contract) ? (ENDED_NOTICE[contract.endReason] ?? ENDED_NOTICE_DEFAULT) : null);
