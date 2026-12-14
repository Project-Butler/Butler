// 권리자 인증 결과 반영(계약 9장 applyOwnershipVerification). 소유자 이름·번호·생년월일은 받지 않는다 — 판정은 호출 쪽이 끝낸다.
import { ACTIVITY_TYPES, recordActivity } from './activityLog.js';
import { audit } from './audit.js';
import { getNow } from './dateUtils.js';
import { endOwnershipInTx } from './ownershipEnd.js';
import { lockActiveOwnershipRows, lockOwnershipRow } from './ownershipLock.js';
import { computeOwnershipVerificationStatus } from './ownershipStatus.js';
import {
  ACTIVE_ATTEMPT_STATUSES,
  computeVerificationExpiry,
  DEFAULT_VALIDITY_YEARS,
  parseValidityYears,
  STALE_ATTEMPT_MS,
  TIMEOUT_ATTEMPT_STATUSES,
  UNVERIFIED_RETENTION_DAYS,
} from './ownershipVerificationRules.js';
import { prisma } from './prismaClient.js';
import { isUuid } from './uuid.js';
// 인증 전 기록의 첨부 파일 삭제(H-37). storage/index.js는 service를 import하지 않아 순환이 없다.
import { removeStoredObjects } from '../domains/documents/storage/index.js';
// 대장 스냅숏(#290, B팀 피처). ledgerSnapshot.js는 이 파일을 import하지 않아 순환이 없다.
import {
  loadUserOwnerHash,
  lockSnapshotTargetInTx,
  snapshotUnit,
  writeSnapshotInTx,
} from '../domains/ownershipVerifications/ledgerSnapshot.js';

export const VALIDITY_SETTING_KEY = 'OWNERSHIP_VERIFICATION_VALIDITY_YEARS';
const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };
const STALE_SWEEP_LIMIT = 200;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const readValiditySetting = async (client = prisma) => {
  const row = await client.platformSetting.findUnique({ where: { key: VALIDITY_SETTING_KEY } });
  return { validityYears: parseValidityYears(row?.value) ?? DEFAULT_VALIDITY_YEARS, updatedAt: row?.updatedAt ?? null };
};

export const writeValiditySetting = (client, years) =>
  client.platformSetting.upsert({
    where: { key: VALIDITY_SETTING_KEY },
    create: { key: VALIDITY_SETTING_KEY, value: String(years) },
    update: { value: String(years) },
  });

// 시도를 끝내는 유일한 함수. expectedStatus가 아니면 false.
export const finishAttempt = async (tx, attemptId, expectedStatus, result) => {
  const now = getNow();
  const { count } = await tx.ownershipVerificationAttempt.updateMany({
    where: { id: attemptId, status: expectedStatus },
    data: {
      status: result.status,
      reasonCode: result.reasonCode ?? null,
      ledgerKind: result.ledgerKind ?? undefined,
      ownerCount: result.ownerCount ?? undefined,
      verifiedVia: result.verifiedVia ?? undefined,
      finishedAt: now,
      updatedAt: now,
    },
  });
  return count > 0;
};

const loadAttemptContext = (tx, attemptId) =>
  tx.ownershipVerificationAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      ownershipId: true,
      requestedBy: true,
      ownership: { select: { propertyId: true, property: { select: { complexId: true, buildingNo: true, unitNo: true } } } },
    },
  });

const toUnitParams = (property) => ({ buildingNo: property.buildingNo, unitNo: property.unitNo });

// 실패로 끝내고 감사(사유 포함)·활동(사유 없음)을 남긴다. 이미 끝났으면 false.
export const failAttemptInTx = async (tx, attemptId, expectedStatus, reasonCode, { ledgerKind, ownerCount } = {}) => {
  const finished = await finishAttempt(tx, attemptId, expectedStatus, { status: 'FAILED', reasonCode, ledgerKind, ownerCount });
  if (!finished) return false;

  const attempt = await loadAttemptContext(tx, attemptId);
  await audit.record({
    action: 'OWNERSHIP_VERIFICATION_FAILED',
    resourceType: 'OWNERSHIP',
    resourceId: attempt.ownershipId,
    summary: reasonCode,
    after: { attemptId, reasonCode },
    client: tx,
  });
  await recordActivity(tx, {
    userId: attempt.requestedBy,
    type: ACTIVITY_TYPES.OWNERSHIP_VERIFICATION_FAILED,
    complexId: attempt.ownership.property.complexId,
    propertyId: attempt.ownership.propertyId,
    params: { attemptId, ...toUnitParams(attempt.ownership.property) },
  });
  return true;
};

// 10분이 지난 시작 전·실행 중 시도를 TIMED_OUT으로 끝낸다(전역). 조건 갱신이라 동시에 돌아도 한 번만 끝난다.
// 대기(QUEUED, #292)는 넣지 않는다. 대기에서 나온 시도는 만든 시각이 오래돼서, 발급을 보낸 시각(dispatchedAt)부터 센다.
export const expireStaleAttempts = async ({ client = prisma, now = getNow() } = {}) => {
  const cutoff = new Date(now.getTime() - STALE_ATTEMPT_MS);
  const stale = await client.ownershipVerificationAttempt.findMany({
    where: {
      status: { in: [...TIMEOUT_ATTEMPT_STATUSES] },
      OR: [{ dispatchedAt: { lt: cutoff } }, { dispatchedAt: null, createdAt: { lt: cutoff } }],
    },
    select: { id: true, status: true },
    orderBy: { createdAt: 'asc' },
    take: STALE_SWEEP_LIMIT,
  });

  let expired = 0;
  for (const { id, status } of stale) {
    const finished = await client.$transaction((tx) => failAttemptInTx(tx, id, status, 'TIMED_OUT'));
    if (finished) expired += 1;
  }
  return expired;
};

// 다시 인증하면 미인증으로 바뀌었던 시각·이유(#290)를 비운다.
const defaultSaveVerified = (tx, { ownershipId, attemptId, verifiedAt, expiresAt }) =>
  tx.ownership.update({
    where: { id: ownershipId },
    data: {
      verificationStatus: 'VERIFIED',
      verifiedAt,
      verificationExpiresAt: expiresAt,
      checkId: attemptId,
      unverifiedAt: null,
      unverifiedReason: null,
    },
  });

// 지울 파일 경로(인증 전 기록의 첨부, H-37)를 돌려준다. 호출하는 쪽이 커밋 뒤 removeStoredObjects로 지운다.
const endOwnerAutomatically = async (tx, row, endReason) => {
  const { ownership: ended, removedPaths } = await endOwnershipInTx(tx, row, { endReason, note: null, checkActiveContracts: false });
  await audit.record({
    action: 'OWNERSHIP_ENDED',
    resourceType: 'OWNERSHIP',
    resourceId: row.id,
    summary: endReason,
    after: { endReason },
    client: tx,
  });
  await recordActivity(tx, {
    userId: row.userId,
    type: ACTIVITY_TYPES.OWNERSHIP_ENDED,
    complexId: ended.property.complexId,
    propertyId: ended.propertyId,
    params: { ...toUnitParams(ended.property), endReason },
  });
  return removedPaths;
};

// 유효기간이 지난 인증을 미인증으로 바꾼다(cron, #296). 만료는 저장값이 아니라 계산값이라, 바꾸지 않으면 자동 종료 대상이 되지 않는다.
// - 미인증이 된 시각(unverifiedAt)에는 cron이 돈 시각이 아니라 원래 만료일을 넣는다. cron이 늦게 돌아도 종료 기한(90일)이 늘지 않게.
// - 처음 인증 시각·인증 시각은 지우지 않는다(지우면 소유 관계가 끝날 때 관리 로그가 인증 전 기록처럼 지워진다, H-37).
// - 진행 중 시도(재인증)가 있으면 이번에는 건너뛴다. 결과가 오면 다시 VERIFIED가 된다.
export const unverifyExpiredOwnerships = async ({ now = getNow() } = {}) => {
  const noActiveAttempt = { verificationAttempts: { none: { status: { in: [...ACTIVE_ATTEMPT_STATUSES] } } } };
  const candidates = await prisma.ownership.findMany({
    where: { endedAt: null, verificationStatus: 'VERIFIED', verificationExpiresAt: { lt: now }, ...noActiveAttempt },
    select: { id: true },
    orderBy: { verificationExpiresAt: 'asc' },
    take: STALE_SWEEP_LIMIT,
  });

  let unverified = 0;
  for (const { id } of candidates) {
    const changed = await prisma.$transaction(async (tx) => {
      const row = await lockOwnershipRow(tx, id);
      if (!row || row.endedAt || computeOwnershipVerificationStatus(row, now) !== 'EXPIRED') return false;
      const active = await tx.ownershipVerificationAttempt.count({ where: { ownershipId: id, status: { in: [...ACTIVE_ATTEMPT_STATUSES] } } });
      if (active > 0) return false;
      await tx.ownership.update({
        where: { id },
        data: { verificationStatus: 'UNVERIFIED', unverifiedAt: row.verificationExpiresAt, unverifiedReason: 'EXPIRED' },
      });
      // 새 대장에 없어서 미인증이 된 경우(OWNERSHIP_UNVERIFIED)와 관리자 감사 로그에서 구분되게 액션을 따로 둔다.
      await audit.record({
        action: 'OWNERSHIP_EXPIRED_UNVERIFIED',
        resourceType: 'OWNERSHIP',
        resourceId: id,
        summary: 'EXPIRED',
        after: { unverifiedReason: 'EXPIRED', verificationExpiresAt: row.verificationExpiresAt },
        client: tx,
      });
      return true;
    });
    if (changed) unverified += 1;
  }
  return { unverified };
};

// 미인증 소유 관계를 자동으로 끝낼 기한(#296). 미인증이 된 이유마다 다르다.
// - 한 번도 인증하지 않음(unverifiedAt 없음): 등록한 날부터 30일
// - 새 대장에 없어서 미인증(NOT_IN_LEDGER): 미인증이 된 시각부터 30일
// - 유효기간이 지나 미인증(EXPIRED): 원래 만료일부터 90일
export const EXPIRED_UNVERIFIED_RETENTION_DAYS = 90;
const unverifiedDeadlineOf = (row) => {
  if (!row.unverifiedAt) return new Date(row.startedAt.getTime() + UNVERIFIED_RETENTION_DAYS * MS_PER_DAY);
  const days = row.unverifiedReason === 'EXPIRED' ? EXPIRED_UNVERIFIED_RETENTION_DAYS : UNVERIFIED_RETENTION_DAYS;
  return new Date(row.unverifiedAt.getTime() + days * MS_PER_DAY);
};

// 기한 안에 인증하지 않은 미인증 소유 관계를 끝낸다(cron). 진행 중 시도가 있으면 이번에는 건너뛴다.
export const endAbandonedUnverifiedOwnerships = async ({ now = getNow() } = {}) => {
  const daysAgo = (days) => new Date(now.getTime() - days * MS_PER_DAY);
  const noActiveAttempt = { verificationAttempts: { none: { status: { in: [...ACTIVE_ATTEMPT_STATUSES] } } } };
  const candidates = await prisma.ownership.findMany({
    where: {
      endedAt: null,
      verificationStatus: 'UNVERIFIED',
      ...noActiveAttempt,
      OR: [
        { unverifiedAt: null, startedAt: { lt: daysAgo(UNVERIFIED_RETENTION_DAYS) } },
        { unverifiedReason: 'NOT_IN_LEDGER', unverifiedAt: { lt: daysAgo(UNVERIFIED_RETENTION_DAYS) } },
        { unverifiedReason: 'EXPIRED', unverifiedAt: { lt: daysAgo(EXPIRED_UNVERIFIED_RETENTION_DAYS) } },
      ],
    },
    select: { id: true },
    orderBy: { startedAt: 'asc' },
    take: STALE_SWEEP_LIMIT,
  });

  let ended = 0;
  for (const { id } of candidates) {
    const removedPaths = await prisma.$transaction(async (tx) => {
      const row = await lockOwnershipRow(tx, id);
      if (!row || row.endedAt || row.verificationStatus !== 'UNVERIFIED') return null;
      // 잠금 안에서 기한을 다시 본다(그사이 다시 인증했다가 또 미인증이 됐을 수 있다).
      if (unverifiedDeadlineOf(row) > now) return null;
      const active = await tx.ownershipVerificationAttempt.count({ where: { ownershipId: id, status: { in: [...ACTIVE_ATTEMPT_STATUSES] } } });
      if (active > 0) return null;
      return endOwnerAutomatically(tx, row, 'UNVERIFIED_EXPIRED');
    });
    if (removedPaths) {
      ended += 1;
      await removeStoredObjects(removedPaths);
    }
  }
  return { ended };
};

// 잠근 활성 행(rows)에서 ownershipId를 인증할 수 있는지. 막히면 { reasonCode }, 아니면 { mine }.
// #290부터 호실당 인증자를 여러 명 허용한다. 다른 유효한 인증자(VERIFIED_OWNER_EXISTS)나 앞선 철회자(NOT_FIRST_REGISTRANT)가
// 있어도 막지 않는다. 내 행이 없어졌거나 철회됐을 때만 막는다.
const checkVerifiable = (rows, ownershipId) => {
  const mine = rows.find((row) => row.id === ownershipId);
  if (!mine || mine.verificationStatus === 'REVOKED') return { reasonCode: 'OWNERSHIP_CHANGED' };
  return { mine };
};

// 인증을 저장한다: 내 행을 VERIFIED로 저장한 뒤 감사·활동을 남긴다.
// #290 전에는 같은 호실의 만료·미인증인 다른 행을 SUPERSEDED로 자동 종료했지만, 공동 소유자의 등록까지 끝나 버려 없앴다.
// 미인증 등록의 정리는 자동 종료(endAbandonedUnverifiedOwnerships)만 맡는다. 돌려주는 값(지울 파일 경로)은 이제 늘 빈 배열이다.
// sharedFromOwnershipId: 같은 건물의 다른 방 인증을 이어받은 경우 그 소유 관계 id(감사에만 남긴다).
// ledgerUnit: 대장(전유부) 값으로 호실 면적·층을 덮어쓴 경우 쓴 값(감사에만 남긴다).
// acquiredYearMonth: 있으면 취득 연월을 이 값으로 덮어쓴다(대장 소유자현황 변동일자, 또는 같은 건물에서 이어받은 값).
const saveVerifiedInTx = async (
  tx,
  { mine, property, attemptId, now, expiresAt, saveVerified, sharedFromOwnershipId = null, ledgerUnit = null, acquiredYearMonth = null },
) => {
  const removedPaths = [];
  await saveVerified(tx, { ownershipId: mine.id, attemptId, verifiedAt: now, expiresAt });
  // 처음 인증 시각은 한 번만 채운다(재인증으로 덮어써지는 verifiedAt과 별개, 하우스 로그 H-37·H-44).
  await tx.ownership.updateMany({ where: { id: mine.id, firstVerifiedAt: null }, data: { firstVerifiedAt: now } });
  if (acquiredYearMonth) await tx.ownership.update({ where: { id: mine.id }, data: { acquiredYearMonth } });

  await audit.record({
    action: 'OWNERSHIP_VERIFICATION_APPLIED',
    resourceType: 'OWNERSHIP',
    resourceId: mine.id,
    summary: 'VERIFIED',
    after: {
      attemptId,
      verificationStatus: 'VERIFIED',
      verificationExpiresAt: expiresAt,
      ...(sharedFromOwnershipId ? { sharedFromOwnershipId } : {}),
      ...(ledgerUnit ? { ledgerUnit } : {}),
      ...(acquiredYearMonth ? { acquiredYearMonth } : {}),
    },
    client: tx,
  });
  await recordActivity(tx, {
    userId: mine.userId,
    type: ACTIVITY_TYPES.OWNERSHIP_VERIFIED,
    complexId: property.complexId,
    propertyId: mine.propertyId,
    params: { attemptId, expiresAt: expiresAt.toISOString(), ...toUnitParams(property) },
  });
  return removedPaths;
};

// ── 같은 건물 인증 공유(2026-11-25 사용자 결정) ──
// 일반건축물대장(다가구 등)은 건물 전체가 1건이라, 한 방의 인증이 그 건물 전체의 소유를 확인한 것이다.
// 그래서 같은 건물(같은 단지·동)의 내 다른 활성 방에도 같은 인증을 적용한다. 만료일은 원래 방과 같다.
// 집합건축물대장(전유부)은 방마다 대장이 달라 공유하지 않는다.
// 방마다 일반 인증과 같은 규칙을 거친다 — 철회된 방은 건너뛴다(#290부터 다른 사람이 인증한 방도 적용한다, 공동 소유).

// 다가구는 건물째 사고팔아 취득 연월도 같다(2026-11-26 사용자 결정) — source.acquiredYearMonth가 있으면 함께 적용한다.
// source: { ownershipId, userId, attemptId, expiresAt, acquiredYearMonth? }, target: { id, propertyId, property }
const shareToOwnershipInTx = async (tx, source, target, { now, saveVerified }) => {
  const rows = await lockActiveOwnershipRows(tx, target.propertyId);
  const checked = checkVerifiable(rows, target.id);
  if (checked.reasonCode) return [];
  return saveVerifiedInTx(tx, {
    ...checked,
    property: target.property,
    attemptId: source.attemptId,
    now,
    expiresAt: source.expiresAt,
    saveVerified,
    sharedFromOwnershipId: source.ownershipId,
    acquiredYearMonth: source.acquiredYearMonth ?? null,
  });
};

// check_id 중 일반건축물대장으로 인증된 시도 id들. check_id는 문자열 칸이라 시드 표식(REHEARSAL_2612_C 등)처럼
// 시도 id(UUID)가 아닌 값이 있을 수 있다 — 그대로 조회하면 Prisma가 P2023을 던지므로 빼고, 그런 행은 일반 인증이 아닌 것으로 본다.
const findGeneralAttemptIds = async (client, checkIds) => {
  const attemptIds = [...new Set(checkIds.filter(isUuid))];
  if (attemptIds.length === 0) return new Set();
  const generalAttempts = await client.ownershipVerificationAttempt.findMany({
    where: { id: { in: attemptIds }, status: 'VERIFIED', ledgerKind: 'GENERAL' },
    select: { id: true },
  });
  return new Set(generalAttempts.map((attempt) => attempt.id));
};

// 같은 건물 묶음: ownershipId가 일반건축물대장으로 인증된 유효한 행이면, 같은 건물(단지·동)의 내 다른 활성 행 중
// 역시 일반건축물대장으로 인증된 유효한 행의 id들. 아니면 []. 취득 연월을 건물 전체에 맞출 때 쓴다(다가구는 건물째 매매).
export const findGeneralBuildingSiblingIds = async (client, ownershipId, now = getNow()) => {
  const mine = await client.ownership.findUnique({
    where: { id: ownershipId },
    select: { id: true, userId: true, endedAt: true, verificationStatus: true, verificationExpiresAt: true, checkId: true, property: { select: { complexId: true, buildingNo: true } } },
  });
  if (!mine || mine.endedAt || !isUuid(mine.checkId) || computeOwnershipVerificationStatus(mine, now) !== 'VERIFIED') return [];

  const siblings = await client.ownership.findMany({
    where: {
      userId: mine.userId,
      endedAt: null,
      id: { not: mine.id },
      verificationStatus: 'VERIFIED',
      verificationExpiresAt: { gt: now },
      checkId: { not: null },
      property: { complexId: mine.property.complexId, buildingNo: mine.property.buildingNo },
    },
    select: { id: true, checkId: true },
    orderBy: { id: 'asc' },
  });
  const generalIds = await findGeneralAttemptIds(client, [mine.checkId, ...siblings.map((row) => row.checkId)]);
  if (!generalIds.has(mine.checkId)) return [];
  return siblings.filter((row) => generalIds.has(row.checkId)).map((row) => row.id);
};

// 같은 건물 묶음의 다른 방 취득 연월을 value로 맞춘다. 바꾼 행 수를 돌려준다.
export const syncBuildingAcquiredYearMonthInTx = async (tx, ownershipId, value, now = getNow()) => {
  const ids = await findGeneralBuildingSiblingIds(tx, ownershipId, now);
  if (ids.length === 0) return 0;
  const { count } = await tx.ownership.updateMany({ where: { id: { in: ids } }, data: { acquiredYearMonth: value } });
  return count;
};

const SHARE_TARGET_SELECT = { id: true, propertyId: true, property: { select: { complexId: true, buildingNo: true, unitNo: true } } };

// 인증한 방(source)과 같은 건물의 내 다른 활성 방 전부에 적용한다(이미 인증된 방은 만료일을 함께 갱신).
// 여러 호실을 잠그므로 호실 id 순서로 잠가 교착을 줄인다. 지울 첨부 파일 경로를 돌려준다.
const shareToBuildingInTx = async (tx, source, building, { now, saveVerified }) => {
  const targets = await tx.ownership.findMany({
    where: {
      userId: source.userId,
      endedAt: null,
      id: { not: source.ownershipId },
      property: { complexId: building.complexId, buildingNo: building.buildingNo },
    },
    select: SHARE_TARGET_SELECT,
    orderBy: [{ propertyId: 'asc' }, { id: 'asc' }],
  });
  const removedPaths = [];
  for (const target of targets) removedPaths.push(...(await shareToOwnershipInTx(tx, source, target, { now, saveVerified })));
  return removedPaths;
};

// 호실 등록(POST /properties) 트랜잭션 안에서 부른다. 같은 건물에 일반건축물대장으로 인증된 내 방이 있으면
// 새로 만든 소유 관계에 그 인증을 적용한다. 돌려주는 값: { shared, removedPaths } — removedPaths는 커밋 뒤 지운다.
// acquiredYearMonth: 등록 때 사용자가 입력한 취득 연월. 공유되면 이 값을 새 방과 같은 건물의 다른 방 전체에 적용하고,
//   입력이 없으면 원래 방의 취득 연월을 새 방에 복사한다(2026-11-26 사용자 결정: 사용자 입력이 우선).
export const shareBuildingVerificationOnRegisterInTx = async (
  tx,
  { ownershipId, acquiredYearMonth = null, now = getNow(), saveVerified = defaultSaveVerified },
) => {
  const target = await tx.ownership.findUnique({ where: { id: ownershipId }, select: { ...SHARE_TARGET_SELECT, userId: true } });
  if (!target) return { shared: false, removedPaths: [] };

  const candidates = await tx.ownership.findMany({
    where: {
      userId: target.userId,
      endedAt: null,
      id: { not: target.id },
      verificationStatus: 'VERIFIED',
      verificationExpiresAt: { gt: now },
      checkId: { not: null },
      property: { complexId: target.property.complexId, buildingNo: target.property.buildingNo },
    },
    select: { id: true, userId: true, checkId: true, verificationExpiresAt: true, acquiredYearMonth: true },
    orderBy: [{ verificationExpiresAt: 'desc' }, { id: 'asc' }],
  });
  if (candidates.length === 0) return { shared: false, removedPaths: [] };

  const generalIds = await findGeneralAttemptIds(tx, candidates.map((row) => row.checkId));
  const source = candidates.find((row) => generalIds.has(row.checkId));
  if (!source) return { shared: false, removedPaths: [] };

  const removedPaths = await shareToOwnershipInTx(
    tx,
    {
      ownershipId: source.id,
      userId: source.userId,
      attemptId: source.checkId,
      expiresAt: source.verificationExpiresAt,
      acquiredYearMonth: acquiredYearMonth ?? source.acquiredYearMonth,
    },
    target,
    { now, saveVerified },
  );
  const after = await tx.ownership.findUnique({ where: { id: target.id }, select: { verificationStatus: true } });
  const shared = after.verificationStatus === 'VERIFIED';
  if (shared && acquiredYearMonth) await syncBuildingAcquiredYearMonthInTx(tx, target.id, acquiredYearMonth, now);
  return { shared, removedPaths };
};

// 대장(전유부)에서 읽은 전용면적·층으로 호실 값을 덮어쓴다(2026-11-26 사용자 결정: 입력해 둔 값이 있어도 대장 값이 우선).
// 읽지 못한 칸(null)은 건드리지 않는다. 일반건축물대장은 건물 전체 대장이라 호실 값이 없어 쓰지 않는다. 쓴 값을 돌려준다(없으면 null).
const applyLedgerUnitInTx = async (tx, propertyId, { ledgerKind, unit }) => {
  if (ledgerKind !== 'UNIT_EXCLUSIVE' || !unit) return null;
  const data = {};
  if (unit.exclusiveArea !== null) data.exclusiveArea = unit.exclusiveArea;
  if (unit.floor !== null) data.floor = unit.floor;
  if (Object.keys(data).length === 0) return null;
  await tx.property.update({ where: { id: propertyId }, data });
  return data;
};

// ── 대장 스냅숏으로 빠진 인증자 정리(#290) ──
// 새 스냅숏에 없는 기존 인증자를 미인증으로 바꾼다. 집합 전유부는 그 호실, 일반건축물대장은 그 건물의 모든 방이 대상이다.
// - 인증을 요청한 사람(requesterUserId)은 뺀다. 저장값이 VERIFIED인 행(만료 포함)만 보고, 철회(REVOKED)·미인증은 그대로 둔다.
// - 발급본으로 인증됐든 스냅숏 대조로 인증됐든 같다. 관리자가 직접 인증한 행은 빼야 하지만(설계 1번) 관리자 직접 인증은 아직 없다.
// - 회원 정보로 해시를 만들 수 없으면(생년월일 없음·복호화 실패) 판단할 수 없으므로 건드리지 않는다.
// - 소유 관계는 끝내지 않는다. 처음 인증 시각·인증 시각은 지우지 않는다(기록 보호, H-37). 바꾼 행 수를 돌려준다.
const unverifyMissingOwnersInTx = async (tx, { ledgerKind, property, requesterUserId, ownerHashes, attemptId, now }) => {
  const scope =
    ledgerKind === 'GENERAL'
      ? { property: { complexId: property.complexId, buildingNo: property.buildingNo } }
      : { propertyId: property.id };
  const candidates = await tx.ownership.findMany({
    where: { ...scope, endedAt: null, verificationStatus: 'VERIFIED', userId: { not: requesterUserId } },
    select: { id: true, userId: true },
    orderBy: [{ propertyId: 'asc' }, { id: 'asc' }],
  });

  const hashByUser = new Map();
  let changed = 0;
  for (const { id, userId } of candidates) {
    if (!hashByUser.has(userId)) hashByUser.set(userId, await loadUserOwnerHash(tx, userId));
    const hash = hashByUser.get(userId);
    if (!hash || ownerHashes.has(hash)) continue;

    const row = await lockOwnershipRow(tx, id);
    if (!row || row.endedAt || row.verificationStatus !== 'VERIFIED') continue;
    await tx.ownership.update({
      where: { id },
      data: { verificationStatus: 'UNVERIFIED', unverifiedAt: now, unverifiedReason: 'NOT_IN_LEDGER' },
    });
    await audit.record({
      action: 'OWNERSHIP_UNVERIFIED',
      resourceType: 'OWNERSHIP',
      resourceId: id,
      summary: 'NOT_IN_LEDGER',
      after: { unverifiedReason: 'NOT_IN_LEDGER', attemptId },
      client: tx,
    });
    changed += 1;
  }
  return changed;
};

// 시도를 인증으로 끝내는 공통 절차(대장 발급본·스냅숏 대조).
// expectedStatus: 발급본 결과는 RUNNING, 스냅숏 대조는 시작 트랜잭션 안의 PENDING.
// verifiedVia: 'LEDGER' | 'SNAPSHOT' | 'DEMO'(시연 주소, #477). snapshotOwners: 발급본일 때 스냅숏에 쓸 소유자([{ ownerHash, acquiredYearMonth }]).
const verifyAttemptInTx = async (
  tx,
  { attemptId, expectedStatus, ledgerKind, ownerCount, unit, acquiredYearMonth, verifiedVia, snapshotOwners = null, saveVerified },
) => {
  const now = getNow();
  const fail = async (reasonCode) => {
    await failAttemptInTx(tx, attemptId, expectedStatus, reasonCode, { ledgerKind, ownerCount });
    return { outcome: 'FAILED', reasonCode };
  };

  // 1. 기대한 상태일 때만 시각을 갱신해 시도 행을 잠근다. 0건이면 늦은 결과라 전부 버린다.
  const { count } = await tx.ownershipVerificationAttempt.updateMany({
    where: { id: attemptId, status: expectedStatus },
    data: { updatedAt: now },
  });
  if (count === 0) return { outcome: 'IGNORED' };
  const attempt = await loadAttemptContext(tx, attemptId);
  const property = attempt.ownership.property;
  const target = { id: attempt.ownership.propertyId, complexId: property.complexId, buildingNo: property.buildingNo };

  // 2. 스냅숏을 덮어쓸 때는 같은 대상의 쓰기를 먼저 줄 세운다(호실 행 잠금보다 먼저 잡아 순서를 맞춘다).
  if (snapshotOwners) await lockSnapshotTargetInTx(tx, ledgerKind, target);

  // 3. 호실의 활성 행을 id 순서로 잠그고 인증할 수 있는지 확인한다.
  const rows = await lockActiveOwnershipRows(tx, attempt.ownership.propertyId);
  const checked = checkVerifiable(rows, attempt.ownershipId);
  if (checked.reasonCode) return fail(checked.reasonCode);

  // 4. 인증을 저장하고 시도를 끝낸다. 유효기간은 지금 값으로 계산해 저장한다(인증한 날부터).
  const { validityYears } = await readValiditySetting(tx);
  const expiresAt = computeVerificationExpiry(now, validityYears);
  const ledgerUnit = await applyLedgerUnitInTx(tx, attempt.ownership.propertyId, { ledgerKind, unit });
  const removedPaths = await saveVerifiedInTx(tx, { ...checked, property, attemptId, now, expiresAt, saveVerified, ledgerUnit, acquiredYearMonth });
  await finishAttempt(tx, attemptId, expectedStatus, { status: 'VERIFIED', ledgerKind, ownerCount, verifiedVia });

  // 5. 일반건축물대장이면 같은 건물의 내 다른 방에도 적용한다(대장에서 읽은 취득 연월도 함께).
  if (ledgerKind === 'GENERAL') {
    const source = { ownershipId: checked.mine.id, userId: checked.mine.userId, attemptId, expiresAt, acquiredYearMonth };
    removedPaths.push(...(await shareToBuildingInTx(tx, source, property, { now, saveVerified })));
  }

  // 6. 발급본이면 스냅숏을 새로 쓰고, 새 스냅숏에 없는 기존 인증자를 미인증으로 바꾼다.
  if (snapshotOwners) {
    const snapshot = await writeSnapshotInTx(tx, { ledgerKind, property: target, attemptId, unit, owners: snapshotOwners, now });
    const unverifiedCount = await unverifyMissingOwnersInTx(tx, {
      ledgerKind,
      property: target,
      requesterUserId: checked.mine.userId,
      ownerHashes: snapshot.ownerHashes,
      attemptId,
      now,
    });
    // 덮어쓴 기록은 요청자의 소유 관계에 남긴다(소유자 해시·원문은 넣지 않는다).
    if (snapshot.replaced) {
      await audit.record({
        action: 'LEDGER_SNAPSHOT_REPLACED',
        resourceType: 'OWNERSHIP',
        resourceId: checked.mine.id,
        summary: ledgerKind,
        after: { attemptId, snapshotId: snapshot.snapshotId, ledgerKind, ownerCount: snapshot.ownerHashes.size, unverifiedCount },
        client: tx,
      });
    }
  }
  return { outcome: 'VERIFIED', expiresAt, removedPaths };
};

// 대장 발급본 결과 반영. 돌려주는 값: { outcome: 'VERIFIED', expiresAt } | { outcome: 'FAILED', reasonCode } | { outcome: 'IGNORED' }(늦은 결과).
// 판정 실패는 throw하지 않고 같은 트랜잭션에서 실패 기록을 커밋한다.
// unit: 러너 결과의 전유부 전용면적·층(parseRunnerResult), 없으면 생략.
// acquiredYearMonth: 본인 소유자 줄의 변동일자로 고른 취득 연월(pickAcquiredYearMonth), 없으면 생략.
// snapshotOwners: 발급본의 소유자 해시(toSnapshotOwners). 넘기면 스냅숏을 새로 쓰고 빠진 인증자를 미인증으로 바꾼다(#290).
// verifiedVia: 기본 'LEDGER'. 시연 주소 인증(#477)은 'DEMO'로 남기고 snapshotOwners를 넘기지 않는다.
// #290 전에는 uq_ownership_verified 충돌(P2002)을 VERIFIED_OWNER_EXISTS로 바꿨지만, 제약을 없애 그 처리도 뺐다.
export const applyOwnershipVerification = async (
  { attemptId, ledgerKind, ownerCount, unit = null, acquiredYearMonth = null, snapshotOwners = null, verifiedVia = 'LEDGER' },
  { saveVerified = defaultSaveVerified } = {},
) => {
  const { removedPaths = [], ...result } = await prisma.$transaction(
    (tx) =>
      verifyAttemptInTx(tx, {
        attemptId,
        expectedStatus: 'RUNNING',
        ledgerKind,
        ownerCount,
        unit,
        acquiredYearMonth,
        verifiedVia,
        snapshotOwners,
        saveVerified,
      }),
    TX_OPTIONS,
  );
  await removeStoredObjects(removedPaths);
  return result;
};

// 스냅숏 대조로 인증(#290). 인증 시작 트랜잭션 안에서 부르며, PENDING 시도를 대장 발급 없이 바로 인증으로 끝낸다.
// snapshot: findValidSnapshot 결과(owners 포함). acquiredYearMonth: 스냅숏에 저장된 요청자의 취득 연월(없으면 null).
// 스냅숏을 덮어쓰지 않으므로 다른 인증자는 바꾸지 않는다. 돌려주는 값은 applyOwnershipVerification과 같다
// (지울 파일 경로 removedPaths는 늘 빈 배열이라 호출하는 쪽이 따로 지우지 않아도 된다).
export const applySnapshotVerificationInTx = (tx, { attemptId, snapshot, acquiredYearMonth = null, saveVerified = defaultSaveVerified }) =>
  verifyAttemptInTx(tx, {
    attemptId,
    expectedStatus: 'PENDING',
    ledgerKind: snapshot.ledgerKind,
    ownerCount: snapshot.owners.length,
    unit: snapshotUnit(snapshot),
    acquiredYearMonth,
    verifiedVia: 'SNAPSHOT',
    saveVerified,
  });
