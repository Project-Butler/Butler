// 권리자 인증 시도 저장·실행·결과 판정. 결과 반영은 platform/ownershipVerification.js.
import { ACTIVITY_TYPES, recordActivity } from '../../platform/activityLog.js';
import { AppError } from '../../platform/AppError.js';
import { audit } from '../../platform/audit.js';
import { getNow, getTodayKST } from '../../platform/dateUtils.js';
import { decryptField } from '../../platform/fieldCrypto.js';
import { lockOwnershipRow } from '../../platform/ownershipLock.js';
import {
  applyOwnershipVerification,
  applySnapshotVerificationInTx,
  expireStaleAttempts,
  failAttemptInTx,
} from '../../platform/ownershipVerification.js';
import {
  ACTIVE_ATTEMPT_STATUSES,
  buildLedgerTarget,
  getStartBlockReason,
  matchOwner,
  pickAcquiredYearMonth,
  RENEWAL_WINDOW_DAYS,
  resolveIdentity,
} from '../../platform/ownershipVerificationRules.js';
import { prisma } from '../../platform/prismaClient.js';
import { toOwnershipResponse, toPropertySummary } from '../../platform/propertySerializer.js';
import {
  assertIdentityVerified,
  fetchIdentityVerification,
  IDENTITY_VERIFICATION_USE_RETENTION_MS,
  identityVerificationError,
} from './identityVerification.js';
import { createDemoRunner, isDemoOwnership } from './demoVerification.js';
import { findPropertyRetryAt, findUserSlotAt, lockUserQuotaInTx, propertyLimitError } from './issueQuota.js';
import { findValidSnapshot, hashOwner, loadUserOwnerHash, purgeExpiredSnapshots, toSnapshotOwners } from './ledgerSnapshot.js';
import { selectRunner as defaultSelectRunner } from './runners/index.js';

export const CONSENT_TYPE = 'OWNERSHIP_VERIFICATION';
// 동의 문구(apps/butler landlord/web/utils/ownershipVerification.js VERIFICATION_CONSENT_ROWS)를 바꾸면 판을 올린다.
// 2026-12-02: 대장 소유자 정보(해시·취득 연월) 6개월 보관과 다른 소유자 인증 대조 용도를 문구에 넣음.
export const CONSENT_VERSION = '2026-12-02-ledger-snapshot';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const START_TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

// 임대인 응답. 다른 사람의 존재가 드러나지 않게 상세 사유·읽은 소유자 수를 넣지 않는다.
// scheduledAt(#292): 대기(QUEUED) 중이면 발급을 보낼 예정 시각, 아니면 null.
const toAttemptResponse = (attempt) => ({
  id: attempt.id,
  ownershipId: attempt.ownershipId,
  status: attempt.status,
  scheduledAt: attempt.status === 'QUEUED' ? (attempt.scheduledAt?.toISOString() ?? null) : null,
  createdAt: attempt.createdAt.toISOString(),
  finishedAt: attempt.finishedAt?.toISOString() ?? null,
});

// 원문이 들어 있을 수 있어 메시지는 남기지 않는다.
const logFailure = (label, attemptId, error) => {
  console.error(`[ownership-verification] ${label}`, attemptId, error?.code ?? error?.name ?? 'unknown');
};

const failRunningAttempt = (attemptId, reasonCode, extra) =>
  prisma.$transaction((tx) => failAttemptInTx(tx, attemptId, 'RUNNING', reasonCode, extra));

// 회원 정보의 이름·생년월일. 비교할 때마다 읽어 시도 행에는 생년월일을 두지 않는다.
const loadIdentity = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, birthDate: true } });
  // decryptField는 실패하면 null이다. 호출 쪽에서 INTERNAL로 구분한다.
  return resolveIdentity(user, { birthDate: decryptField(user?.birthDate ?? null) });
};

// 시연 주소 호실용 러너(#477). 인증을 요청한 회원을 대장 소유자로 본다.
const demoRunner = createDemoRunner({
  loadRequesterIdentity: async (attemptId) => {
    const attempt = await prisma.ownershipVerificationAttempt.findUnique({ where: { id: attemptId }, select: { requestedBy: true } });
    return loadIdentity(attempt.requestedBy);
  },
});

// 러너 결과 { kind, ledgerKind, owners } → 판정 → 반영. 늦은 결과는 버린다. 예외를 밖으로 내지 않는다(결과 원문 보호).
// 돌려주는 값: { accepted } — RUNNING 시도에 반영했는지.
export const receiveRunnerResult = async (attemptId, result, deps = {}) => {
  const ledgerKind = result.ledgerKind ?? null;
  const ownerCount = result.owners?.length ?? 0;
  const extra = { ledgerKind, ownerCount };
  try {
    if (result.kind !== 'OK') return { accepted: await failRunningAttempt(attemptId, result.kind, extra) };

    const attempt = await prisma.ownershipVerificationAttempt.findUnique({
      where: { id: attemptId },
      select: { status: true, requestedBy: true },
    });
    if (attempt?.status !== 'RUNNING') return { accepted: false };

    const identity = await loadIdentity(attempt.requestedBy);
    if (!identity.birthDate) return { accepted: await failRunningAttempt(attemptId, 'INTERNAL', extra) };

    const judged = matchOwner(identity, result.owners);
    if (judged !== 'VERIFIED') return { accepted: await failRunningAttempt(attemptId, judged, extra) };

    // 인증에 성공했을 때만: 전유부면 대장의 전용면적·층(result.unit)으로 호실 값을,
    // 본인 소유자 줄의 변동일자가 취득이면 그 연월로 취득 연월을 덮어쓴다.
    // 발급본의 소유자현황은 대장 스냅숏으로 남긴다(#290, 해시만). 못 읽은 줄은 해시를 만들 수 없어 빠진다.
    // 대장 종류를 모르면 스냅숏 대상(호실·건물)을 정할 수 없어 남기지 않는다.
    const todayKst = getTodayKST();
    const acquiredYearMonth = pickAcquiredYearMonth(identity, result.owners, todayKst);
    const applied = await applyOwnershipVerification(
      {
        attemptId,
        ledgerKind,
        ownerCount,
        unit: result.unit ?? null,
        acquiredYearMonth,
        // 시연 인증(#477)은 실제 대장이 아니라 스냅숏을 남기지 않는다.
        snapshotOwners: ledgerKind && !result.demo ? toSnapshotOwners(result.owners, todayKst) : null,
        verifiedVia: result.demo ? 'DEMO' : 'LEDGER',
      },
      deps,
    );
    return { accepted: applied.outcome !== 'IGNORED' };
  } catch (error) {
    logFailure('결과 반영 실패', attemptId, error);
    await failRunningAttempt(attemptId, 'INTERNAL', extra).catch((failure) => logFailure('실패 기록 실패', attemptId, failure));
    return { accepted: true };
  }
};

// PENDING → RUNNING으로 옮긴 쪽만 실행한다(0건이면 실행하지 않는다). 모든 예외를 잡아 FAILED로 끝낸다.
export const runAttempt = async (attemptId, runner, deps = {}) => {
  try {
    const { count } = await prisma.ownershipVerificationAttempt.updateMany({
      where: { id: attemptId, status: 'PENDING' },
      data: { status: 'RUNNING', updatedAt: getNow() },
    });
    if (count === 0) return;

    const attempt = await prisma.ownershipVerificationAttempt.findUnique({
      where: { id: attemptId },
      select: {
        requestedBy: true,
        ownership: { select: { property: { include: { complex: true } } } },
      },
    });
    const target = buildLedgerTarget(attempt.ownership.property);
    if (!target) {
      // 시작 단계에서 끝나 대장을 보내지 않았으므로 발급 한도에서 뺀다(#292).
      await prisma.ownershipVerificationAttempt.update({ where: { id: attemptId }, data: { dispatchedAt: null } });
      await failRunningAttempt(attemptId, 'NO_JIBUN_ADDRESS');
      return;
    }

    const result = await runner.run(target, { attemptId });
    if (result.kind !== 'DISPATCHED') await receiveRunnerResult(attemptId, result, deps);
  } catch (error) {
    logFailure('실행 실패', attemptId, error);
    await failRunningAttempt(attemptId, 'INTERNAL').catch((failure) => logFailure('실패 기록 실패', attemptId, failure));
  }
};

const findActiveAttempt = (client, ownershipId) =>
  client.ownershipVerificationAttempt.findFirst({ where: { ownershipId, status: { in: [...ACTIVE_ATTEMPT_STATUSES] } } });

// 본인인증 1건은 권리자 인증 시도 1건에만 쓴다. 같은 ID가 다시 오면 409.
const markIdentityVerificationUsed = async (tx, user, identityVerificationId, now) => {
  try {
    await tx.identityVerificationUse.create({ data: { identityVerificationId, userId: user.id, usedAt: now } });
  } catch (error) {
    if (error?.code === 'P2002') throw identityVerificationError('ALREADY_USED');
    throw error;
  }
};

// GET /api/cron/ownership-identity-verifications. 보관 기간(하루)이 지난 본인인증 사용 기록을 지운다.
// 지운 건수만 돌려준다(본인인증 ID·회원 ID는 응답·로그에 남기지 않는다).
export const purgeExpiredIdentityVerificationUses = async ({ now = getNow() } = {}) => {
  const cutoff = new Date(now.getTime() - IDENTITY_VERIFICATION_USE_RETENTION_MS);
  const { count } = await prisma.identityVerificationUse.deleteMany({ where: { usedAt: { lt: cutoff } } });
  return { deleted: count };
};

// 같은 cron(/api/cron/ownership-identity-verifications)에서 함께 부른다. 보관 기간(발급 + 6개월)이 지난 대장 스냅숏을 지운다.
// 지운 건수만 돌려준다(대상·소유자 해시는 응답·로그에 남기지 않는다).
export const purgeExpiredLedgerSnapshots = async ({ now = getNow() } = {}) => ({ deleted: await purgeExpiredSnapshots(prisma, now) });

// 대장 스냅숏에서 요청자 줄을 찾는다(#290). 있으면 { snapshot, acquiredYearMonth }, 없으면 null.
const findSnapshotMatch = async (tx, property, ownerHash, now) => {
  if (!ownerHash) return null;
  const snapshot = await findValidSnapshot(tx, property, now);
  const owner = snapshot?.owners.find((row) => row.ownerHash === ownerHash);
  return owner ? { snapshot, acquiredYearMonth: owner.acquiredYearMonth } : null;
};

// ownerHash: 회원 정보로 만든 요청자 해시(대장 스냅숏 대조용, #290).
// demo: 시연 주소 호실(#477). 본인인증 사용 기록·발급 한도를 건너뛰고 바로 실행기에 넘긴다.
// 돌려주는 값의 created가 true일 때만 실행기에 넘긴다(대장 발급). 스냅숏으로 인증했거나, 막혔거나, 대기에 넣었으면 false.
const createAttemptInTx = async (tx, user, { ownershipId, identityVerificationId, testMode, ownerHash, demo = false }, req) => {
  // 소유 종료·계약 쓰기와 같은 행 잠금으로 줄을 세운다. 이중 POST도 여기서 줄을 선다.
  const ownership = await lockOwnershipRow(tx, ownershipId);
  if (!ownership || ownership.userId !== user.id) throw new AppError('OWNERSHIP_NOT_FOUND', 404, '소유 관계를 찾을 수 없습니다.');
  if (ownership.endedAt) throw new AppError('OWNERSHIP_ENDED', 422, '이미 종료된 소유 관계입니다.');
  if (ownership.verificationStatus === 'REVOKED') {
    throw new AppError('VERIFICATION_REVOKED', 422, '인증이 취소된 소유 관계입니다. 관리자에게 문의해 주세요.');
  }

  const existing = await findActiveAttempt(tx, ownershipId);
  if (existing) return { attempt: existing, created: false };

  const now = getNow();
  const rows = await tx.ownership.findMany({
    where: { propertyId: ownership.propertyId, endedAt: null },
    select: { id: true },
  });
  const blockReason = getStartBlockReason(rows, ownershipId);

  // 진행 중 시도를 돌려줄 때는 쓰지 않고, 새 시도를 만들 때만 사용 처리한다. 시연 인증은 본인인증이 없다.
  if (!demo) await markIdentityVerificationUsed(tx, user, identityVerificationId, now);
  await tx.consent.create({
    data: { userId: user.id, type: CONSENT_TYPE, version: CONSENT_VERSION, agreed: true, agreedAt: now, ip: req?.ip ?? null },
  });
  const attempt = await tx.ownershipVerificationAttempt.create({
    data: { ownershipId, requestedBy: user.id },
  });

  const property = await tx.property.findUnique({
    where: { id: ownership.propertyId },
    select: { complexId: true, buildingNo: true, unitNo: true },
  });
  await audit.record({
    actor: user,
    action: 'OWNERSHIP_VERIFICATION_REQUESTED',
    resourceType: 'OWNERSHIP',
    resourceId: ownershipId,
    // [임시·테스트 모드] 본인인증 인적사항 대조를 건너뛴 시도임을 남긴다. 운영 배포 전 테스트 모드와 함께 제거.
    after: {
      attemptId: attempt.id,
      propertyId: ownership.propertyId,
      ...(testMode ? { identityCheckSkipped: true } : {}),
      ...(demo ? { demo: true } : {}),
    },
    req,
    client: tx,
  });
  await recordActivity(tx, {
    userId: user.id,
    type: ACTIVITY_TYPES.OWNERSHIP_VERIFICATION_REQUESTED,
    complexId: property.complexId,
    propertyId: ownership.propertyId,
    params: { attemptId: attempt.id, buildingNo: property.buildingNo, unitNo: property.unitNo },
  });

  // 인증할 수 없는 사람은 발급 없이 끝낸다.
  if (blockReason) {
    await failAttemptInTx(tx, attempt.id, 'PENDING', blockReason);
    return { attempt, created: false };
  }

  // 6개월 안의 대장 스냅숏에 있는 사람이면 대장을 다시 발급하지 않고 바로 인증한다(#290).
  // 스냅숏의 면적·층과 이 사람의 취득 연월도 채운다. 스냅숏을 덮어쓰지 않으므로 다른 인증자는 바꾸지 않는다.
  const match = await findSnapshotMatch(tx, { id: ownership.propertyId, ...property }, ownerHash, now);
  if (match) {
    await applySnapshotVerificationInTx(tx, { attemptId: attempt.id, ...match });
    return { attempt, created: false };
  }

  // 시연 인증은 발급하지 않으므로 한도에 세지 않는다(dispatchedAt을 남기지 않는다).
  if (demo) return { attempt, created: true };

  // 발급 한도(#292). 같은 사용자의 결정을 줄 세운 뒤, 최근 24시간 10건이 찼으면 대기에 넣는다.
  // 보내기로 정한 시각을 발급 시각(dispatchedAt)으로 남겨 한도를 센다.
  await lockUserQuotaInTx(tx, user.id);
  const slotAt = await findUserSlotAt(tx, user.id, now);
  if (slotAt) {
    await tx.ownershipVerificationAttempt.update({ where: { id: attempt.id }, data: { status: 'QUEUED', scheduledAt: slotAt } });
    return { attempt, created: false };
  }
  await tx.ownershipVerificationAttempt.update({ where: { id: attempt.id }, data: { dispatchedAt: now } });
  return { attempt, created: true };
};

// ── 대기 큐(#292) ──
// 대기(QUEUED) 중인 시도 하나를 자리가 있으면 꺼낸다(오래된 대기부터).
// 돌려주는 값: null(대기가 없거나 아직 자리가 없음) | { attemptId, dispatch }. dispatch가 true면 호출하는 쪽이 실행기에 넘긴다.
// 꺼낼 때 다시 확인한다: 그사이 소유 관계가 끝났거나 철회됐으면 발급 없이 OWNERSHIP_CHANGED로 끝내고,
// 그사이 대장 스냅숏에 들어왔으면 발급 없이 바로 인증한다.
const releaseNextInTx = async (tx, userId, now) => {
  await lockUserQuotaInTx(tx, userId);
  const queued = await tx.ownershipVerificationAttempt.findFirst({
    where: { requestedBy: userId, status: 'QUEUED' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, ownershipId: true },
  });
  if (!queued) return null;

  const slotAt = await findUserSlotAt(tx, userId, now);
  if (slotAt) {
    // 아직 자리가 없다. 보낼 수 있는 가장 이른 시각으로 맞춰 둔다(화면 안내·cron 대상).
    await tx.ownershipVerificationAttempt.updateMany({ where: { requestedBy: userId, status: 'QUEUED' }, data: { scheduledAt: slotAt } });
    return null;
  }

  const ownership = await lockOwnershipRow(tx, queued.ownershipId);
  if (!ownership || ownership.endedAt || ownership.verificationStatus === 'REVOKED') {
    await failAttemptInTx(tx, queued.id, 'QUEUED', 'OWNERSHIP_CHANGED');
    return { attemptId: queued.id, dispatch: false };
  }

  await tx.ownershipVerificationAttempt.update({ where: { id: queued.id }, data: { status: 'PENDING', scheduledAt: null } });
  const property = await tx.property.findUnique({ where: { id: ownership.propertyId }, select: { id: true, complexId: true, buildingNo: true } });
  const match = await findSnapshotMatch(tx, property, await loadUserOwnerHash(tx, userId), now);
  if (match) {
    await applySnapshotVerificationInTx(tx, { attemptId: queued.id, ...match });
    return { attemptId: queued.id, dispatch: false };
  }
  await tx.ownershipVerificationAttempt.update({ where: { id: queued.id }, data: { dispatchedAt: now } });
  return { attemptId: queued.id, dispatch: true };
};

const QUEUE_SWEEP_USER_LIMIT = 200;

// 대기 중인 시도를 자리가 나는 만큼 보낸다(#292). userId를 주면 그 사용자만(인증 요청·진행 상황 조회 때),
// 없으면 보낼 때가 된 대기가 있는 사용자 전부(하루 한 번 cron). 실행기를 쓸 수 없으면 보내지 않는다.
// 돌려주는 값: { released } — 대기에서 꺼낸 시도 수(발급·스냅숏 인증·OWNERSHIP_CHANGED 포함).
export const releaseQueuedAttempts = async ({ userId = null, selectRunner = defaultSelectRunner, schedule = setImmediate } = {}) => {
  const runner = selectRunner();
  if (!runner) return { released: 0 };
  const userIds = userId
    ? [userId]
    : (
        await prisma.ownershipVerificationAttempt.findMany({
          where: { status: 'QUEUED', scheduledAt: { lte: getNow() } },
          distinct: ['requestedBy'],
          select: { requestedBy: true },
          take: QUEUE_SWEEP_USER_LIMIT,
        })
      ).map((row) => row.requestedBy);

  let released = 0;
  for (const id of userIds) {
    for (;;) {
      const next = await prisma.$transaction((tx) => releaseNextInTx(tx, id, getNow()), START_TX_OPTIONS);
      if (!next) break;
      released += 1;
      if (!next.dispatch) continue;
      if (runner.awaitDispatch) await runAttempt(next.attemptId, runner);
      else schedule(() => runAttempt(next.attemptId, runner));
    }
  }
  return { released };
};

// 조회 중에 부르는 큐 보내기. 실패해도 조회는 그대로 답한다(원문 보호를 위해 코드만 남긴다).
const releaseQuietly = (userId, deps) =>
  releaseQueuedAttempts({ userId, ...deps }).catch((error) => logFailure('대기 보내기 실패', userId, error));

// 부동산별 하루 2번(#292). 다시 시도할 수 있는 시각, 시도할 수 있으면 null.
// 이 소유 관계에 진행 중 시도(대기 포함)가 있으면 새 시도를 만들지 않고 그 시도를 돌려주므로 막지 않는다.
// 내 소유 관계가 아니면 판단하지 않는다(시작 트랜잭션이 404로 거절한다).
const findPropertyBlock = async (user, ownershipId, now) => {
  const ownership = await prisma.ownership.findUnique({ where: { id: ownershipId }, select: { userId: true, propertyId: true } });
  if (!ownership || ownership.userId !== user.id) return null;
  if (await findActiveAttempt(prisma, ownershipId)) return null;
  return findPropertyRetryAt(prisma, user.id, ownership.propertyId, now);
};

// GET /ownership-verifications/availability?ownershipId= (#292). 화면이 본인인증을 띄우기 전에 부른다.
// 돌려주는 값: { available, retryAt(ISO|null), identityVerificationRequired }. 내 소유 관계가 아니면 404.
// identityVerificationRequired(#477): false면 시연 주소 호실이라 본인인증 없이 요청한다(한도도 없다).
export const findIssueAvailability = async (user, ownershipId) => {
  const ownership = await prisma.ownership.findUnique({ where: { id: ownershipId }, select: { userId: true } });
  if (!ownership || ownership.userId !== user.id) throw new AppError('OWNERSHIP_NOT_FOUND', 404, '소유 관계를 찾을 수 없습니다.');
  if (await isDemoOwnership(prisma, ownershipId)) return { available: true, retryAt: null, identityVerificationRequired: false };
  const retryAt = await findPropertyBlock(user, ownershipId, getNow());
  return { available: !retryAt, retryAt: retryAt?.toISOString() ?? null, identityVerificationRequired: true };
};

const throwIdentityVerificationIdRequired = () => {
  throw new AppError('VALIDATION_ERROR', 400, '요청 값이 올바르지 않습니다.', [
    { field: 'identityVerificationId', reason: '본인인증 ID가 필요합니다.' },
  ]);
};

// POST /ownership-verifications. 러너 확인 → 본인인증 확인 → 시도 저장 → 실행. 진행 중 시도가 있으면 그 시도를 돌려준다.
// 본인인증 실패·인적사항 불일치는 시도·동의를 남기지 않고 거절한다.
// input.testMode(임시·시연용): 본인인증은 그대로 확인하되 회원 정보와의 인적사항 대조만 건너뛴다.
// 시연 주소 호실(#477)은 발급 서버·본인인증·부동산별 한도 없이 시연 러너로 바로 판정한다(identityVerificationId 없어도 된다).
export const startOwnershipVerification = async (user, input, req, deps = {}) => {
  const { selectRunner = defaultSelectRunner, schedule = setImmediate, lookupIdentityVerification = fetchIdentityVerification } = deps;
  const demo = await isDemoOwnership(prisma, input.ownershipId);
  const runner = demo ? demoRunner : selectRunner();
  if (!runner) throw new AppError('VERIFICATION_RUNNER_UNAVAILABLE', 503, '권리자 인증을 준비 중입니다. 잠시 후 다시 시도해 주세요.');
  if (!demo && !input.identityVerificationId) throwIdentityVerificationIdRequired();

  await expireStaleAttempts();
  // 먼저 기다리던 대기부터 자리를 준다(#292).
  await releaseQuietly(user.id, { selectRunner, schedule });

  // 회원가입 때 생년월일을 받기 전에 가입한 회원은 비교할 값이 없다.
  const identity = await loadIdentity(user.id);
  if (!identity.birthDate) {
    throw new AppError('OWNERSHIP_VERIFICATION_BIRTH_DATE_REQUIRED', 422, '회원 정보에 생년월일이 없어 인증할 수 없습니다. 관리자에게 문의해 주세요.');
  }

  const testMode = input.testMode === true;
  if (!demo) {
    // 부동산별 하루 2번(#292). 본인인증 기록을 쓰기 전에 거절한다(대기에 넣지 않는다).
    const retryAt = await findPropertyBlock(user, input.ownershipId, getNow());
    if (retryAt) throw propertyLimitError(retryAt);

    await assertIdentityVerified({
      identityVerificationId: input.identityVerificationId,
      identity,
      testMode,
      now: getNow(),
      lookup: lookupIdentityVerification,
    });
  }

  const attemptInput = {
    ownershipId: input.ownershipId,
    identityVerificationId: input.identityVerificationId ?? null,
    testMode,
    ownerHash: hashOwner(identity),
    demo,
  };
  let outcome;
  try {
    // 스냅숏 대조로 인증까지 하면 기본 시간(5초)보다 길어질 수 있어 결과 반영과 같은 한도를 쓴다.
    outcome = await prisma.$transaction((tx) => createAttemptInTx(tx, user, attemptInput, req), START_TX_OPTIONS);
  } catch (error) {
    if (error?.code !== 'P2002') throw error;
    const existing = await findActiveAttempt(prisma, input.ownershipId);
    if (!existing) throw error;
    outcome = { attempt: existing, created: false };
  }

  const attemptId = outcome.attempt.id;
  if (outcome.created) {
    if (runner.awaitDispatch) await runAttempt(attemptId, runner);
    else schedule(() => runAttempt(attemptId, runner));
  }
  return toAttemptResponse(await prisma.ownershipVerificationAttempt.findUnique({ where: { id: attemptId } }));
};

// GET /ownership-verifications/:attemptId. 본인 것만.
export const findAttemptForUser = async (user, attemptId) => {
  await expireStaleAttempts();
  const attempt = await prisma.ownershipVerificationAttempt.findFirst({ where: { id: attemptId, requestedBy: user.id } });
  if (!attempt) throw new AppError('OWNERSHIP_VERIFICATION_NOT_FOUND', 404, '인증 시도를 찾을 수 없습니다.');
  return toAttemptResponse(attempt);
};

// GET /ownership-verifications?ownershipId= 호실 상세의 진행 표시용. 내 시도 중 최신 1건, 없으면 null.
// 조회할 때 내 대기 중인 시도를 자리가 나는 만큼 보낸다(#292).
export const findLatestAttempt = async (user, ownershipId, deps = {}) => {
  await expireStaleAttempts();
  await releaseQuietly(user.id, deps);
  const attempt = await prisma.ownershipVerificationAttempt.findFirst({
    where: { ownershipId, requestedBy: user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return attempt ? toAttemptResponse(attempt) : null;
};

// GET /ownership-verifications/in-progress. 화면 오른쪽 아래 진행 표시용. 내 진행 중(PENDING·RUNNING) 시도 전부, 오래된 순.
// 시도 응답에 호실 요약(id·displayName)을 더한다(호실 상세로 바로 이동하고 이름을 보여 주려고).
// 대기(QUEUED, #292)도 진행 중으로 함께 돌려준다. 조회할 때 내 대기 중인 시도를 자리가 나는 만큼 보낸다.
export const findInProgressAttempts = async (user, deps = {}) => {
  await expireStaleAttempts();
  await releaseQuietly(user.id, deps);
  const attempts = await prisma.ownershipVerificationAttempt.findMany({
    where: { requestedBy: user.id, status: { in: [...ACTIVE_ATTEMPT_STATUSES] } },
    include: { ownership: { include: { property: { include: { complex: true } } } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return attempts.map((attempt) => {
    const { id, displayName } = toPropertySummary(attempt.ownership.property);
    return { ...toAttemptResponse(attempt), property: { id, displayName } };
  });
};

// GET /ownership-verifications/renewal-targets. 만료 30일 이내·만료된 내 활성 소유 관계, 만료가 빠른 순.
export const findRenewalTargets = async (user, now = getNow()) => {
  const ownerships = await prisma.ownership.findMany({
    where: {
      userId: user.id,
      endedAt: null,
      verificationStatus: 'VERIFIED',
      verificationExpiresAt: { lte: new Date(now.getTime() + RENEWAL_WINDOW_DAYS * MS_PER_DAY) },
    },
    include: { property: { include: { complex: true } } },
    orderBy: [{ verificationExpiresAt: 'asc' }, { id: 'asc' }],
  });
  return ownerships.map((ownership) => toOwnershipResponse(ownership, toPropertySummary(ownership.property), now));
};
