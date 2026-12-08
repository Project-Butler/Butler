// 새 지역 바로 모으기(POST /api/v1/market-prices/complexes/:complexId/collect, 12/8) — 규칙 · 이유는 marketPriceRules.js "새 지역 바로 모으기".
// **요청 경로에서 원천(국토부)을 부르는 유일한 곳**(CLAUDE.md 3절 5번 예외). 시세 조회(GET, service/prices.js)는 지금처럼 표만 읽는다.
// 한 번에:
//   1. 자격 — 그 단지의 시군구에 활성 소유가 있는 회원만(아니면 403)
//   2. 시도 기록 — 시군구 잠금 안에서 "보관 기간에 모은 달 없음 · 10분 안 시도 없음" 을 보고 작업(Job) 한 줄을 쓴다. 아니면 받지 않고 SKIPPED
//   3. 받기 — 이번 달부터 거꾸로 13개월, 달마다 매매 → 전월세. 25초 안에서 하나씩(새 묶음은 요청 하나 몫이 남을 때만), 첫 실패에서 멈춤.
//      묶음 저장은 정기 실행과 같은 함수(collect.js collectOne — 묶음 잠금 · 지우고 넣기 · 실패면 예전 데이터 그대로)
//   4. 다 채웠으면 조회가 만든 대기 작업을 끝내고, 작업 한 줄에 결과를 적는다
// 다 못 채운 달은 정기 실행이 다음 새벽에 처음 보는 묶음으로 먼저 채운다(대기 작업이 걸린 시군구라 맨 앞). Vercel 전용 기능(waitUntil 등)은 쓰지 않는다 —
// 요청 안에서 끝까지 하고 응답한다(정기 실행을 회사 서버로 옮겨도 같게 돈다).

import { AppError } from '../../../platform/AppError.js';
import { prisma } from '../../../platform/prismaClient.js';
import { isUuid } from '../../../platform/uuid.js';
import { hasActiveOwnershipInSigungu } from '../../community/platformBridge.js';
import {
  COLLECT_NOW_BUDGET_MS,
  COLLECT_NOW_JOB_TYPE,
  COLLECT_NOW_LOCK_PREFIX,
  COLLECT_NOW_RETRY_AFTER_MS,
  COLLECT_NOW_STOPS_AT_FIRST_FAILURE,
  REQUEST_TIMEOUT_MS,
} from '../marketPriceRules.js';
import { nextScheduledRunAt, retentionMonths } from '../months.js';
import { completeBackfillJobs } from './backfillJobs.js';
import { collectOne, loadLinkIndex } from './collect.js';

const KINDS = ['TRADE', 'RENT'];

// 할 일(순수 함수) — 보관 기간의 달을 최근 달부터, 달마다 매매 → 전월세. 모두 처음 받는 묶음이라 건수 비교 없이 통째로 받는다
export const planCollectNowTasks = (sigunguCode, months) =>
  [...months].reverse().flatMap((yearMonth) => KINDS.map((kind) => ({ sigunguCode, yearMonth, kind, reason: 'BACKFILL' })));

// 시도 기록 — 시군구 잠금(트랜잭션이 끝나면 풀림) 안에서 확인하고 작업 한 줄을 쓴다. 동시에 두 요청이 와도 하나만 쓰고 나머지는 RECENTLY_TRIED.
// 반환 { jobId } 또는 { skipped: 'ALREADY_COLLECTING' | 'RECENTLY_TRIED' }
//   ALREADY_COLLECTING 보관 기간에 모은 달이 하나라도 있다 — 정기 실행이 채우는 중(화면은 DB 데이터만)
//   RECENTLY_TRIED     10분 안에 바로 모으기를 시도했거나(작업 기록), 정기 실행 · 바로 모으기가 그 시군구의 묶음을 시도했다(attemptedAt)
const claimCollectNow = ({ userId, sigunguCode, complexId, months, startedAt }) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${COLLECT_NOW_LOCK_PREFIX}:${sigunguCode}`}))`;
    const collected = await tx.marketCollection.count({ where: { sigunguCode, yearMonth: { in: months }, collectedAt: { not: null } } });
    if (collected > 0) return { skipped: 'ALREADY_COLLECTING' };
    // 10분 "안" — 정확히 10분 전의 시도는 넣지 않는다(그때부터 다시 받을 수 있다)
    const since = new Date(startedAt.getTime() - COLLECT_NOW_RETRY_AFTER_MS);
    const claimed = await tx.job.count({ where: { type: COLLECT_NOW_JOB_TYPE, createdAt: { gt: since }, payload: { path: ['sigunguCode'], equals: sigunguCode } } });
    const attempted = await tx.marketCollection.count({ where: { sigunguCode, attemptedAt: { gt: since } } });
    if (claimed > 0 || attempted > 0) return { skipped: 'RECENTLY_TRIED' };
    const job = await tx.job.create({
      // createdAt 을 시작 시각으로 적는다 — 10분 판단이 같은 시계를 보게(시도 시각 attemptedAt 도 이 시계)
      data: { type: COLLECT_NOW_JOB_TYPE, status: 'PROCESSING', payload: { sigunguCode, complexId }, requestedById: userId, attempts: 1, lockedAt: startedAt, createdAt: startedAt },
      select: { id: true },
    });
    return { jobId: job.id };
  });

const finishJob = (jobId, summary, error) =>
  prisma.job.update({
    where: { id: jobId },
    data: { status: error ? 'FAILED' : 'SUCCEEDED', result: summary, ...(error ? { error } : {}), lockedAt: null },
  });

// 결과 { sigunguCode, status, reason, planned, done, calls, failedCode, nextCollectionAt, elapsedMs }
//   status COLLECTED(13개월 × 매매 · 전월세를 다 채움) · PARTIAL(시간이 모자라 일부 — 나머지는 정기 실행) · FAILED(원천 실패에서 멈춤 — 모은 것은 저장됨) · SKIPPED(reason)
//   nextCollectionAt 다음 정기 실행 시각(ISO) — 화면의 "다음 수집" 문구
// fetchImpl · now · budgetMs · sleep 은 테스트용
export const collectComplexNow = async (user, complexId, { fetchImpl, now = Date.now, budgetMs = COLLECT_NOW_BUDGET_MS, sleep } = {}) => {
  const complex = isUuid(complexId) ? await prisma.complex.findUnique({ where: { id: complexId }, select: { id: true, regionId: true } }) : null;
  if (!complex) throw new AppError('COMPLEX_NOT_FOUND', 404, '단지를 찾을 수 없습니다.');
  const sigunguCode = complex.regionId.slice(0, 5);
  if (!(await hasActiveOwnershipInSigungu(user?.id, sigunguCode))) {
    throw new AppError('MARKET_PRICE_COLLECT_FORBIDDEN', 403, '이 지역에 호실을 등록한 임대인만 시세를 바로 모을 수 있습니다.');
  }

  const startedAt = now();
  const startedDate = new Date(startedAt);
  const months = retentionMonths(startedDate);
  const base = { sigunguCode, nextCollectionAt: nextScheduledRunAt(startedDate).toISOString() };
  const claim = await claimCollectNow({ userId: user.id, sigunguCode, complexId: complex.id, months, startedAt: startedDate });
  if (claim.skipped) return { ...base, status: 'SKIPPED', reason: claim.skipped, planned: 0, done: 0, calls: 0, failedCode: null, elapsedMs: now() - startedAt };

  const tasks = planCollectNowTasks(sigunguCode, months);
  const deadline = startedAt + budgetMs;
  const nowDate = () => new Date(now());
  let index;
  const getIndex = () => {
    index ??= loadLinkIndex(sigunguCode);
    return index;
  };
  const summary = { sigunguCode, planned: tasks.length, done: 0, calls: 0, failedCode: null, deferred: 0, jobsCompleted: 0 };
  try {
    for (const task of tasks) {
      // 요청 하나 + 저장 몫이 남아 있을 때만 새 묶음(정기 실행과 같은 규칙)
      if (now() + REQUEST_TIMEOUT_MS > deadline) break;
      const result = await collectOne(task, { fetchImpl, getIndex, nowDate, now, deadline, ...(sleep ? { sleep } : {}) });
      summary.calls += result.calls;
      if (result.ok) {
        summary.done += 1;
        continue;
      }
      // 다음 쪽을 부를 시간이 모자라 미룸(기록 없음) — 시간이 다 된 것이라 멈춘다
      if (result.deferred) {
        summary.deferred += 1;
        break;
      }
      summary.failedCode = result.code;
      if (COLLECT_NOW_STOPS_AT_FIRST_FAILURE) break;
    }
    // 다 채웠으면 조회(GET)가 만든 대기 작업을 끝낸다 — 정기 실행과 같은 함수(이번 시작 전에 만든 작업만)
    if (summary.done === tasks.length) summary.jobsCompleted = await completeBackfillJobs([sigunguCode], { startedAt: startedDate });
  } catch (error) {
    // 저장 · DB 오류(받기 실패는 collectOne 이 기록하고 돌려준다) — 작업을 닫고 그대로 던진다(errorHandler)
    await finishJob(claim.jobId, { ...summary, elapsedMs: now() - startedAt }, { code: 'INTERNAL' }).catch(() => {});
    throw error;
  }
  const status = summary.done === tasks.length ? 'COLLECTED' : summary.failedCode ? 'FAILED' : 'PARTIAL';
  const elapsedMs = now() - startedAt;
  await finishJob(claim.jobId, { ...summary, status, elapsedMs }, summary.failedCode ? { code: summary.failedCode } : null);
  return { ...base, status, reason: null, planned: summary.planned, done: summary.done, calls: summary.calls, failedCode: summary.failedCode, elapsedMs };
};
