// 임차인 내 정보(#428) 화면용 계산. 임차인 코드는 임대인 폴더를 가져다 쓸 수 없어서(test/lint/boundaries.test.js)
// 임대인 앱 내 정보(landlord/app/utils/scheduleView.js · myInfoView.js)와 같은 규칙을 여기에 둔다.

// 알림 받기 토글 → 끌 알림 type(notification-preferences 의 mutedTypes).
// 임차인이 받는 알림: 수리 요청 상태 변경(처리 시작·완료·취소, platform/ticketRules.js)과
// 계약 만료 임박(종료 120일 전, domains/cron/contractReminders.js, #430).
export const TENANT_NOTIFICATION_TOGGLES = [
  {
    key: 'ticketStatus',
    label: '수리 요청',
    description: '처리가 시작되거나 완료·취소될 때',
    types: ['TICKET_STATUS_CHANGED'],
  },
  { key: 'contractEnd', label: '계약 만료', description: '계약이 끝나기 전에 알려 드려요', types: ['CONTRACT_EXPIRING_SOON'] },
];

// 토글의 type 중 하나라도 꺼져 있으면 꺼진 것으로 본다(켜면 모두 켠다).
export const isToggleOn = (mutedTypes, types) => types.every((type) => !mutedTypes.includes(type));

// 다른 토글이 끈 type 은 그대로 두고 이 토글의 type 만 넣거나 뺀다.
export const setToggle = (mutedTypes, types, on) =>
  on ? mutedTypes.filter((type) => !types.includes(type)) : [...mutedTypes.filter((type) => !types.includes(type)), ...types];

// 계정 동그라미에 넣을 이름 첫 글자
export const getInitial = (name) => (name ?? '').trim().charAt(0);
