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
import { findValidSnapshot, hashOwner, toSnapshotOwners } from './ledgerSnapshot.js';
import { selectRunner as defaultSelectRunner } from './runners/index.js';

export const CONSENT_TYPE = 'OWNERSHIP_VERIFICATION';
export const CONSENT_VERSION = '2026-11-18-identity-verification';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const START_TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

// 임대인 응답. 다른 사람의 존재가 드러나지 않게 상세 사유·읽은 소유자 수를 넣지 않는다.
const toAttemptResponse = (attempt) => ({
  id: attempt.id,
  ownershipId: attempt.ownershipId,
  status: attempt.status,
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
        snapshotOwners: ledgerKind ? toSnapshotOwners(result.owners, todayKst) : null,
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

// 대장 스냅숏에서 요청자 줄을 찾는다(#290). 있으면 { snapshot, acquiredYearMonth }, 없으면 null.
const findSnapshotMatch = async (tx, property, ownerHash, now) => {
  if (!ownerHash) return null;
  const snapshot = await findValidSnapshot(tx, property, now);
  const owner = snapshot?.owners.find((row) => row.ownerHash === ownerHash);
  return owner ? { snapshot, acquiredYearMonth: owner.acquiredYearMonth } : null;
};

// ownerHash: 회원 정보로 만든 요청자 해시(대장 스냅숏 대조용, #290).
// 돌려주는 값의 created가 true일 때만 실행기에 넘긴다(대장 발급). 스냅숏으로 인증했거나 막혔으면 false.
const createAttemptInTx = async (tx, user, { ownershipId, identityVerificationId, testMode, ownerHash }, req) => {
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

  // 진행 중 시도를 돌려줄 때는 쓰지 않고, 새 시도를 만들 때만 사용 처리한다.
  await markIdentityVerificationUsed(tx, user, identityVerificationId, now);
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
    after: { attemptId: attempt.id, propertyId: ownership.propertyId, ...(testMode ? { identityCheckSkipped: true } : {}) },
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
  return { attempt, created: true };
};

// POST /ownership-verifications. 러너 확인 → 본인인증 확인 → 시도 저장 → 실행. 진행 중 시도가 있으면 그 시도를 돌려준다.
// 본인인증 실패·인적사항 불일치는 시도·동의를 남기지 않고 거절한다.
// input.testMode(임시·시연용): 본인인증은 그대로 확인하되 회원 정보와의 인적사항 대조만 건너뛴다.
export const startOwnershipVerification = async (user, input, req, deps = {}) => {
  const { selectRunner = defaultSelectRunner, schedule = setImmediate, lookupIdentityVerification = fetchIdentityVerification } = deps;
  const runner = selectRunner();
  if (!runner) throw new AppError('VERIFICATION_RUNNER_UNAVAILABLE', 503, '권리자 인증을 준비 중입니다. 잠시 후 다시 시도해 주세요.');

  await expireStaleAttempts();

  // 회원가입 때 생년월일을 받기 전에 가입한 회원은 비교할 값이 없다.
  const identity = await loadIdentity(user.id);
  if (!identity.birthDate) {
    throw new AppError('OWNERSHIP_VERIFICATION_BIRTH_DATE_REQUIRED', 422, '회원 정보에 생년월일이 없어 인증할 수 없습니다. 관리자에게 문의해 주세요.');
  }

  const testMode = input.testMode === true;
  await assertIdentityVerified({
    identityVerificationId: input.identityVerificationId,
    identity,
    testMode,
    now: getNow(),
    lookup: lookupIdentityVerification,
  });

  const attemptInput = {
    ownershipId: input.ownershipId,
    identityVerificationId: input.identityVerificationId,
    testMode,
    ownerHash: hashOwner(identity),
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
export const findLatestAttempt = async (user, ownershipId) => {
  await expireStaleAttempts();
  const attempt = await prisma.ownershipVerificationAttempt.findFirst({
    where: { ownershipId, requestedBy: user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return attempt ? toAttemptResponse(attempt) : null;
};

// GET /ownership-verifications/in-progress. 화면 오른쪽 아래 진행 표시용. 내 진행 중(PENDING·RUNNING) 시도 전부, 오래된 순.
// 시도 응답에 호실 요약(id·displayName)을 더한다(호실 상세로 바로 이동하고 이름을 보여 주려고).
export const findInProgressAttempts = async (user) => {
  await expireStaleAttempts();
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
