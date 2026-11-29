// Created: 2026-11-30 00:03
// 권리자 인증 대장 발급 한도(#292). 발급(대장 발급 + OCR) 비용과 반복 요청을 줄이려고 둔다.
// - 사용자당 최근 24시간 10건. 넘는 요청은 대기(QUEUED)에 넣고 자리가 나면 보낸다.
// - 부동산(호실)별로 사용자마다 최근 24시간 2번. 넘으면 바로 거절한다(대기에 넣지 않는다).
// 세는 것은 실제로 발급을 보낸 시도(dispatchedAt)뿐이다. 대장 스냅숏 대조로 끝난 인증과 시작 단계에서 끝난 시도는 세지 않는다.
// 발급 결과(발급본에 없음·읽지 못함·시스템 실패·성공)와 관계없이 보냈으면 센다.
import { AppError } from '../../platform/AppError.js';

export const USER_DAILY_ISSUE_LIMIT = 10;
export const PROPERTY_DAILY_ISSUE_LIMIT = 2;
export const ISSUE_WINDOW_MS = 24 * 60 * 60 * 1000;

// 최근 24시간에 보낸 시각들(오래된 순)과 한도 → 다음 자리가 나는 시각. 한도 안이면 null.
// 예: 한도 10, 보낸 시각 12개면 오래된 것부터 3번째(12 - 10 + 1)가 창에서 빠질 때 자리가 난다.
const nextSlotAt = (dispatchedTimes, limit) =>
  dispatchedTimes.length < limit ? null : new Date(dispatchedTimes[dispatchedTimes.length - limit].getTime() + ISSUE_WINDOW_MS);

const recentDispatches = async (client, where, now) => {
  const rows = await client.ownershipVerificationAttempt.findMany({
    where: { ...where, dispatchedAt: { gt: new Date(now.getTime() - ISSUE_WINDOW_MS) } },
    select: { dispatchedAt: true },
    orderBy: { dispatchedAt: 'asc' },
  });
  return rows.map((row) => row.dispatchedAt);
};

// 사용자당 한도. 자리가 있으면 null, 없으면 자리가 나는 시각.
export const findUserSlotAt = async (client, userId, now) =>
  nextSlotAt(await recentDispatches(client, { requestedBy: userId }, now), USER_DAILY_ISSUE_LIMIT);

// 부동산별 한도(그 사용자의 그 호실). 다시 시도할 수 있으면 null, 아니면 다시 시도할 수 있는 시각.
export const findPropertyRetryAt = async (client, userId, propertyId, now) =>
  nextSlotAt(await recentDispatches(client, { requestedBy: userId, ownership: { propertyId } }, now), PROPERTY_DAILY_ISSUE_LIMIT);

// 같은 사용자의 발급 결정을 줄 세운다(트랜잭션이 끝나면 풀린다). 동시에 요청해도 한도를 넘지 않게 한다.
export const lockUserQuotaInTx = (tx, userId) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`issue-quota:${userId}`}))`;

// 한국 시간 'YYYY-MM-DD HH:mm'
const formatKst = (date) => date.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);

export const propertyLimitError = (retryAt) =>
  new AppError(
    'RATE_LIMITED',
    429,
    `이 호실은 하루에 ${PROPERTY_DAILY_ISSUE_LIMIT}번까지 인증할 수 있어요. ${formatKst(retryAt)} 이후에 다시 시도해 주세요.`,
    [{ field: 'retryAt', reason: retryAt.toISOString() }],
  );
