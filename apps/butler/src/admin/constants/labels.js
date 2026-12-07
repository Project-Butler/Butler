// 서버 enum 값 → 화면 문구·Badge tone. 화면마다 따로 적지 않고 여기서만 바꾼다.
export const ROLE_LABEL = {
  LANDLORD: '임대인',
  TENANT: '임차인',
  ADMIN: '운영자',
};

export const USER_STATUS_LABEL = {
  ACTIVE: '정상',
  SUSPENDED: '정지',
  WITHDRAWN: '탈퇴',
};

export const USER_STATUS_TONE = {
  ACTIVE: 'success',
  SUSPENDED: 'danger',
  WITHDRAWN: 'default',
};

// 흰 표 안 점 색(StatusText). 정지는 확인이 필요해 주황, 탈퇴는 끝난 상태라 회색.
export const USER_STATUS_DOT = {
  ACTIVE: 'ok',
  SUSPENDED: 'warn',
  WITHDRAWN: 'slot',
};

export const VERIFICATION_STATUS_LABEL = {
  UNVERIFIED: '미인증',
  VERIFIED: '인증 완료',
  EXPIRED: '인증 만료',
  REVOKED: '인증 취소',
};

export const VERIFICATION_STATUS_TONE = {
  UNVERIFIED: 'pending',
  VERIFIED: 'verified',
  EXPIRED: 'warning',
  REVOKED: 'rejected',
};

// 흰 표 안 점 색(StatusText). 미인증은 확인이 필요해 주황, 만료는 회색, 인증 취소는 빨강.
export const VERIFICATION_STATUS_DOT = {
  UNVERIFIED: 'warn',
  VERIFIED: 'ok',
  EXPIRED: 'slot',
  REVOKED: 'crit',
};

export const END_REASON_LABEL = {
  SELF_ENDED: '본인 종료',
  SOLD: '매도',
  SUPERSEDED: '새 소유자 인증',
  ADMIN_ENDED: '운영자 종료',
  UNVERIFIED_EXPIRED: '미인증 자동 종료',
};

export const LEASE_TYPE_LABEL = {
  MONTHLY: '월세',
  JEONSE: '전세',
};

// 계약 상태(서버 계산, api-contract.md 10장). 임대인 앱과 같은 문구·tone.
export const CONTRACT_STATUS_LABEL = {
  UPCOMING: '시작 전',
  ACTIVE: '진행 중',
  EXPIRING_SOON: '만료 임박',
  EXPIRED: '만료',
  TERMINATED: '해지',
};

export const CONTRACT_STATUS_TONE = {
  UPCOMING: 'default',
  ACTIVE: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'default',
  TERMINATED: 'default',
};

// 감사 로그 액션(api-contract.md 10장). 등록형이라 모르는 값은 원래 값을 그대로 보여 준다.
export const AUDIT_ACTION_LABEL = {
  AUTH_LOGIN_FAILED: '로그인 연속 실패',
  AUTH_PASSWORD_RESET: '비밀번호 재설정',
  USER_STATUS_CHANGED: '회원 상태 변경',
  USER_WITHDRAWN: '회원 탈퇴',
  OWNERSHIP_CREATED: '소유 관계 등록',
  OWNERSHIP_VERIFICATION_REQUESTED: '권리자 인증 요청',
  OWNERSHIP_VERIFICATION_APPLIED: '권리자 인증 반영',
  OWNERSHIP_VERIFICATION_FAILED: '권리자 인증 실패',
  OWNERSHIP_VERIFICATION_VALIDITY_UPDATED: '인증 유효기간 변경',
  OWNERSHIP_ENDED: '소유 관계 종료',
  OWNERSHIP_REVOKED_BY_ADMIN: '권리자 인증 취소',
  OWNERSHIP_UNVERIFIED: '새 대장에 없어 미인증',
  OWNERSHIP_EXPIRED_UNVERIFIED: '유효기간 지나 미인증',
  LEDGER_SNAPSHOT_REPLACED: '대장 스냅숏 갱신',
  CONTRACT_CREATED: '계약 등록',
  CONTRACT_UPDATED: '계약 수정',
  CONTRACT_TERMINATED: '계약 해지',
  CONTRACT_VIEWED_BY_ADMIN: '운영자 계약 열람',
  TENANT_INVITATION_ISSUED: '임차인 초대',
  TENANT_INVITATION_ACCEPTED: '임차인 초대 수락',
  MANAGEMENT_LOG_UPDATED: '하우스 로그 수정',
  TICKET_STATUS_CHANGED: '요청 상태 변경',
  DOCUMENT_DOWNLOAD_URL_ISSUED: '문서 다운로드',
  DOCUMENT_DELETED: '문서 삭제',
  MESSAGE_HIDDEN: '메시지 숨김',
  COMPLEX_CREATED_BY_ADMIN: '단지 직접 등록',
  JOB_RETRIED: '작업 재시도',
};

export const JOB_STATUS_LABEL = {
  PENDING: '대기',
  PROCESSING: '실행 중',
  SUCCEEDED: '성공',
  FAILED: '실패',
};

export const JOB_STATUS_TONE = {
  PENDING: 'pending',
  PROCESSING: 'warning',
  SUCCEEDED: 'success',
  FAILED: 'danger',
};

// 흰 표 안 점 색(StatusText). 대기 회색 · 실행 중 초록 · 성공 ok · 실패 빨강.
export const JOB_STATUS_DOT = {
  PENDING: 'slot',
  PROCESSING: 'accent',
  SUCCEEDED: 'ok',
  FAILED: 'crit',
};

// 작업 type. 피처 팀이 접두어를 붙여 늘리는 값이라 모르는 값은 원래 값을 그대로 보여 준다.
export const JOB_TYPE_LABEL = {
  JUSO_REFRESH_MANUAL: 'juso 즉시 갱신',
  KAPT_BASIS_REFRESH_MANUAL: 'K-apt 즉시 갱신',
  KAPT_COMPLEX_SYNC: 'K-apt 단지 동기화',
  REFERENCE_DATA_DAILY: '참고 데이터 일일 갱신',
  EXTERNAL_API_HEALTH: '외부 API 상태 점검',
};

// 감사 로그 resourceType(등록형). 필터 선택지로 쓴다.
export const AUDIT_RESOURCE_TYPE_LABEL = {
  USER: '회원',
  OWNERSHIP: '소유 관계',
  CONTRACT: '계약',
  TICKET: '수리·점검 요청',
  MANAGEMENT_LOG: '하우스 로그',
  DOCUMENT: '문서',
  JOB: '작업',
  PLATFORM_SETTING: '운영 설정',
};

// 권리자 인증 시도(관리자 시도 목록). 사유는 관리자 화면에만 보여 준다.
export const VERIFICATION_ATTEMPT_STATUS_LABEL = {
  // 사용자당 하루 발급 한도를 넘어 기다리는 중(#292)
  QUEUED: '발급 대기',
  PENDING: '대기',
  RUNNING: '진행 중',
  VERIFIED: '인증',
  FAILED: '실패',
};

export const VERIFICATION_ATTEMPT_STATUS_TONE = {
  QUEUED: 'pending',
  PENDING: 'pending',
  RUNNING: 'warning',
  VERIFIED: 'verified',
  FAILED: 'danger',
};

export const VERIFICATION_REASON_LABEL = {
  NOT_MATCHED: '소유자 불일치',
  UNREADABLE: '대장 판독 불가',
  NOT_FIRST_REGISTRANT: '앞선 소유자 인증 취소 처리 전',
  NO_JIBUN_ADDRESS: '지번 주소 없음',
  ISSUE_INVALID: '발급 입력 오류',
  ISSUE_STOPPED: '발급 중단',
  ISSUE_FAILED: '발급 실패',
  OCR_FAILED: 'OCR 실패',
  TIMED_OUT: '시간 초과',
  OWNERSHIP_CHANGED: '소유 관계 변경',
  VERIFIED_OWNER_EXISTS: '인증된 소유자 있음',
  INTERNAL: '내부 오류',
};

export const LEDGER_KIND_LABEL = {
  GENERAL: '일반건축물대장',
  UNIT_EXCLUSIVE: '집합건축물대장(전유부)',
};

// 수리·점검 요청 상태 Badge tone. 라벨은 shared/ticketLabels.js(getTicketStatusLabel(status, 'ADMIN'))를 쓴다.
export const TICKET_STATUS_TONE = {
  OPEN: 'warning',
  IN_PROGRESS: 'pending',
  DONE: 'success',
  CANCELED: 'default',
};

// 문서 목록의 첨부 위치(서버 resourceType, documents/resourcePolicies.js SUPPORTED_RESOURCE_TYPES). 칩 순서도 이 순서다.
export const DOCUMENT_RESOURCE_TYPES = ['CONTRACT', 'OWNERSHIP', 'TICKET', 'MANAGEMENT_LOG', 'THREAD_MESSAGE', 'RENEWAL_NOTICE'];

export const DOCUMENT_RESOURCE_LABEL = {
  CONTRACT: '계약',
  OWNERSHIP: '소유 서류',
  TICKET: '수리 요청',
  MANAGEMENT_LOG: '하우스 로그',
  THREAD_MESSAGE: '메시지',
  RENEWAL_NOTICE: '갱신 통지',
};
