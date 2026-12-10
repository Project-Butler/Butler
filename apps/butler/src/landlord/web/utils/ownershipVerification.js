// 권리자 인증 화면이 쓰는 판단·문구(DB·React 없음). 기준: docs 권리자 인증 연결 계획 4·8·12장.
import { slashDate } from '../../../shared/displayDate';
import { daysBetween } from './contract';
import { formatDateKST } from './format';

export const VERIFICATION_FAILED_MESSAGE = '소유자 정보를 확인하지 못했어요. 관리자에게 문의해 주세요.';
export const VERIFICATION_PREPARING_MESSAGE = '권리자 인증을 준비 중이에요. 잠시 후 다시 시도해 주세요.';
export const VERIFICATION_RUNNING_MESSAGE = '소유자 정보를 확인하고 있어요. 화면을 나가도 계속 진행돼요.';
// 인증이 만료됐을 때 이 호실에서 막히는 일. 서버가 계산된 인증 상태로 막는 것만 적는다.
// - 계약: 목록·상세 보기, 등록(계약서 사진 채우기 포함), 수정·해지·임차인 초대(contracts·contractOcr)
// - 면적·층 수정(properties) / 하우스 로그: 쓰기는 되지만 새 기록은 나만 보기로만, 호실 이력으로 남기기·올리기 불가(managementLogRules)
// 막히지 않는 것: 내 소유 정보 수정, 문서 올리기, 임차인 수리 요청 받기. 커뮤니티 글쓰기는 동네 단위라 다른 호실 인증으로 열려 있을 수 있어 넣지 않는다.
export const VERIFICATION_EXPIRED_LOCK_MESSAGE =
  '다시 인증할 때까지 이 호실의 계약을 보거나 등록·수정할 수 없고, 면적·층 수정과 하우스 로그를 호실 이력으로 남기는 일도 막혀요.';
export const VERIFICATION_REVOKED_MESSAGE ='이 호실의 인증이 취소됐어요. 다시 인증하려면 관리자에게 문의해 주세요.';

// 권리자 인증 시작 전 개인정보 수집·이용 동의 문구(웹 팝업·앱 화면이 같이 쓴다). [항목, 설명]
// 건축물대장 소유자 정보는 대장 스냅숏(#290)으로 해시·취득 연월만 발급일 + 6개월 보관하고, 서버 정리 작업이 매일 지운다
// (apps/api ownershipVerifications ledgerSnapshot.js purgeExpiredSnapshots). 보관 방식을 바꾸면 이 문구도 같이 고친다.
export const VERIFICATION_CONSENT_ROWS = [
  ['수집 항목', '본인인증 결과(이름·생년월일), 회원 정보의 이름·생년월일, 건축물대장의 소유자 정보(이름·생년월일·취득 연월)'],
  [
    '이용 목적',
    '본인인증 결과와 회원 정보가 같은지 확인하고, 회원 정보와 건축물대장의 소유자 정보를 비교해 권리자를 확인해요. 같은 호실(건물)의 다른 소유자가 인증할 때 대장을 다시 발급하지 않고 비교하는 데에도 써요.',
  ],
  [
    '보유 기간',
    '본인인증 결과는 비교가 끝나면 바로 파기해요. 회원 정보는 따로 저장하지 않고 비교에만 써요. 건축물대장의 소유자 정보는 원래 값을 알아볼 수 없게 바꾼 값과 취득 연월만 대장 발급일로부터 6개월 동안 보관하고, 그 뒤 파기해요. 이번 본인인증을 처리했다는 기록(본인인증 번호·처리 시각)은 부정 사용을 막기 위해 보관하고, 하루가 지나면 파기해요.',
  ],
  ['거부 권리', '동의하지 않을 수 있지만, 동의하지 않으면 인증을 진행할 수 없어요.'],
];

export const RUNNER_UNAVAILABLE_CODE = 'VERIFICATION_RUNNER_UNAVAILABLE';
export const VERIFICATION_REVOKED_CODE = 'VERIFICATION_REVOKED';

// 서버 재인증 대상 조회(RENEWAL_WINDOW_DAYS)와 같은 값
export const RENEWAL_WINDOW_DAYS = 30;

// 진행 중 = 발급 대기(QUEUED, #292) · 시작 전 · 실행 중
export const isAttemptActive = (attempt) => ['QUEUED', 'PENDING', 'RUNNING'].includes(attempt?.status);
export const isAttemptQueued = (attempt) => attempt?.status === 'QUEUED';

// 한국 시간 'MM/DD HH:mm'(숫자 글꼴로 보여 준다). 값이 없으면 null.
export const formatQueuedAt = (isoString) =>
  isoString ? slashDate(new Date(isoString).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5, 16)) : null;

// 발급 대기(#292) 안내. 하루 발급 한도(최근 24시간 10건)가 차서 자리가 나면 순서대로 보낸다.
export const getQueuedMessage = (attempt) => {
  const at = formatQueuedAt(attempt?.scheduledAt);
  return at
    ? `하루 발급 한도가 차서 기다리는 중이에요. ${at} 이후 순서대로 확인해요.`
    : '하루 발급 한도가 차서 기다리는 중이에요. 자리가 나면 순서대로 확인해요.';
};

// 부동산별 하루 2번(#292)을 넘었을 때 안내. retryAt: 다시 시도할 수 있는 시각(ISO).
export const getPropertyLimitMessage = (retryAt) => {
  const at = formatQueuedAt(retryAt);
  return at ? `이 호실은 하루에 2번까지 인증할 수 있어요. ${at} 이후에 다시 시도해 주세요.` : '이 호실은 하루에 2번까지 인증할 수 있어요. 내일 다시 시도해 주세요.';
};

// 만료까지 남은 날(KST 달력). 지났으면 음수, 만료일이 없으면 null.
export const getDaysUntilExpiry = (expiresAt, now = new Date()) =>
  expiresAt ? daysBetween(formatDateKST(now.toISOString()), formatDateKST(expiresAt)) : null;

const isWithinRenewalWindow = ({ verificationExpiresAt }, now) => {
  const days = getDaysUntilExpiry(verificationExpiresAt, now);
  return days !== null && days <= RENEWAL_WINDOW_DAYS;
};

// 호실 상세·인증 화면의 다음 행동. VERIFY: 첫 인증, RENEW: 재인증, INQUIRY: 인증 취소(안내만), null: 할 일 없음.
export const getVerificationAction = (ownership, now = new Date()) => {
  if (!ownership?.isActive) return null;
  switch (ownership.verificationStatus) {
    case 'REVOKED':
      return 'INQUIRY';
    case 'EXPIRED':
      return 'RENEW';
    case 'VERIFIED':
      return isWithinRenewalWindow(ownership, now) ? 'RENEW' : null;
    default:
      return 'VERIFY';
  }
};

// 만료되면 커뮤니티 쓰기 권한까지 잃는지. 권한은 법정동 단위라 같은 법정동에 유효한 호실이 남으면 잃지 않는다.
// verifiedLegalDongCodes에는 아직 만료 전인 대상 자신도 들어 있어, 만료 전이면 내 활성 소유 관계에서 다른 호실을 확인한다.
// 대상보다 먼저 끝나는 호실은 대상이 만료될 때 남아 있지 않으므로 세지 않는다.
export const losesCommunityAccess = (target, { verifiedLegalDongCodes = [], activeOwnerships = [] } = {}) => {
  const legalDongCode = target.property.complex.legalDongCode;
  if (!verifiedLegalDongCodes.includes(legalDongCode)) return true;
  if (target.verificationStatus === 'EXPIRED') return false;

  return !activeOwnerships.some(
    (ownership) =>
      ownership.id !== target.id &&
      ownership.property.complex.legalDongCode === legalDongCode &&
      ownership.verificationStatus === 'VERIFIED' &&
      (!ownership.verificationExpiresAt || ownership.verificationExpiresAt > target.verificationExpiresAt),
  );
};

export const buildRenewalMessage = (mentionsCommunity) =>
  mentionsCommunity
    ? '인증이 만료되면 호실 정보를 수정할 수 없고, 커뮤니티에 글을 쓸 수 없어요. 재인증하면 다시 쓸 수 있어요. 계약은 그대로 유지돼요.'
    : '인증이 만료되면 호실 정보를 수정할 수 없어요. 재인증하면 다시 수정할 수 있어요. 계약은 그대로 유지돼요.';

// 재인증 대상 → 화면에 쓸 안내
export const toRenewalNotices = (targets, context, now = new Date()) =>
  targets.map((target) => {
    const mentionsCommunity = losesCommunityAccess(target, context);
    return {
      id: target.id,
      propertyId: target.property.id,
      displayName: target.property.displayName,
      expiresOn: formatDateKST(target.verificationExpiresAt),
      daysUntilExpiry: getDaysUntilExpiry(target.verificationExpiresAt, now),
      isExpired: target.verificationStatus === 'EXPIRED',
      mentionsCommunity,
      message: buildRenewalMessage(mentionsCommunity),
    };
  });

// 소유 종료 사유 칩. 매도만 진행 중 계약이 있어도 끝나는 SOLD로 보내고, 나머지는 서버 기본값(SELF_ENDED)을 쓴다.
export const END_REASONS = [{ label: '매도', endReason: 'SOLD' }, { label: '증여' }, { label: '기타' }];

export const isSoldReason = (label) => END_REASONS.find((option) => option.label === label)?.endReason === 'SOLD';

export const toOwnershipEndBody = (label) => {
  const option = END_REASONS.find((item) => item.label === label);
  if (!option) return {};
  return option.endReason ? { reason: option.label, endReason: option.endReason } : { reason: option.label };
};

// 취득 연월 칸 안내. 일반건축물대장(다가구 등)으로 인증된 같은 건물의 내 다른 방이 있으면 서버가 함께 바꾼다
// (응답 sameBuildingOwnershipCount, 다가구는 건물째 매매라 취득 연월이 같다). 없으면 undefined.
export const toSameBuildingAcquiredHint = (ownership) => {
  const count = ownership?.sameBuildingOwnershipCount ?? 0;
  return count > 0 ? `같은 건물의 다른 방 ${count}개도 함께 바뀌어요` : undefined;
};
