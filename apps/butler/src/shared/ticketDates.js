// 수리 요청 날짜 계산(임대인·임차인 공용).

// 완료일(YYYY-MM-DD). 완료된 요청만 서버 completedOn(하우스 로그 날짜, 없으면 완료 처리한 날)을 쓴다. 없으면 null.
export const getTicketCompletedOn = (ticket) => (ticket?.status === 'DONE' ? (ticket.completedOn ?? null) : null);

// 날짜 입력칸 기본값: 오늘(한국 시간) YYYY-MM-DD.
export const todayDateInputValue = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
