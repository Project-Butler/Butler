// 권리자 인증(실제 로컬 Postgres). RUN_DB_TESTS=1일 때만 돈다. 러너는 테스트 전용 가짜(test/helpers/fakeLedgerRunner.js)와 가짜 함수만 쓴다.
import { createDbFixture, dbTestSkip } from '../../helpers/dbTest.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import app from '../../../src/app.js';
import { errorHandler } from '../../../src/middlewares/errorHandler.js';
import { requireRegionMember } from '../../../src/middlewares/requireRegionMember.js';
import { encryptField } from '../../../src/platform/fieldCrypto.js';
import {
  applyOwnershipVerification,
  endAbandonedUnverifiedOwnerships,
  expireStaleAttempts,
  unverifyExpiredOwnerships,
  VALIDITY_SETTING_KEY,
} from '../../../src/platform/ownershipVerification.js';
import { prisma } from '../../../src/platform/prismaClient.js';
import { toContractResponse, CONTRACT_INCLUDE } from '../../../src/platform/contractSerializer.js';
import { getOwnershipVerificationSetting, findOwnershipVerificationAttempts, revokeOwnership, updateOwnershipVerificationSetting } from '../../../src/domains/admin/service.js';
import { buildAuthMe, signAccessToken } from '../../../src/domains/auth/service.js';
import { endOwnership, findOwnershipForUser, updateOwnership } from '../../../src/domains/propertyOwnerships/service.js';
import { createPropertyWithOwnership } from '../../../src/domains/properties/service.js';
import { ownershipVerificationResultRouter } from '../../../src/domains/ownershipVerifications/router.js';
import { buildSignedHeaders, SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyRunnerSignature } from '../../../src/domains/ownershipVerifications/runnerSignature.js';
import { createFixtureRunner, FIXTURE_ID_TEXT, FIXTURE_REASON, FIXTURE_WARNING } from '../../helpers/fakeLedgerRunner.js';
import { decryptField } from '../../../src/platform/fieldCrypto.js';
import { createRemoteRunner } from '../../../src/domains/ownershipVerifications/runners/remote.js';
import { identityVerificationError, PURGE_SCHEDULE } from '../../../src/domains/ownershipVerifications/identityVerification.js';
import {
  findAttemptForUser,
  findInProgressAttempts,
  findIssueAvailability,
  findLatestAttempt,
  findRenewalTargets,
  purgeExpiredIdentityVerificationUses,
  purgeExpiredLedgerSnapshots,
  receiveRunnerResult,
  releaseQueuedAttempts,
  runAttempt,
  startOwnershipVerification,
} from '../../../src/domains/ownershipVerifications/service.js';

const BIRTH_DATE = '1980-01-01';
const NAME = '김인증테스트';
const REGION = '1135010600';
const JIBUN = { jibunAddress: '서울특별시 노원구 중계동 17 테스트아파트', mainLot: 17, subLot: 0, isMountain: false };
const DAY = 86400000;
const FUTURE = () => new Date(Date.now() + DAY * 365);
const PAST = () => new Date(Date.now() - DAY);

// 가짜 러너가 일치 결과로 돌려줄 요청자 정보. 서비스가 비교에 쓰는 회원 정보와 같다.
const identityOfAttempt = async (attemptId) => {
  const { requester } = await prisma.ownershipVerificationAttempt.findUnique({
    where: { id: attemptId },
    select: { requester: { select: { name: true, birthDate: true } } },
  });
  return { name: requester.name, birthDate: decryptField(requester.birthDate) };
};

// 가짜 본인인증(포트원 조회 대신). verifiedAs(userId)로 만든 ID는 그 회원의 이름·생년월일로 인증된 것으로 본다.
// 그 밖의 ID는 포트원에 없는 것(null)으로 본다. 만든 ID는 끝날 때 사용 기록을 지우려고 모아 둔다.
const verifiedPeople = new Map();
const issuedIdentityVerificationIds = new Set();
const newIdentityVerificationId = () => {
  const id = `iv${randomUUID().replaceAll('-', '')}`;
  issuedIdentityVerificationIds.add(id);
  return id;
};
const verifiedAs = (userId, customer) => {
  const id = newIdentityVerificationId();
  verifiedPeople.set(id, { userId, customer });
  return id;
};
const lookupIdentity = async (identityVerificationId) => {
  const person = verifiedPeople.get(identityVerificationId);
  if (!person) return null;
  const user = await prisma.user.findUnique({ where: { id: person.userId }, select: { name: true, birthDate: true } });
  return {
    status: 'VERIFIED',
    id: identityVerificationId,
    verifiedAt: new Date().toISOString(),
    verifiedCustomer: { name: user.name, birthDate: decryptField(user.birthDate), ...person.customer },
  };
};

// 실행을 직접 기다리는 가짜 러너 설정(테스트 전용, 앱에는 fixture 모드가 없다).
const inline = () => {
  const pending = [];
  return {
    deps: {
      selectRunner: () => createFixtureRunner({ getIdentity: identityOfAttempt }),
      schedule: (fn) => pending.push(fn),
      lookupIdentityVerification: lookupIdentity,
    },
    drain: () => Promise.all(pending.splice(0).map((fn) => fn())),
  };
};

const rejectsWith = (promise, code) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    return true;
  });

describe('권리자 인증', { skip: dbTestSkip }, () => {
  const fixture = createDbFixture();
  const ownershipIds = [];
  let settingBefore = null;

  before(async () => {
    settingBefore = await prisma.platformSetting.findUnique({ where: { key: VALIDITY_SETTING_KEY } });
  });

  after(async () => {
    if (settingBefore) {
      await prisma.platformSetting.update({ where: { key: VALIDITY_SETTING_KEY }, data: { value: settingBefore.value } });
    } else {
      await prisma.platformSetting.deleteMany({ where: { key: VALIDITY_SETTING_KEY } });
    }
    await prisma.auditLog.deleteMany({
      where: { resourceType: 'OWNERSHIP', resourceId: { in: ownershipIds } },
    });
    await prisma.identityVerificationUse.deleteMany({ where: { identityVerificationId: { in: [...issuedIdentityVerificationIds] } } });
    await fixture.cleanup();
  });

  const createUser = async (name = NAME) => {
    const user = await fixture.createUser();
    // 회원가입 때 받은 생년월일(암호문). 인증은 이 값으로 비교한다.
    await prisma.user.update({ where: { id: user.id }, data: { name, birthDate: encryptField(BIRTH_DATE) } });
    return user;
  };
  let unitSeq = 0;
  const createProperty = async ({ unitNo, complex = {} } = {}) => {
    const created = await fixture.createComplex({ ...JIBUN, ...complex });
    unitSeq += 1;
    return prisma.property.create({ data: { complexId: created.id, buildingNo: '101', unitNo: unitNo ?? `${3000 + unitSeq}00` } });
  };
  // 기본 호수는 00으로 끝난다. 가짜 러너는 호 끝 두 자리 91~97을 실패 규칙으로 쓴다.
  // startedAtOffset: 음수면 더 먼저 등록한 것. started_at 순서를 고정한다.
  const own = async (user, property, { startedAtOffset = 0, ...data } = {}) => {
    const ownership = await prisma.ownership.create({
      data: { propertyId: property.id, userId: user.id, startedAt: new Date(Date.now() + startedAtOffset), ...data },
    });
    ownershipIds.push(ownership.id);
    return ownership;
  };
  // 소유 관계의 회원으로 본인인증을 마친 시작 입력.
  const input = (ownership, extra = {}) => ({ ownershipId: ownership.id, identityVerificationId: verifiedAs(ownership.userId), ...extra });
  const getAttempt = (id) => prisma.ownershipVerificationAttempt.findUnique({ where: { id } });
  const getOwnership = (id) => prisma.ownership.findUnique({ where: { id } });
  const start = async (user, ownership) => {
    const { deps, drain } = inline();
    const response = await startOwnershipVerification(user, input(ownership), null, deps);
    await drain();
    return { response, attempt: await getAttempt(response.id) };
  };
  // RUNNING 시도를 직접 만든다(발급 없이 결과 경로만 시험).
  const runningAttempt = (user, ownership, data = {}) =>
    prisma.ownershipVerificationAttempt.create({
      data: { ownershipId: ownership.id, requestedBy: user.id, status: 'RUNNING', ...data },
    });
  const matched = { kind: 'OK', ledgerKind: 'UNIT_EXCLUSIVE', owners: [{ name: NAME, birthDate: BIRTH_DATE }] };
  const auditsOf = (ownership, action) => prisma.auditLog.findMany({ where: { resourceType: 'OWNERSHIP', resourceId: ownership.id, action } });
  const activitiesOf = (user, type) => prisma.activity.findMany({ where: { userId: user.id, type } });

  // 원문이 어디에도 없는지. 이름은 사용자 테이블 밖, 생년월일·idText·warnings는 어디에도.
  const assertNoPersonalData = async (user, ownership, attemptId) => {
    const rows = {
      attempt: await getAttempt(attemptId),
      audits: await prisma.auditLog.findMany({ where: { resourceType: 'OWNERSHIP', resourceId: ownership.id } }),
      activities: await prisma.activity.findMany({ where: { userId: user.id } }),
      consents: await prisma.consent.findMany({ where: { userId: user.id } }),
    };
    const text = JSON.stringify(rows);
    for (const raw of [BIRTH_DATE, NAME, FIXTURE_ID_TEXT, FIXTURE_WARNING, FIXTURE_REASON]) assert.ok(!text.includes(raw), raw);
  };

  test('성공: 인증 저장, 만료일, 감사·활동, 응답에 사유 없음, 사용자 행 불변', async () => {
    const user = await createUser();
    const property = await createProperty();
    const ownership = await own(user, property);
    const userBefore = await prisma.user.findUnique({ where: { id: user.id } });

    const { deps, drain } = inline();
    const accepted = await startOwnershipVerification(user, input(ownership), { ip: '127.0.0.1' }, deps);
    assert.equal(accepted.status, 'PENDING');
    assert.deepEqual(Object.keys(accepted).sort(), ['createdAt', 'finishedAt', 'id', 'ownershipId', 'scheduledAt', 'status']);
    assert.equal(accepted.scheduledAt, null);
    await drain();

    const attempt = await getAttempt(accepted.id);
    assert.equal(attempt.status, 'VERIFIED');
    assert.equal(attempt.ledgerKind, 'UNIT_EXCLUSIVE');
    assert.equal(attempt.ownerCount, 1);

    const verified = await getOwnership(ownership.id);
    assert.equal(verified.verificationStatus, 'VERIFIED');
    assert.equal(verified.checkId, accepted.id);
    assert.equal(verified.verificationExpiresAt.getUTCFullYear(), verified.verifiedAt.getUTCFullYear() + 3);

    const consent = await prisma.consent.findFirst({ where: { userId: user.id } });
    assert.equal(consent.type, 'OWNERSHIP_VERIFICATION');
    assert.equal(consent.version, '2026-12-02-ledger-snapshot');
    assert.equal((await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_REQUESTED')).length, 1);
    assert.equal((await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_APPLIED')).length, 1);
    assert.equal((await activitiesOf(user, 'OWNERSHIP_VERIFICATION_REQUESTED')).length, 1);
    assert.equal((await activitiesOf(user, 'OWNERSHIP_VERIFIED')).length, 1);
    assert.deepEqual(await prisma.user.findUnique({ where: { id: user.id } }), userBefore);
    await assertNoPersonalData(user, ownership, accepted.id);
  });

  test('러너를 쓸 수 없으면 503이고 시도 행이 없다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    await rejectsWith(startOwnershipVerification(user, input(ownership), null, { selectRunner: () => null, lookupIdentityVerification: lookupIdentity }), 'VERIFICATION_RUNNER_UNAVAILABLE');
    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 0);
    assert.equal(await prisma.consent.count({ where: { userId: user.id } }), 0);
  });

  test('이중 POST는 시도 1건만 만들고 실행도 1번이다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const { deps, drain } = inline();
    const scheduled = [];
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        startOwnershipVerification(user, input(ownership), null, {
          ...deps,
          schedule: (fn) => {
            scheduled.push(fn);
          },
        }),
      ),
    );
    assert.equal(new Set(results.map((result) => result.id)).size, 1);
    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 1);
    assert.equal(scheduled.length, 1);
    await drain();
    await scheduled[0]();
  });

  test('소유 관계 거절: 타인 404, 종료 422, REVOKED 422', async () => {
    const user = await createUser();
    const stranger = await createUser();
    const { deps } = inline();
    const ownership = await own(user, await createProperty());
    await rejectsWith(startOwnershipVerification(stranger, input(ownership), null, deps), 'OWNERSHIP_NOT_FOUND');
    await rejectsWith(startOwnershipVerification(user, { ownershipId: randomUUID(), identityVerificationId: verifiedAs(user.id) }, null, deps), 'OWNERSHIP_NOT_FOUND');

    const ended = await own(user, await createProperty(), { endedAt: new Date(), endReason: 'SELF_ENDED' });
    await rejectsWith(startOwnershipVerification(user, input(ended), null, deps), 'OWNERSHIP_ENDED');

    const revoked = await own(user, await createProperty(), { verificationStatus: 'REVOKED' });
    await rejectsWith(startOwnershipVerification(user, input(revoked), null, deps), 'VERIFICATION_REVOKED');
    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { requestedBy: user.id } }), 0);
  });

  test('타인 시도 조회는 404, 응답에 사유가 없다', async () => {
    const user = await createUser();
    const stranger = await createUser();
    const ownership = await own(user, await createProperty({ unitNo: '3991' }));
    const { attempt } = await start(user, ownership);
    assert.equal(attempt.reasonCode, 'NOT_MATCHED');

    await rejectsWith(findAttemptForUser(stranger, attempt.id), 'OWNERSHIP_VERIFICATION_NOT_FOUND');
    assert.equal(await findLatestAttempt(stranger, ownership.id), null);
    const response = await findAttemptForUser(user, attempt.id);
    assert.equal(response.status, 'FAILED');
    assert.ok(!JSON.stringify(response).includes('NOT_MATCHED'));
    assert.equal((await findLatestAttempt(user, ownership.id)).id, attempt.id);
  });

  test('진행 중 목록: 내 PENDING·RUNNING 시도만, 오래된 순, 호실 이름 포함', async () => {
    const user = await createUser();
    const stranger = await createUser();
    const first = await own(user, await createProperty({ unitNo: '3981' }));
    const second = await own(user, await createProperty({ unitNo: '3982' }));
    const finished = await own(user, await createProperty({ unitNo: '3983' }));
    const now = Date.now();
    const create = (ownership, status, offsetMs) =>
      prisma.ownershipVerificationAttempt.create({
        data: { ownershipId: ownership.id, requestedBy: user.id, status, createdAt: new Date(now - offsetMs) },
      });
    const running = await create(first, 'RUNNING', 2000);
    const pending = await create(second, 'PENDING', 1000);
    await create(finished, 'FAILED', 3000);

    const items = await findInProgressAttempts(user);
    assert.deepEqual(items.map((item) => item.id), [running.id, pending.id]);
    assert.deepEqual(items[0].property, { id: first.propertyId, displayName: items[0].property.displayName });
    assert.match(items[0].property.displayName, /3981/);
    assert.equal(items[1].status, 'PENDING');
    assert.deepEqual(await findInProgressAttempts(stranger), []);
  });

  test('가짜 러너 호실 규칙별 실패 사유, 활동에 사유 없음, 원문 없음', async () => {
    const expected = { 91: 'NOT_MATCHED', 92: 'UNREADABLE', 93: 'ISSUE_FAILED', 94: 'ISSUE_STOPPED', 95: 'ISSUE_INVALID', 96: 'OCR_FAILED', 97: 'INTERNAL' };
    for (const [suffix, reasonCode] of Object.entries(expected)) {
      const user = await createUser();
      const ownership = await own(user, await createProperty({ unitNo: `40${suffix}` }));
      const { attempt } = await start(user, ownership);
      assert.equal(attempt.status, 'FAILED');
      assert.equal(attempt.reasonCode, reasonCode);
      assert.equal((await getOwnership(ownership.id)).verificationStatus, 'UNVERIFIED');
      const [activity] = await activitiesOf(user, 'OWNERSHIP_VERIFICATION_FAILED');
      assert.ok(!JSON.stringify(activity).includes(reasonCode));
      const [failure] = await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_FAILED');
      assert.equal(failure.summary, reasonCode);
      await assertNoPersonalData(user, ownership, attempt.id);
    }
  });

  test('지번을 조립할 수 없는 단지는 NO_JIBUN_ADDRESS', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty({ complex: { jibunAddress: null, mainLot: null } }));
    const { attempt } = await start(user, ownership);
    assert.equal(attempt.reasonCode, 'NO_JIBUN_ADDRESS');
  });

  // ── #290 대장 스냅숏: 공동 소유·소유권 이전 ──
  // 테스트 회원은 기본값이 모두 같은 이름·생년월일이라 스냅숏에서는 같은 사람이다. 다른 사람은 이름을 다르게 준다.
  const ownerLine = (name, extra = {}) => ({ name, birthDate: BIRTH_DATE, ...extra });
  const ledger = (owners, extra = {}) => ({ kind: 'OK', ledgerKind: 'UNIT_EXCLUSIVE', owners, ...extra });
  const snapshotOf = (property) =>
    prisma.ledgerSnapshot.findUnique({ where: { targetKey: `UNIT:${property.id}` }, include: { owners: true } });
  const neverIssue = { kind: 'fake', awaitDispatch: true, run: async () => assert.fail('발급하면 안 된다') };
  const startWith = (user, ownership, runner) =>
    startOwnershipVerification(user, input(ownership), null, { selectRunner: () => runner, lookupIdentityVerification: lookupIdentity });
  const verifiedRow = () => ({ verificationStatus: 'VERIFIED', verifiedAt: PAST(), firstVerifiedAt: PAST(), verificationExpiresAt: FUTURE() });
  // 인증한 적 있는 소유 관계(만료일 지정)
  const verifiedRowWith = (expiresAt) => ({
    verificationStatus: 'VERIFIED',
    verifiedAt: new Date(expiresAt.getTime() - 365 * DAY),
    firstVerifiedAt: new Date(expiresAt.getTime() - 365 * DAY),
    verificationExpiresAt: expiresAt,
  });

  test('#290 다른 유효한 인증자가 있어도 발급한다. 대장에 함께 있으면 둘 다 인증되고 스냅숏에는 해시만 남는다', async () => {
    const coOwner = await createUser('공동소유자갑');
    const user = await createUser();
    const property = await createProperty();
    const theirs = await own(coOwner, property, verifiedRow());
    const mine = await own(user, property);

    const attempt = await runningAttempt(user, mine);
    await receiveRunnerResult(attempt.id, ledger([ownerLine('공동소유자갑'), ownerLine(NAME)]));

    const finished = await getAttempt(attempt.id);
    assert.equal(finished.status, 'VERIFIED');
    assert.equal(finished.verifiedVia, 'LEDGER');
    assert.equal((await getOwnership(mine.id)).verificationStatus, 'VERIFIED');
    assert.equal((await getOwnership(theirs.id)).verificationStatus, 'VERIFIED');

    const snapshot = await snapshotOf(property);
    assert.equal(snapshot.attemptId, attempt.id);
    assert.equal(snapshot.owners.length, 2);
    assert.ok(snapshot.owners.every((owner) => /^[0-9a-f]{64}$/.test(owner.ownerHash)));
    const text = JSON.stringify(snapshot);
    for (const raw of [NAME, '공동소유자갑', BIRTH_DATE]) assert.ok(!text.includes(raw), raw);
  });

  test('#290 소유권 이전: 새 대장에 없는 이전 소유자는 미인증이 되고 소유 관계·인증 이력은 남는다', async () => {
    const oldOwner = await createUser('이전소유자');
    const newOwner = await createUser();
    const property = await createProperty();
    const old = await own(oldOwner, property, { startedAtOffset: -5000, ...verifiedRow() });
    const mine = await own(newOwner, property);

    const attempt = await runningAttempt(newOwner, mine);
    await receiveRunnerResult(attempt.id, matched);

    assert.equal((await getOwnership(mine.id)).verificationStatus, 'VERIFIED');
    const after = await getOwnership(old.id);
    assert.equal(after.verificationStatus, 'UNVERIFIED');
    assert.equal(after.unverifiedReason, 'NOT_IN_LEDGER');
    assert.ok(after.unverifiedAt);
    assert.equal(after.endedAt, null);
    assert.ok(after.firstVerifiedAt && after.verifiedAt);
    const [unverified] = await auditsOf(old, 'OWNERSHIP_UNVERIFIED');
    assert.equal(unverified.summary, 'NOT_IN_LEDGER');
    assert.ok(!JSON.stringify(unverified).includes(newOwner.id));
  });

  test('30일이 지난 미인증 등록만 끝난다. 진행 중 시도·인증·최근 등록은 그대로다', async () => {
    const user = await createUser();
    const old = -31 * DAY;
    const abandoned = await own(user, await createProperty(), { startedAtOffset: old });
    const running = await own(user, await createProperty(), { startedAtOffset: old });
    const verified = await own(user, await createProperty(), { startedAtOffset: old, verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE() });
    const recent = await own(user, await createProperty(), { startedAtOffset: -29 * DAY });
    const attempt = await runningAttempt(user, running);

    const { ended } = await endAbandonedUnverifiedOwnerships();
    assert.ok(ended >= 1);
    assert.equal((await getOwnership(abandoned.id)).endReason, 'UNVERIFIED_EXPIRED');
    assert.equal((await auditsOf(abandoned, 'OWNERSHIP_ENDED')).length, 1);
    for (const { id } of [running, verified, recent]) assert.equal((await getOwnership(id)).endedAt, null);
    await receiveRunnerResult(attempt.id, { kind: 'ISSUE_FAILED' });
  });

  test('#296 유효기간이 지난 인증은 미인증으로 바뀐다. 미인증이 된 시각은 원래 만료일, 인증 이력은 남는다', async () => {
    const user = await createUser();
    const expiresAt = new Date(Date.now() - 3 * DAY);
    const expired = await own(user, await createProperty(), { ...verifiedRowWith(expiresAt) });
    const valid = await own(user, await createProperty(), verifiedRowWith(FUTURE()));
    const renewing = await own(user, await createProperty(), verifiedRowWith(expiresAt));
    const renewingAttempt = await runningAttempt(user, renewing);

    const { unverified } = await unverifyExpiredOwnerships();
    assert.ok(unverified >= 1);
    const after = await getOwnership(expired.id);
    assert.equal(after.verificationStatus, 'UNVERIFIED');
    assert.equal(after.unverifiedReason, 'EXPIRED');
    assert.equal(after.unverifiedAt.getTime(), expiresAt.getTime());
    assert.ok(after.firstVerifiedAt && after.verifiedAt);
    assert.equal(after.endedAt, null);
    const [audit] = await auditsOf(expired, 'OWNERSHIP_EXPIRED_UNVERIFIED');
    assert.equal(audit.summary, 'EXPIRED');
    assert.equal((await auditsOf(expired, 'OWNERSHIP_UNVERIFIED')).length, 0);
    // 유효한 인증과, 재인증이 진행 중인 만료 인증은 그대로다.
    assert.equal((await getOwnership(valid.id)).verificationStatus, 'VERIFIED');
    assert.equal((await getOwnership(renewing.id)).verificationStatus, 'VERIFIED');
    await receiveRunnerResult(renewingAttempt.id, { kind: 'ISSUE_FAILED' });
  });

  test('#296 자동 종료 기한: 한 번도 인증 안 함 30일, 새 대장에 없음 30일, 유효기간 지남 90일', async () => {
    const user = await createUser();
    const ago = (days) => new Date(Date.now() - days * DAY);
    const unverifiedRow = (reason, days) => ({ ...verifiedRowWith(ago(days)), verificationStatus: 'UNVERIFIED', unverifiedReason: reason, unverifiedAt: ago(days) });
    const notInLedgerOld = await own(user, await createProperty(), { startedAtOffset: -400 * DAY, ...unverifiedRow('NOT_IN_LEDGER', 31) });
    const notInLedgerNew = await own(user, await createProperty(), { startedAtOffset: -400 * DAY, ...unverifiedRow('NOT_IN_LEDGER', 29) });
    const expiredOld = await own(user, await createProperty(), { startedAtOffset: -400 * DAY, ...unverifiedRow('EXPIRED', 91) });
    const expiredNew = await own(user, await createProperty(), { startedAtOffset: -400 * DAY, ...unverifiedRow('EXPIRED', 60) });

    await endAbandonedUnverifiedOwnerships();
    for (const row of [notInLedgerOld, expiredOld]) assert.equal((await getOwnership(row.id)).endReason, 'UNVERIFIED_EXPIRED');
    // 등록한 지 오래됐어도 미인증이 된 시각부터 센다.
    for (const row of [notInLedgerNew, expiredNew]) assert.equal((await getOwnership(row.id)).endedAt, null);
  });

  test('만료된 본인은 뒤 등록자가 있어도 재인증을 시작하고, 실패해도 저장값이 그대로다', async () => {
    const owner = await createUser();
    const later = await createUser();
    const property = await createProperty({ unitNo: '4191' });
    const expiresAt = PAST();
    const ownership = await own(owner, property, { startedAtOffset: 2000, verificationStatus: 'VERIFIED', verifiedAt: PAST(), verificationExpiresAt: expiresAt });
    await own(later, property);

    const { attempt } = await start(owner, ownership);
    assert.equal(attempt.reasonCode, 'NOT_MATCHED');
    const after = await getOwnership(ownership.id);
    assert.equal(after.verificationStatus, 'VERIFIED');
    assert.equal(after.endedAt, null);
    assert.equal(after.verificationExpiresAt.getTime(), expiresAt.getTime());
  });

  test('#290 만료된 이전 소유자도 새 대장에 없으면 미인증이 되고, 다른 사람의 미인증 등록은 끝내지 않는다(SUPERSEDED 없음)', async () => {
    const oldOwner = await createUser('이전소유자');
    const newOwner = await createUser();
    const bystander = await createUser('뒤등록자');
    const property = await createProperty();
    const expired = await own(oldOwner, property, { startedAtOffset: -5000, verificationStatus: 'VERIFIED', verifiedAt: PAST(), verificationExpiresAt: PAST() });
    const mine = await own(newOwner, property, { startedAtOffset: -3000 });
    const other = await own(bystander, property);

    const { attempt } = await start(newOwner, mine);
    assert.equal(attempt.status, 'VERIFIED');
    const expiredAfter = await getOwnership(expired.id);
    assert.equal(expiredAfter.verificationStatus, 'UNVERIFIED');
    assert.equal(expiredAfter.endedAt, null);
    const bystanderAfter = await getOwnership(other.id);
    assert.equal(bystanderAfter.endedAt, null);
    assert.equal(bystanderAfter.verificationStatus, 'UNVERIFIED');
    assert.equal(bystanderAfter.unverifiedAt, null);
    assert.equal((await activitiesOf(oldOwner, 'OWNERSHIP_ENDED')).length, 0);
  });

  test('#290 스냅숏에 있는 사람은 발급 없이 바로 인증되고, 스냅숏의 면적·층·취득 연월을 채운다', async () => {
    const first = await createUser('공동소유자갑');
    const second = await createUser();
    const property = await createProperty();
    const firstOwnership = await own(first, property);
    const attempt = await runningAttempt(first, firstOwnership);
    const owners = [ownerLine('공동소유자갑'), ownerLine(NAME, { changedOn: '2015-03-02', changeCause: '소유권이전' })];
    await receiveRunnerResult(attempt.id, ledger(owners, { unit: { exclusiveArea: '84.97', floor: 12 } }));
    // 스냅숏에서 채우는지 보려고 호실 값을 지운다.
    await prisma.property.update({ where: { id: property.id }, data: { exclusiveArea: null, floor: null } });

    const mine = await own(second, property);
    const response = await startWith(second, mine, neverIssue);
    assert.equal(response.status, 'VERIFIED');
    assert.equal((await getAttempt(response.id)).verifiedVia, 'SNAPSHOT');
    const after = await getOwnership(mine.id);
    assert.equal(after.verificationStatus, 'VERIFIED');
    assert.equal(after.acquiredYearMonth, '2015-03');
    assert.ok(after.verificationExpiresAt > FUTURE());
    const unit = await prisma.property.findUnique({ where: { id: property.id } });
    assert.equal(unit.exclusiveArea.toFixed(2), '84.97');
    assert.equal(unit.floor, 12);
    // 스냅숏 대조는 스냅숏을 덮어쓰지 않고 다른 인증자도 바꾸지 않는다.
    assert.equal((await getOwnership(firstOwnership.id)).verificationStatus, 'VERIFIED');
    assert.equal((await snapshotOf(property)).attemptId, attempt.id);
  });

  test('#290 6개월이 지난 스냅숏은 쓰지 않고 다시 발급한다. 새 스냅숏에 없으면 미인증, 다시 인증하면 미인증 표시를 비운다', async () => {
    const first = await createUser('공동소유자갑');
    const second = await createUser();
    const property = await createProperty();
    const firstOwnership = await own(first, property);
    const attempt = await runningAttempt(first, firstOwnership);
    await receiveRunnerResult(attempt.id, ledger([ownerLine('공동소유자갑'), ownerLine(NAME)]));
    await prisma.ledgerSnapshot.update({ where: { targetKey: `UNIT:${property.id}` }, data: { expiresAt: PAST() } });

    const mine = await own(second, property);
    const { attempt: issued } = await start(second, mine);
    assert.equal(issued.status, 'VERIFIED');
    assert.equal(issued.verifiedVia, 'LEDGER');
    // 가짜 러너는 요청자만 돌려주므로 새 스냅숏에 갑이 없다.
    const firstAfter = await getOwnership(firstOwnership.id);
    assert.equal(firstAfter.verificationStatus, 'UNVERIFIED');
    assert.equal(firstAfter.unverifiedReason, 'NOT_IN_LEDGER');
    // 스냅숏을 덮어쓴 기록은 요청자의 소유 관계에 남고, 해시·이름은 넣지 않는다.
    const [replaced] = await auditsOf(mine, 'LEDGER_SNAPSHOT_REPLACED');
    assert.equal(replaced.after.attemptId, issued.id);
    assert.equal(replaced.after.unverifiedCount, 1);
    assert.ok(!JSON.stringify(replaced).includes(NAME));

    const again = await runningAttempt(first, firstOwnership);
    await receiveRunnerResult(again.id, ledger([ownerLine('공동소유자갑'), ownerLine(NAME)]));
    const restored = await getOwnership(firstOwnership.id);
    assert.equal(restored.verificationStatus, 'VERIFIED');
    assert.equal(restored.unverifiedAt, null);
    assert.equal(restored.unverifiedReason, null);
  });

  test('#290 회원 정보로 해시를 만들 수 없는 인증자는 미인증으로 바꾸지 않는다', async () => {
    const legacy = await createUser('생년월일없음');
    await prisma.user.update({ where: { id: legacy.id }, data: { birthDate: null } });
    const user = await createUser();
    const property = await createProperty();
    const legacyOwnership = await own(legacy, property, verifiedRow());
    const mine = await own(user, property);
    const attempt = await runningAttempt(user, mine);
    await receiveRunnerResult(attempt.id, matched);
    assert.equal((await getOwnership(legacyOwnership.id)).verificationStatus, 'VERIFIED');
  });

  test('TIMED_OUT 뒤 도착한 결과는 소유 관계를 바꾸지 않는다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const attempt = await runningAttempt(user, ownership, { createdAt: new Date(Date.now() - 11 * 60 * 1000) });

    assert.ok((await expireStaleAttempts()) >= 1);
    const timedOut = await getAttempt(attempt.id);
    assert.equal(timedOut.status, 'FAILED');
    assert.equal(timedOut.reasonCode, 'TIMED_OUT');
    assert.equal((await activitiesOf(user, 'OWNERSHIP_VERIFICATION_FAILED')).length, 1);

    assert.deepEqual(await receiveRunnerResult(attempt.id, matched), { accepted: false });
    assert.equal((await applyOwnershipVerification({ attemptId: attempt.id })).outcome, 'IGNORED');
    assert.equal((await getOwnership(ownership.id)).verificationStatus, 'UNVERIFIED');
    assert.equal((await getAttempt(attempt.id)).reasonCode, 'TIMED_OUT');
  });

  test('방치된 PENDING은 조회 때 끝나고, 10분이 안 된 시도는 그대로다', async () => {
    const user = await createUser();
    const stale = await own(user, await createProperty());
    const fresh = await own(user, await createProperty());
    const staleAttempt = await prisma.ownershipVerificationAttempt.create({
      data: { ownershipId: stale.id, requestedBy: user.id, createdAt: new Date(Date.now() - 11 * 60 * 1000) },
    });
    const freshAttempt = await runningAttempt(user, fresh);

    const seen = await findAttemptForUser(user, staleAttempt.id);
    assert.equal(seen.status, 'FAILED');
    assert.equal((await getAttempt(freshAttempt.id)).status, 'RUNNING');
    await receiveRunnerResult(freshAttempt.id, { kind: 'ISSUE_FAILED' });
  });

  test('실행 전 조건 갱신: PENDING이 아니면 실행하지 않는다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const attempt = await runningAttempt(user, ownership);
    await runAttempt(attempt.id, { run: async () => assert.fail('실행하면 안 된다') });
    assert.equal((await getAttempt(attempt.id)).status, 'RUNNING');
    await receiveRunnerResult(attempt.id, { kind: 'ISSUE_FAILED' });
  });

  test('#290 두 공동 소유자의 결과가 동시에 와도 예외 없이 둘 다 인증되고 스냅숏은 1개다', async () => {
    const [a, b] = [await createUser('공동소유자갑'), await createUser('공동소유자을')];
    const property = await createProperty();
    const ownerA = await own(a, property, { startedAtOffset: -2000 });
    const ownerB = await own(b, property);
    const [attemptA, attemptB] = [await runningAttempt(a, ownerA), await runningAttempt(b, ownerB)];
    const both = ledger([ownerLine('공동소유자갑'), ownerLine('공동소유자을')]);

    const results = await Promise.all([receiveRunnerResult(attemptA.id, both), receiveRunnerResult(attemptB.id, both)]);
    assert.ok(results.every((result) => result.accepted));
    assert.deepEqual([(await getAttempt(attemptA.id)).status, (await getAttempt(attemptB.id)).status], ['VERIFIED', 'VERIFIED']);
    const verifiedCount = await prisma.ownership.count({ where: { propertyId: property.id, endedAt: null, verificationStatus: 'VERIFIED' } });
    assert.equal(verifiedCount, 2);
    assert.equal(await prisma.ledgerSnapshot.count({ where: { propertyId: property.id } }), 1);
  });

  test('철회 뒤 도착한 결과는 OWNERSHIP_CHANGED, 철회와 동시에 와도 상태가 어긋나지 않는다', async () => {
    const admin = await fixture.createUser('ADMIN');
    const user = await createUser();
    const revokedFirst = await own(user, await createProperty());
    const attempt = await runningAttempt(user, revokedFirst);
    await revokeOwnership(admin, revokedFirst.id, { reason: '테스트' }, null);
    await receiveRunnerResult(attempt.id, matched);
    assert.equal((await getAttempt(attempt.id)).reasonCode, 'OWNERSHIP_CHANGED');
    assert.equal((await getOwnership(revokedFirst.id)).verificationStatus, 'REVOKED');

    const raced = await own(user, await createProperty());
    const racedAttempt = await runningAttempt(user, raced);
    await Promise.all([receiveRunnerResult(racedAttempt.id, matched), revokeOwnership(admin, raced.id, { reason: '테스트' }, null)]);
    // 어느 순서든 철회가 이긴다: 철회가 먼저면 시도 실패, 인증이 먼저면 철회가 덮는다.
    assert.equal((await getOwnership(raced.id)).verificationStatus, 'REVOKED');
  });

  test('#290 앞선 철회자가 있어도 다음 사람은 인증되고(NOT_FIRST_REGISTRANT 없음), 철회된 행은 그대로다', async () => {
    const [revokedUser, next] = [await createUser('철회된사람'), await createUser()];
    const property = await createProperty();
    const revoked = await own(revokedUser, property, { startedAtOffset: -2000, verificationStatus: 'REVOKED' });
    const mine = await own(next, property);
    const attempt = await runningAttempt(next, mine);
    await receiveRunnerResult(attempt.id, matched);
    assert.equal((await getAttempt(attempt.id)).status, 'VERIFIED');
    assert.equal((await getOwnership(revoked.id)).verificationStatus, 'REVOKED');
  });

  // ── #292 발급 한도·대기 큐 ──
  const HOUR = 3600000;
  // 이미 발급을 보낸 시도(끝난 것)를 직접 만든다. agoMs: 보낸 지 얼마나 됐는지.
  const dispatched = (user, ownership, agoMs) =>
    prisma.ownershipVerificationAttempt.create({
      data: { ownershipId: ownership.id, requestedBy: user.id, status: 'FAILED', reasonCode: 'NOT_MATCHED', dispatchedAt: new Date(Date.now() - agoMs) },
    });
  const fillUserQuota = async (user, count = 10, agoMs = HOUR) => {
    const filler = await own(user, await createProperty());
    for (let i = 0; i < count; i += 1) await dispatched(user, filler, agoMs - i * 1000);
    return filler;
  };

  test('#292 사용자당 최근 24시간 10건이 차면 발급하지 않고 대기(QUEUED)에 넣는다. 자리가 나는 시각을 알려 준다', async () => {
    const user = await createUser();
    await fillUserQuota(user, 10, 2 * HOUR);
    const ownership = await own(user, await createProperty());

    const response = await startWith(user, ownership, neverIssue);
    assert.equal(response.status, 'QUEUED');
    const oldest = await prisma.ownershipVerificationAttempt.findFirst({ where: { requestedBy: user.id, dispatchedAt: { not: null } }, orderBy: { dispatchedAt: 'asc' } });
    assert.equal(response.scheduledAt, new Date(oldest.dispatchedAt.getTime() + 24 * HOUR).toISOString());
    const queued = await getAttempt(response.id);
    assert.equal(queued.dispatchedAt, null);
    // 대기는 진행 중이라 다시 요청하면 같은 시도를 돌려주고, 진행 목록에도 보인다.
    assert.equal((await startWith(user, ownership, neverIssue)).id, response.id);
    const items = await findInProgressAttempts(user, { selectRunner: () => neverIssue });
    assert.equal(items.find((item) => item.id === response.id).status, 'QUEUED');
  });

  test('#292 최근 24시간 기준: 하루 전에 보낸 건은 세지 않는다', async () => {
    const user = await createUser();
    await fillUserQuota(user, 10, 25 * HOUR);
    const ownership = await own(user, await createProperty());
    const { attempt } = await start(user, ownership);
    assert.equal(attempt.status, 'VERIFIED');
    assert.ok(attempt.dispatchedAt);
  });

  test('#292 대기는 오래 기다려도 10분 시간 초과로 끝나지 않고, 자리가 나면 조회 때 발급을 보낸다', async () => {
    const user = await createUser();
    await fillUserQuota(user, 10, 2 * HOUR);
    const ownership = await own(user, await createProperty());
    const response = await startWith(user, ownership, neverIssue);
    await prisma.ownershipVerificationAttempt.update({ where: { id: response.id }, data: { createdAt: new Date(Date.now() - 3 * HOUR) } });
    await expireStaleAttempts();
    assert.equal((await getAttempt(response.id)).status, 'QUEUED');

    // 24시간이 지난 것으로 만든다.
    await prisma.ownershipVerificationAttempt.updateMany({ where: { requestedBy: user.id, status: 'FAILED' }, data: { dispatchedAt: new Date(Date.now() - 25 * HOUR) } });
    const { deps, drain } = inline();
    const latest = await findLatestAttempt(user, ownership.id, deps);
    assert.notEqual(latest.status, 'QUEUED');
    await drain();
    const released = await getAttempt(response.id);
    assert.equal(released.status, 'VERIFIED');
    assert.ok(released.dispatchedAt);
    assert.equal(released.scheduledAt, null);
  });

  test('#292 대기에서 꺼낼 때: 소유 관계가 끝났으면 발급 없이 OWNERSHIP_CHANGED, 스냅숏에 들어왔으면 발급 없이 인증', async () => {
    const user = await createUser();
    await fillUserQuota(user, 10, 2 * HOUR);
    const endedOwnership = await own(user, await createProperty());
    const endedQueued = await startWith(user, endedOwnership, neverIssue);
    await prisma.ownership.update({ where: { id: endedOwnership.id }, data: { endedAt: new Date(), endReason: 'SELF_ENDED' } });

    const coOwner = await createUser('공동소유자갑');
    const property = await createProperty();
    const theirs = await own(coOwner, property);
    const mine = await own(user, property);
    const mineQueued = await startWith(user, mine, neverIssue);
    assert.equal(mineQueued.status, 'QUEUED');
    // 그사이 공동 소유자가 발급본으로 인증해 스냅숏에 내가 들어왔다.
    const theirAttempt = await runningAttempt(coOwner, theirs);
    await receiveRunnerResult(theirAttempt.id, ledger([ownerLine('공동소유자갑'), ownerLine(NAME)]));

    await prisma.ownershipVerificationAttempt.updateMany({ where: { requestedBy: user.id, status: 'FAILED', reasonCode: 'NOT_MATCHED' }, data: { dispatchedAt: new Date(Date.now() - 25 * HOUR) } });
    const { released } = await releaseQueuedAttempts({ userId: user.id, selectRunner: () => neverIssue });
    assert.equal(released, 2);
    const endedAfter = await getAttempt(endedQueued.id);
    assert.equal(endedAfter.reasonCode, 'OWNERSHIP_CHANGED');
    assert.equal(endedAfter.dispatchedAt, null);
    const mineAfter = await getAttempt(mineQueued.id);
    assert.equal(mineAfter.status, 'VERIFIED');
    assert.equal(mineAfter.verifiedVia, 'SNAPSHOT');
    assert.equal(mineAfter.dispatchedAt, null);
  });

  test('#292 cron: 보낼 때가 된 대기만 보낸다', async () => {
    const user = await createUser();
    await fillUserQuota(user, 10, 2 * HOUR);
    const ownership = await own(user, await createProperty());
    const response = await startWith(user, ownership, neverIssue);
    // 아직 때가 안 됐으면 cron 대상이 아니다.
    await releaseQueuedAttempts({ selectRunner: () => neverIssue });
    assert.equal((await getAttempt(response.id)).status, 'QUEUED');

    await prisma.ownershipVerificationAttempt.updateMany({ where: { requestedBy: user.id, status: 'FAILED' }, data: { dispatchedAt: new Date(Date.now() - 25 * HOUR) } });
    await prisma.ownershipVerificationAttempt.update({ where: { id: response.id }, data: { scheduledAt: new Date(Date.now() - 1000) } });
    const { deps, drain } = inline();
    await releaseQueuedAttempts(deps);
    await drain();
    assert.equal((await getAttempt(response.id)).status, 'VERIFIED');
  });

  test('#292 부동산별 사용자마다 최근 24시간 2번: 넘으면 본인인증 기록을 쓰기 전에 RATE_LIMITED, 미리 확인 API도 같은 답', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    await dispatched(user, ownership, 3 * HOUR);
    await dispatched(user, ownership, 2 * HOUR);
    const before = await usesOf(user);

    const availability = await findIssueAvailability(user, ownership.id);
    assert.equal(availability.available, false);
    const firstAt = (await prisma.ownershipVerificationAttempt.findFirst({ where: { ownershipId: ownership.id }, orderBy: { dispatchedAt: 'asc' } })).dispatchedAt;
    assert.equal(availability.retryAt, new Date(firstAt.getTime() + 24 * HOUR).toISOString());

    await assert.rejects(startWith(user, ownership, neverIssue), (error) => {
      assert.equal(error.code, 'RATE_LIMITED');
      assert.equal(error.httpStatus, 429);
      assert.ok(error.details.some((detail) => detail.field === 'retryAt'));
      return true;
    });
    assert.equal(await usesOf(user), before);

    // 다른 사람은 같은 호실을 따로 센다.
    const other = await createUser('다른사람');
    const theirs = await own(other, await prisma.property.findUnique({ where: { id: ownership.propertyId } }));
    assert.equal((await findIssueAvailability(other, theirs.id)).available, true);
    await rejectsWith(findIssueAvailability(other, ownership.id), 'OWNERSHIP_NOT_FOUND');
  });

  test('#292 발급을 보내지 않은 시도는 세지 않는다: 주소를 조립할 수 없음·스냅숏 인증', async () => {
    const user = await createUser();
    const noJibun = await own(user, await createProperty({ complex: { jibunAddress: null, mainLot: null } }));
    const { attempt } = await start(user, noJibun);
    assert.equal(attempt.reasonCode, 'NO_JIBUN_ADDRESS');
    assert.equal(attempt.dispatchedAt, null);
    assert.equal((await findIssueAvailability(user, noJibun.id)).available, true);
  });

  const usesOf = (user) => prisma.identityVerificationUse.count({ where: { userId: user.id } });

  test('본인인증 거절: 미완료·불일치·만료·조회 실패는 시도·동의·사용 기록 없이 거절한다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const { deps } = inline();
    const startWith = (identityVerificationId, extraDeps = {}) =>
      startOwnershipVerification(user, { ownershipId: ownership.id, identityVerificationId }, null, { ...deps, ...extraDeps });

    await rejectsWith(startWith(newIdentityVerificationId()), 'IDENTITY_VERIFICATION_NOT_VERIFIED');
    await rejectsWith(startWith(verifiedAs(user.id, { name: '김다른사람' })), 'IDENTITY_VERIFICATION_MISMATCH');
    await rejectsWith(startWith(verifiedAs(user.id, { birthDate: '1999-12-31' })), 'IDENTITY_VERIFICATION_MISMATCH');
    const expired = async (id) => ({ ...(await lookupIdentity(id)), verifiedAt: new Date(Date.now() - 11 * 60 * 1000).toISOString() });
    await rejectsWith(startWith(verifiedAs(user.id), { lookupIdentityVerification: expired }), 'IDENTITY_VERIFICATION_EXPIRED');
    const down = async () => {
      throw identityVerificationError('UNAVAILABLE');
    };
    await rejectsWith(startWith(verifiedAs(user.id), { lookupIdentityVerification: down }), 'IDENTITY_VERIFICATION_UNAVAILABLE');

    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 0);
    assert.equal(await prisma.consent.count({ where: { userId: user.id } }), 0);
    assert.equal(await usesOf(user), 0);
  });

  test('같은 본인인증으로 다시 시작하면 409. 새 시도를 만들 때만 사용 처리한다', async () => {
    const user = await createUser();
    const first = await own(user, await createProperty());
    const second = await own(user, await createProperty());
    const { deps } = inline();
    const identityVerificationId = verifiedAs(user.id);

    const started = await startOwnershipVerification(user, { ownershipId: first.id, identityVerificationId }, null, deps);
    assert.equal(await usesOf(user), 1);
    // 진행 중 시도를 돌려줄 때는 새 ID를 사용 처리하지 않는다.
    const again = await startOwnershipVerification(user, input(first), null, deps);
    assert.equal(again.id, started.id);
    assert.equal(await usesOf(user), 1);

    await rejectsWith(
      startOwnershipVerification(user, { ownershipId: second.id, identityVerificationId }, null, deps),
      'IDENTITY_VERIFICATION_ALREADY_USED',
    );
    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: second.id } }), 0);
    // 다른 호실은 새로 본인인증하면 시작할 수 있다.
    await startOwnershipVerification(user, input(second), null, deps);
    assert.equal(await usesOf(user), 2);
  });

  test('사용 기록 정리: 하루가 지난 기록만 지우고, 지운 건수만 돌려준다', async () => {
    const user = await createUser();
    const now = new Date();
    const oldId = newIdentityVerificationId();
    const edgeId = newIdentityVerificationId();
    const recentId = newIdentityVerificationId();
    await prisma.identityVerificationUse.createMany({
      data: [
        { identityVerificationId: oldId, userId: user.id, usedAt: new Date(now.getTime() - DAY - 1000) },
        { identityVerificationId: edgeId, userId: user.id, usedAt: new Date(now.getTime() - DAY) },
        { identityVerificationId: recentId, userId: user.id, usedAt: new Date(now.getTime() - 60 * 1000) },
      ],
    });

    const result = await purgeExpiredIdentityVerificationUses({ now });
    assert.ok(result.deleted >= 1);
    assert.deepEqual(Object.keys(result), ['deleted']);
    const left = await prisma.identityVerificationUse.findMany({ where: { userId: user.id }, select: { identityVerificationId: true } });
    assert.deepEqual(left.map((row) => row.identityVerificationId).sort(), [edgeId, recentId].sort());
  });

  test('대장 스냅숏 정리: 보관 기간(발급 + 6개월)이 지난 스냅숏만 소유자 줄과 함께 지우고, 지운 건수만 돌려준다', async () => {
    const now = new Date();
    const makeSnapshot = async (expiresAt) => {
      const property = await createProperty();
      return prisma.ledgerSnapshot.create({
        data: {
          targetKey: `UNIT:${property.id}`,
          ledgerKind: 'UNIT_EXCLUSIVE',
          propertyId: property.id,
          attemptId: randomUUID(),
          issuedAt: new Date(expiresAt.getTime() - 180 * DAY),
          expiresAt,
          owners: { create: [{ ownerHash: 'a'.repeat(64), acquiredYearMonth: '2020-01' }] },
        },
      });
    };
    const expired = await makeSnapshot(new Date(now.getTime() - 1000));
    const edge = await makeSnapshot(now);
    const valid = await makeSnapshot(new Date(now.getTime() + DAY));
    try {
      const result = await purgeExpiredLedgerSnapshots({ now });
      assert.ok(result.deleted >= 2);
      assert.deepEqual(Object.keys(result), ['deleted']);
      const left = await prisma.ledgerSnapshot.findMany({ where: { id: { in: [expired.id, edge.id, valid.id] } }, select: { id: true } });
      assert.deepEqual(left.map((row) => row.id), [valid.id]);
      assert.equal(await prisma.ledgerSnapshotOwner.count({ where: { snapshotId: { in: [expired.id, edge.id] } } }), 0);
      assert.equal(await prisma.ledgerSnapshotOwner.count({ where: { snapshotId: valid.id } }), 1);
    } finally {
      await prisma.ledgerSnapshot.deleteMany({ where: { id: { in: [expired.id, edge.id, valid.id] } } });
    }
  });

  test('사용 기록 정리 cron 경로: CRON_SECRET 이 없으면 숨기고(404), 있으면 Bearer 가 틀릴 때 401', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}${PURGE_SCHEDULE.path}`, { headers: { Authorization: 'Bearer wrong' } });
      assert.equal(res.status, process.env.CRON_SECRET ? 401 : 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('테스트 모드: 인적사항이 달라도 시도를 만들고, 감사에 대조를 건너뛴 사실만 남긴다', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const other = await own(user, await createProperty());
    const { deps, drain } = inline();
    const mismatched = verifiedAs(user.id, { name: '김실제팀원', birthDate: '1999-12-31' });

    const response = await startOwnershipVerification(
      user,
      { ownershipId: ownership.id, identityVerificationId: mismatched, testMode: true },
      null,
      deps,
    );
    await drain();
    assert.equal((await getAttempt(response.id)).status, 'VERIFIED');
    const [requested] = await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_REQUESTED');
    assert.equal(requested.after.identityCheckSkipped, true);
    assert.ok(!JSON.stringify(requested).includes('김실제팀원') && !JSON.stringify(requested).includes('1999-12-31'));

    // 테스트 모드가 아니면 대조하고, 감사에 표시가 없다.
    const plain = await startOwnershipVerification(user, input(other), null, deps);
    await drain();
    assert.equal((await getAttempt(plain.id)).status, 'VERIFIED');
    const [plainAudit] = await auditsOf(other, 'OWNERSHIP_VERIFICATION_REQUESTED');
    assert.equal(plainAudit.after.identityCheckSkipped, undefined);

    // 테스트 모드여도 미완료 본인인증은 거절한다.
    const third = await own(user, await createProperty());
    await rejectsWith(
      startOwnershipVerification(user, { ownershipId: third.id, identityVerificationId: newIdentityVerificationId(), testMode: true }, null, deps),
      'IDENTITY_VERIFICATION_NOT_VERIFIED',
    );
  });

  test('회원 생년월일이 없으면 422이고 시도·동의를 남기지 않는다', async () => {
    const user = await createUser();
    await prisma.user.update({ where: { id: user.id }, data: { birthDate: null } });
    const ownership = await own(user, await createProperty());
    const { deps } = inline();
    await rejectsWith(startOwnershipVerification(user, input(ownership), null, deps), 'OWNERSHIP_VERIFICATION_BIRTH_DATE_REQUIRED');
    assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 0);
    assert.equal(await prisma.consent.count({ where: { userId: user.id } }), 0);
  });

  test('회원 생년월일 복호화 실패는 INTERNAL', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const attempt = await runningAttempt(user, ownership);
    await prisma.user.update({ where: { id: user.id }, data: { birthDate: 'enc:v1:00:00:00' } });
    await receiveRunnerResult(attempt.id, matched);
    const failed = await getAttempt(attempt.id);
    assert.equal(failed.reasonCode, 'INTERNAL');
  });

  test('remote: 전송 실패는 ISSUE_FAILED, 성공이면 RUNNING으로 기다린다', async () => {
    const user = await createUser();
    const down = await own(user, await createProperty());
    const failing = createRemoteRunner({ url: 'http://runner', secret: 's', fetchImpl: async () => ({ ok: false }) });
    const failed = await startOwnershipVerification(user, input(down), null, { selectRunner: () => failing, lookupIdentityVerification: lookupIdentity });
    assert.equal(failed.status, 'FAILED');
    assert.equal((await getAttempt(failed.id)).reasonCode, 'ISSUE_FAILED');

    const up = await own(user, await createProperty());
    let body;
    const working = createRemoteRunner({
      url: 'http://runner',
      secret: 's',
      fetchImpl: async (_url, init) => {
        body = init.body;
        return { ok: true };
      },
    });
    const accepted = await startOwnershipVerification(user, input(up), null, { selectRunner: () => working, lookupIdentityVerification: lookupIdentity });
    assert.equal(accepted.status, 'RUNNING');
    assert.ok(!body.includes(BIRTH_DATE) && !body.includes(NAME));
    await receiveRunnerResult(accepted.id, matched);
    assert.equal((await getAttempt(accepted.id)).status, 'VERIFIED');
  });

  describe('결과 수신 경로', () => {
    const SECRET = randomUUID();
    let server;
    let baseUrl;
    let previousSecret;
    const errors = [];
    const originalError = console.error;

    before(async () => {
      previousSecret = process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET;
      process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET = SECRET;
      console.error = (...args) => errors.push(args);
      const app = express();
      app.use('/api/v1/ownership-verifications', ownershipVerificationResultRouter);
      app.use(errorHandler);
      server = await new Promise((resolve) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
      });
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/ownership-verifications`;
    });
    after(async () => {
      console.error = originalError;
      if (previousSecret === undefined) delete process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET;
      else process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET = previousSecret;
      await new Promise((resolve) => server.close(resolve));
    });

    const post = (attemptId, body, secret = SECRET) =>
      fetch(`${baseUrl}/${attemptId}/result`, { method: 'POST', headers: buildSignedHeaders(secret, body), body });

    test('서명이 맞으면 반영하고, 틀리면 401, 다른 시도의 서명 본문은 400, 원문은 응답·로그에 없다', async () => {
      const user = await createUser();
      const ownership = await own(user, await createProperty());
      const attempt = await runningAttempt(user, ownership);
      const body = JSON.stringify({ attemptId: attempt.id, ...matched });

      assert.equal((await post(attempt.id, body, 'wrong')).status, 401);
      assert.equal((await post(randomUUID(), body)).status, 400);
      assert.equal((await getAttempt(attempt.id)).status, 'RUNNING');

      const withIdText = JSON.stringify({ attemptId: attempt.id, ...matched, idText: FIXTURE_ID_TEXT });
      const rejected = await post(attempt.id, withIdText);
      assert.equal(rejected.status, 400);
      assert.ok(!(await rejected.text()).includes(FIXTURE_ID_TEXT));

      const broken = await post(attempt.id, `{"name":"${NAME}"`);
      assert.equal(broken.status, 400);
      assert.ok(!(await broken.text()).includes(NAME));

      const accepted = await post(attempt.id, body);
      assert.equal(accepted.status, 200);
      const responseText = await accepted.text();
      assert.deepEqual(JSON.parse(responseText), { data: { accepted: true } });
      assert.ok(!responseText.includes(NAME));
      assert.equal((await getAttempt(attempt.id)).status, 'VERIFIED');

      const late = await post(attempt.id, body);
      assert.deepEqual(await late.json(), { data: { accepted: false } });

      const logged = JSON.stringify(errors.map((args) => args.map(String)));
      for (const raw of [NAME, BIRTH_DATE, FIXTURE_ID_TEXT]) assert.ok(!logged.includes(raw));
    });
  });

  describe('실제 앱 경로', () => {
    const saved = {};
    const KEYS = ['OWNERSHIP_VERIFICATION_RUNNER_URL', 'OWNERSHIP_VERIFICATION_RUNNER_SECRET', 'ACCESS_TOKEN_SECRET', 'PORTONE_API_SECRET'];
    const PORTONE_PREFIX = 'https://api.portone.io/identity-verifications/';
    let realFetch;
    const RUNNER_SECRET = randomUUID();
    let server;
    let runnerServer;
    let runnerUrl;
    let baseUrl;
    const userIds = [];

    // 실제 remote 경로: API → 가짜 발급 서버(서명 확인 후 202) → 서명 콜백 → API. 외부 발급 서버와 같은 계약만 흉내 낸다.
    const createFakeIssuer = (callbackRoot) => {
      const issuer = express();
      issuer.post('/jobs', express.raw({ type: () => true }), (req, res) => {
        const rawBody = req.body.toString('utf8');
        const isSigned = verifyRunnerSignature({
          secret: RUNNER_SECRET,
          timestamp: req.get(TIMESTAMP_HEADER),
          signature: req.get(SIGNATURE_HEADER),
          body: rawBody,
        });
        if (!isSigned) return res.status(401).end();
        const { attemptId } = JSON.parse(rawBody);
        res.status(202).json({ data: { attemptId } });
        const body = JSON.stringify({ attemptId, kind: 'OK', ledgerKind: 'UNIT_EXCLUSIVE', owners: [{ name: NAME, birthDate: BIRTH_DATE }] });
        setImmediate(() =>
          fetch(`${callbackRoot}/api/v1/ownership-verifications/${attemptId}/result`, {
            method: 'POST',
            headers: buildSignedHeaders(RUNNER_SECRET, body),
            body,
          }).catch(() => {}),
        );
      });
      return issuer;
    };

    before(async () => {
      for (const key of KEYS) saved[key] = process.env[key];
      process.env.ACCESS_TOKEN_SECRET ||= randomUUID();
      process.env.PORTONE_API_SECRET = 'test-portone-secret';
      // 포트원 조회만 가짜로 돌려준다. 나머지 요청(API·가짜 발급 서버)은 실제 fetch로 보낸다.
      realFetch = globalThis.fetch;
      globalThis.fetch = async (url, init) => {
        const text = String(url);
        if (!text.startsWith(PORTONE_PREFIX)) return realFetch(url, init);
        const found = await lookupIdentity(decodeURIComponent(text.slice(PORTONE_PREFIX.length)));
        return found ? Response.json(found) : Response.json({ type: 'IDENTITY_VERIFICATION_NOT_FOUND' }, { status: 404 });
      };
      server = await new Promise((resolve) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
      });
      const apiRoot = `http://127.0.0.1:${server.address().port}`;
      baseUrl = `${apiRoot}/api/v1/ownership-verifications`;
      const runnerApp = createFakeIssuer(apiRoot);
      runnerServer = await new Promise((resolve) => {
        const listening = runnerApp.listen(0, '127.0.0.1', () => resolve(listening));
      });
      runnerUrl = `http://127.0.0.1:${runnerServer.address().port}`;
    });
    after(async () => {
      globalThis.fetch = realFetch;
      for (const key of KEYS) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
      await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => runnerServer.close(resolve));
      for (const id of userIds) await prisma.rateLimit.deleteMany({ where: { id: { contains: id } } });
    });

    const request = (user, path, init = {}) =>
      fetch(`${baseUrl}${path}`, {
        ...init,
        headers: {
          Cookie: `access_token=${signAccessToken(user)}`,
          'X-Requested-With': 'butler-web',
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });
    const postStart = (user, body) => request(user, '', { method: 'POST', body: JSON.stringify(body) });
    const landlord = async () => {
      const user = await createUser();
      userIds.push(user.id);
      return user;
    };

    test('POST: 러너 미설정 503·시도 없음, 동의 없음 400, remote 202 후 발급 서버 콜백으로 완료, 재인증 대상·최신 조회 경로', async () => {
      const user = await landlord();
      const ownership = await own(user, await createProperty());
      const body = { ...input(ownership), consent: true };

      delete process.env.OWNERSHIP_VERIFICATION_RUNNER_URL;
      const unavailable = await postStart(user, body);
      assert.equal(unavailable.status, 503);
      assert.equal((await unavailable.json()).error.code, 'VERIFICATION_RUNNER_UNAVAILABLE');
      assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 0);

      process.env.OWNERSHIP_VERIFICATION_RUNNER_URL = runnerUrl;
      process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET = RUNNER_SECRET;
      const noConsent = await postStart(user, input(ownership));
      assert.equal(noConsent.status, 400);
      const noConsentText = await noConsent.text();
      assert.ok(!noConsentText.includes(BIRTH_DATE));

      const accepted = await postStart(user, body);
      assert.equal(accepted.status, 202);
      const { data } = await accepted.json();

      let current = data;
      for (let i = 0; i < 50 && current.status !== 'VERIFIED' && current.status !== 'FAILED'; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        current = (await (await request(user, `/${data.id}`)).json()).data;
      }
      assert.equal(current.status, 'VERIFIED');

      assert.equal((await (await request(user, `?ownershipId=${ownership.id}`)).json()).data.id, data.id);
      const targets = await request(user, '/renewal-targets');
      assert.equal(targets.status, 200);
      assert.deepEqual((await targets.json()).data, []);
    });

    test('결과 경로는 CSRF 헤더 없이 서명으로 판단하고, 사용자 경로는 인증이 필요하다', async () => {
      const unsigned = await fetch(`${baseUrl}/${randomUUID()}/result`, { method: 'POST', body: '{}' });
      assert.equal(unsigned.status, 401);
      assert.equal((await unsigned.json()).error.code, 'VERIFICATION_RUNNER_SIGNATURE_INVALID');

      assert.equal((await fetch(`${baseUrl}/renewal-targets`)).status, 401);
      const noCsrf = await fetch(baseUrl, { method: 'POST', body: '{}' });
      assert.equal(noCsrf.status, 403);
    });
  });

  describe('대장(전유부) 전용면적·층 반영', () => {
    const withUnit = (unit, extra = {}) => ({ ...matched, unit, ...extra });
    const getProperty = (id) => prisma.property.findUnique({ where: { id } });

    test('인증에 성공하면 입력해 둔 값이 있어도 대장 값으로 덮어쓰고, 감사에 쓴 값을 남긴다', async () => {
      const user = await createUser();
      const property = await createProperty();
      await prisma.property.update({ where: { id: property.id }, data: { exclusiveArea: '59.00', floor: 3 } });
      const ownership = await own(user, property);

      const attempt = await runningAttempt(user, ownership);
      assert.deepEqual(await receiveRunnerResult(attempt.id, withUnit({ exclusiveArea: '84.97', floor: -1 })), { accepted: true });

      const saved = await getProperty(property.id);
      assert.equal(saved.exclusiveArea.toString(), '84.97');
      assert.equal(saved.floor, -1);
      const [applied] = await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_APPLIED');
      assert.deepEqual(applied.after.ledgerUnit, { exclusiveArea: '84.97', floor: -1 });
    });

    test('읽지 못한 칸(null)은 기존 값을 그대로 둔다', async () => {
      const user = await createUser();
      const property = await createProperty();
      await prisma.property.update({ where: { id: property.id }, data: { exclusiveArea: '59.00', floor: 3 } });
      const ownership = await own(user, property);

      await receiveRunnerResult((await runningAttempt(user, ownership)).id, withUnit({ exclusiveArea: null, floor: 7 }));
      const saved = await getProperty(property.id);
      assert.equal(saved.exclusiveArea.toString(), '59');
      assert.equal(saved.floor, 7);
    });

    test('인증 실패·일반건축물대장이면 호실 값을 바꾸지 않는다', async () => {
      const user = await createUser();
      const unit = { exclusiveArea: '84.97', floor: 5 };

      const notMatchedProperty = await createProperty();
      const notMatched = await own(user, notMatchedProperty);
      const otherOwner = { owners: [{ name: '김다른사람', birthDate: '1970-01-01' }] };
      await receiveRunnerResult((await runningAttempt(user, notMatched)).id, withUnit(unit, otherOwner));
      assert.equal((await getOwnership(notMatched.id)).verificationStatus, 'UNVERIFIED');

      const generalProperty = await createProperty();
      const general = await own(user, generalProperty);
      await receiveRunnerResult((await runningAttempt(user, general)).id, withUnit(unit, { ledgerKind: 'GENERAL' }));
      assert.equal((await getOwnership(general.id)).verificationStatus, 'VERIFIED');

      for (const id of [notMatchedProperty.id, generalProperty.id]) {
        const saved = await getProperty(id);
        assert.equal(saved.exclusiveArea, null);
        assert.equal(saved.floor, null);
      }
    });
  });

  describe('대장 소유자현황 변동일자 → 취득 연월', () => {
    const owned = (changedOn, changeCause) => [{ name: NAME, birthDate: BIRTH_DATE, changedOn, changeCause }];
    const unitIn = (complex, unitNo) => prisma.property.create({ data: { complexId: complex.id, buildingNo: '', unitNo } });
    const registerInput = (complexId, unitNo, acquiredYearMonth = null) => ({
      complexId,
      buildingNo: '',
      unitNo,
      exclusiveArea: null,
      floor: null,
      acquiredYearMonth,
      purchasePrice: null,
      listing: {},
    });

    test('집합: 본인 줄이 취득 원인이면 입력값을 덮어쓰고 감사에 남기며, 다른 방에는 적용하지 않는다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const ownership = await own(user, await unitIn(complex, '701'), { acquiredYearMonth: '2020-01' });
      const sibling = await own(user, await unitIn(complex, '702'), { acquiredYearMonth: '2021-01' });

      await receiveRunnerResult((await runningAttempt(user, ownership)).id, { ...matched, owners: owned('2012-09-05', '소유권이전') });
      assert.equal((await getOwnership(ownership.id)).acquiredYearMonth, '2012-09');
      assert.equal((await getOwnership(sibling.id)).acquiredYearMonth, '2021-01');
      const [applied] = await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_APPLIED');
      assert.equal(applied.after.acquiredYearMonth, '2012-09');
    });

    test('취득이 아닌 원인(등기명의인표시변경)이면 취득 연월을 그대로 둔다', async () => {
      const user = await createUser();
      const ownership = await own(user, await createProperty(), { acquiredYearMonth: '2020-01' });
      await receiveRunnerResult((await runningAttempt(user, ownership)).id, { ...matched, owners: owned('2015-03-02', '등기명의인표시변경') });
      assert.equal((await getOwnership(ownership.id)).verificationStatus, 'VERIFIED');
      assert.equal((await getOwnership(ownership.id)).acquiredYearMonth, '2020-01');
    });

    test('일반: 같은 건물의 내 다른 방에도 같은 취득 연월을 적용한다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const source = await own(user, await unitIn(complex, '801'));
      const sibling = await own(user, await unitIn(complex, '802'), { acquiredYearMonth: '2021-01' });

      const general = { ...matched, ledgerKind: 'GENERAL', owners: owned('2012-09-05', '소유권이전') };
      await receiveRunnerResult((await runningAttempt(user, source)).id, general);
      for (const id of [source.id, sibling.id]) assert.equal((await getOwnership(id)).acquiredYearMonth, '2012-09');
    });

    test('등록: 입력한 취득 연월은 같은 건물 전체에, 입력이 없으면 원래 방 값을 복사한다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const source = await own(user, await unitIn(complex, '901'));
      const general = { ...matched, ledgerKind: 'GENERAL', owners: owned('2012-09-05', '소유권이전') };
      await receiveRunnerResult((await runningAttempt(user, source)).id, general);

      const copied = await createPropertyWithOwnership(user, registerInput(complex.id, '902'));
      ownershipIds.push(copied.ownership.id);
      assert.equal(copied.ownership.acquiredYearMonth, '2012-09');

      const typed = await createPropertyWithOwnership(user, registerInput(complex.id, '903', '2013-01'));
      ownershipIds.push(typed.ownership.id);
      assert.equal(typed.ownership.acquiredYearMonth, '2013-01');
      for (const id of [source.id, copied.ownership.id]) assert.equal((await getOwnership(id)).acquiredYearMonth, '2013-01');
    });

    test('수정: 같은 건물 묶음이면 다른 방도 함께 바뀌고, 응답에 그 방 수를 준다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const source = await own(user, await unitIn(complex, '1001'));
      const sibling = await own(user, await unitIn(complex, '1002'));
      const unitComplex = await fixture.createComplex(JIBUN);
      const alone = await own(user, await unitIn(unitComplex, '1001'));
      await own(user, await unitIn(unitComplex, '1002'), { acquiredYearMonth: '2021-01' });
      await receiveRunnerResult((await runningAttempt(user, source)).id, { ...matched, ledgerKind: 'GENERAL' });
      await receiveRunnerResult((await runningAttempt(user, alone)).id, matched);

      assert.equal((await findOwnershipForUser(user, source.id)).sameBuildingOwnershipCount, 1);
      const updated = await updateOwnership(user, source.id, { acquiredYearMonth: '2014-05' });
      assert.equal(updated.acquiredYearMonth, '2014-05');
      assert.equal(updated.sameBuildingOwnershipCount, 1);
      assert.equal((await getOwnership(sibling.id)).acquiredYearMonth, '2014-05');

      // 집합건축물대장으로 인증된 방은 묶음이 없어 그 방만 바뀐다.
      assert.equal((await findOwnershipForUser(user, alone.id)).sameBuildingOwnershipCount, 0);
      await updateOwnership(user, alone.id, { acquiredYearMonth: '2014-05' });
      const others = await prisma.ownership.findMany({ where: { userId: user.id, property: { complexId: unitComplex.id }, id: { not: alone.id } } });
      assert.deepEqual(others.map((row) => row.acquiredYearMonth), ['2021-01']);
    });

    test('조회·수정: check_id가 시도 id(UUID)가 아니면 같은 건물 묶음이 없어 그 방만 바뀐다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const seeded = { verificationStatus: 'VERIFIED', verifiedAt: PAST(), verificationExpiresAt: FUTURE(), checkId: 'REHEARSAL_2612_C' };
      const ownership = await own(user, await unitIn(complex, '1101'), seeded);
      const sibling = await own(user, await unitIn(complex, '1102'), { ...seeded, acquiredYearMonth: '2021-01' });

      assert.equal((await findOwnershipForUser(user, ownership.id)).sameBuildingOwnershipCount, 0);
      await updateOwnership(user, ownership.id, { acquiredYearMonth: '2014-05' });
      assert.equal((await getOwnership(ownership.id)).acquiredYearMonth, '2014-05');
      assert.equal((await getOwnership(sibling.id)).acquiredYearMonth, '2021-01');
    });
  });

  describe('같은 건물 인증 공유(일반건축물대장)', () => {
    const general = { ...matched, ledgerKind: 'GENERAL' };
    const unitIn = (complex, unitNo, buildingNo = '') => prisma.property.create({ data: { complexId: complex.id, buildingNo, unitNo } });
    const registerInput = (complexId, unitNo) => ({
      complexId,
      buildingNo: '',
      unitNo,
      exclusiveArea: null,
      floor: null,
      acquiredYearMonth: null,
      purchasePrice: null,
      listing: {},
    });

    test('일반건축물대장으로 인증하면 같은 단지·동의 내 다른 방이 같은 만료일로 인증된다', async () => {
      const user = await createUser();
      const other = await createUser('김다른사람');
      const complex = await fixture.createComplex(JIBUN);
      const elsewhere = await fixture.createComplex(JIBUN);

      const source = await own(user, await unitIn(complex, '201'));
      const sibling = await own(user, await unitIn(complex, '202'));
      const renewing = await own(user, await unitIn(complex, '203'), {
        verificationStatus: 'VERIFIED',
        verifiedAt: PAST(),
        verificationExpiresAt: new Date(Date.now() + DAY * 10),
      });
      const otherDong = await own(user, await unitIn(complex, '204', '2'));
      const otherComplex = await own(user, await unitIn(elsewhere, '201'));
      // #290 다른 사람이 인증해 둔 방에도 적용한다(공동 소유 허용). 그 사람은 새 건물 스냅숏에 없으므로 미인증이 된다.
      const takenProperty = await unitIn(complex, '205');
      const othersVerified = await own(other, takenProperty, { verificationStatus: 'VERIFIED', verifiedAt: PAST(), verificationExpiresAt: FUTURE() });
      const taken = await own(user, takenProperty);
      // 내 방에 남아 있던 다른 사람의 미인증 등록은 끝내지 않는다(#290 SUPERSEDED 없음).
      const stale = await own(other, await prisma.property.findUnique({ where: { id: sibling.propertyId } }), { startedAtOffset: -DAY });

      const attempt = await runningAttempt(user, source);
      assert.deepEqual(await receiveRunnerResult(attempt.id, general), { accepted: true });

      const verified = await getOwnership(source.id);
      assert.equal(verified.verificationStatus, 'VERIFIED');
      for (const id of [sibling.id, renewing.id, taken.id]) {
        const row = await getOwnership(id);
        assert.equal(row.verificationStatus, 'VERIFIED');
        assert.equal(row.verificationExpiresAt.getTime(), verified.verificationExpiresAt.getTime());
        assert.equal(row.checkId, attempt.id);
        assert.ok(row.firstVerifiedAt);
        const [applied] = await auditsOf(row, 'OWNERSHIP_VERIFICATION_APPLIED');
        assert.equal(applied.after.sharedFromOwnershipId, source.id);
      }
      for (const id of [otherDong.id, otherComplex.id]) assert.equal((await getOwnership(id)).verificationStatus, 'UNVERIFIED');
      const othersAfter = await getOwnership(othersVerified.id);
      assert.equal(othersAfter.verificationStatus, 'UNVERIFIED');
      assert.equal(othersAfter.unverifiedReason, 'NOT_IN_LEDGER');
      const staleAfter = await getOwnership(stale.id);
      assert.equal(staleAfter.endedAt, null);
      assert.equal(staleAfter.unverifiedAt, null);
      // 건물 스냅숏 1개
      assert.equal(await prisma.ledgerSnapshot.count({ where: { targetKey: `BUILDING:${complex.id}:` } }), 1);
      // 시도는 원래 방 1건뿐이고, 활동은 인증된 방마다 남는다.
      assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { requestedBy: user.id } }), 1);
      assert.equal((await activitiesOf(user, 'OWNERSHIP_VERIFIED')).length, 4);
    });

    test('집합건축물대장(전유부) 인증은 다른 방에 적용하지 않는다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const source = await own(user, await unitIn(complex, '301'));
      const sibling = await own(user, await unitIn(complex, '302'));

      const attempt = await runningAttempt(user, source);
      await receiveRunnerResult(attempt.id, matched);
      assert.equal((await getOwnership(source.id)).verificationStatus, 'VERIFIED');
      assert.equal((await getOwnership(sibling.id)).verificationStatus, 'UNVERIFIED');
    });

    test('등록: 같은 건물에 일반건축물대장으로 인증된 내 방이 있으면 새 방도 인증된 상태로 등록된다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const source = await own(user, await unitIn(complex, '401'));
      const attempt = await runningAttempt(user, source);
      await receiveRunnerResult(attempt.id, general);
      const verified = await getOwnership(source.id);

      const { ownership, property } = await createPropertyWithOwnership(user, registerInput(complex.id, '402'));
      ownershipIds.push(ownership.id);
      assert.equal(ownership.verificationStatus, 'VERIFIED');
      assert.equal(property.myRelation.verificationStatus, 'VERIFIED');
      const saved = await getOwnership(ownership.id);
      assert.equal(saved.verificationExpiresAt.getTime(), verified.verificationExpiresAt.getTime());
      assert.equal(saved.checkId, attempt.id);
    });

    test('등록: 같은 건물 인증 행의 check_id가 시도 id(UUID)가 아니어도 등록은 미인증으로 된다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      await own(user, await unitIn(complex, '701'), {
        verificationStatus: 'VERIFIED',
        verifiedAt: PAST(),
        verificationExpiresAt: FUTURE(),
        checkId: 'REHEARSAL_2612_C',
      });

      const { ownership } = await createPropertyWithOwnership(user, registerInput(complex.id, '702'));
      ownershipIds.push(ownership.id);
      assert.equal(ownership.verificationStatus, 'UNVERIFIED');
    });

    test('등록: 원래 인증이 전유부이거나 만료됐으면 새 방은 미인증이다', async () => {
      const user = await createUser();
      const complex = await fixture.createComplex(JIBUN);
      const unitSource = await own(user, await unitIn(complex, '501'));
      await receiveRunnerResult((await runningAttempt(user, unitSource)).id, matched);
      const first = await createPropertyWithOwnership(user, registerInput(complex.id, '502'));
      ownershipIds.push(first.ownership.id);
      assert.equal(first.ownership.verificationStatus, 'UNVERIFIED');

      const otherComplex = await fixture.createComplex(JIBUN);
      const expiredSource = await own(user, await unitIn(otherComplex, '601'));
      const attempt = await runningAttempt(user, expiredSource);
      await receiveRunnerResult(attempt.id, general);
      await prisma.ownership.update({ where: { id: expiredSource.id }, data: { verificationExpiresAt: PAST() } });
      const second = await createPropertyWithOwnership(user, registerInput(otherComplex.id, '602'));
      ownershipIds.push(second.ownership.id);
      assert.equal(second.ownership.verificationStatus, 'UNVERIFIED');
    });
  });

  test('재인증 대상: 만료 30일 이내·만료만, 끝난 것과 미인증 제외', async () => {
    const user = await createUser();
    const soon = await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: new Date(Date.now() + DAY * 10) });
    const expired = await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: PAST() });
    await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: new Date(Date.now() + DAY * 40) });
    await own(user, await createProperty());
    await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: PAST(), endedAt: new Date(), endReason: 'SELF_ENDED' });

    const targets = await findRenewalTargets(user);
    assert.deepEqual(targets.map((target) => target.id), [expired.id, soon.id]);
    assert.deepEqual(targets.map((target) => target.verificationStatus), ['EXPIRED', 'VERIFIED']);
    assert.ok(targets[0].property.displayName);
  });

  test('소유 종료: SOLD는 계약이 있어도 끝나고, SELF_ENDED는 거절된다. 계약 응답 endReason·landlordVerified', async () => {
    const user = await createUser();
    const ownership = await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE() });
    const today = new Date();
    const contract = await prisma.contract.create({
      data: {
        ownershipId: ownership.id,
        leaseType: 'JEONSE',
        deposit: 1000n,
        monthlyRent: 0n,
        startDate: new Date(today.getTime() - DAY),
        endDate: new Date(today.getTime() + DAY * 300),
        tenantName: '임차인',
        tenantPhone: 'enc-not-used',
      },
    });
    const read = () => prisma.contract.findUnique({ where: { id: contract.id }, include: CONTRACT_INCLUDE });
    const view = (row, viewer) => toContractResponse(row, { viewer, todayKST: new Date().toISOString().slice(0, 10) });
    const active = view(await read(), 'OWNER');
    assert.equal(active.landlordVerified, true);
    assert.equal(active.endReason, null);

    await rejectsWith(endOwnership(user, ownership.id, { reason: null }), 'OWNERSHIP_HAS_ACTIVE_CONTRACTS');
    await rejectsWith(endOwnership(user, ownership.id, { reason: null, endReason: 'SELF_ENDED' }), 'OWNERSHIP_HAS_ACTIVE_CONTRACTS');

    const ended = await endOwnership(user, ownership.id, { reason: '매도', endReason: 'SOLD' });
    assert.equal(ended.endReason, 'SOLD');
    const [auditRow] = await auditsOf(ownership, 'OWNERSHIP_ENDED');
    assert.equal(auditRow.after.endReason, 'SOLD');

    const former = view(await read(), 'FORMER_OWNER');
    assert.equal(former.endReason, 'SOLD');
    assert.equal(former.landlordVerified, false);
    assert.equal(former.isReadOnly, true);
  });

  describe('requireRegionMember', () => {
    const OTHER_REGION = '1168010100';
    const guard = async (user, code) => {
      let received;
      await requireRegionMember(() => code)({ user }, {}, (error) => {
        received = error ?? null;
      });
      return received === null;
    };
    const assertSame = async (user, code, expected) => {
      assert.equal(await guard(user, code), expected);
      const me = await buildAuthMe(await prisma.user.findUnique({ where: { id: user.id } }));
      assert.equal(me.verifiedLegalDongCodes.includes(code), expected);
    };

    test('6경우(인증·미인증·만료·취소·종료·다른 법정동)와 /auth/me 결과가 같다', async () => {
      const cases = [
        [{ verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE() }, REGION, true],
        [{}, REGION, false],
        [{ verificationStatus: 'VERIFIED', verificationExpiresAt: PAST() }, REGION, false],
        [{ verificationStatus: 'REVOKED' }, REGION, false],
        [{ verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE(), endedAt: new Date(), endReason: 'SOLD' }, REGION, false],
        [{ verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE() }, OTHER_REGION, false],
      ];
      for (const [data, code, expected] of cases) {
        const user = await createUser();
        await own(user, await createProperty(), data);
        await assertSame(user, code, expected);
      }
    });

    test('같은 법정동의 호실 중 하나만 유효해도 쓸 수 있고, 거절은 403 REGION_MEMBERSHIP_REQUIRED', async () => {
      const user = await createUser();
      await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: PAST() });
      await own(user, await createProperty(), { verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE() });
      await assertSame(user, REGION, true);

      let received;
      await requireRegionMember(() => OTHER_REGION)({ user }, {}, (error) => {
        received = error;
      });
      assert.equal(received.code, 'REGION_MEMBERSHIP_REQUIRED');
      assert.equal(received.httpStatus, 403);
    });
  });

  test('관리자: 유효기간 수정이 새 인증부터 적용되고 감사가 남는다. 시도 목록에 사유가 있고 암호문은 없다', async () => {
    const admin = await fixture.createUser('ADMIN');
    const before = await getOwnershipVerificationSetting();
    const target = before.validityYears === 5 ? 6 : 5;
    const saved = await updateOwnershipVerificationSetting(admin, { validityYears: target }, null);
    assert.equal(saved.validityYears, target);
    assert.equal((await getOwnershipVerificationSetting()).validityYears, target);
    const auditRow = await prisma.auditLog.findFirst({ where: { actorId: admin.id, action: 'OWNERSHIP_VERIFICATION_VALIDITY_UPDATED' } });
    assert.equal(auditRow.after.validityYears, target);
    await prisma.auditLog.delete({ where: { id: auditRow.id } });

    const user = await createUser();
    const ownership = await own(user, await createProperty());
    const { attempt } = await start(user, ownership);
    const verified = await getOwnership(ownership.id);
    assert.equal(verified.verificationExpiresAt.getUTCFullYear(), verified.verifiedAt.getUTCFullYear() + target);

    const failing = await own(user, await createProperty({ unitNo: '4291' }));
    const failed = await start(user, failing);
    const { items, meta } = await findOwnershipVerificationAttempts({ reasonCode: 'NOT_MATCHED', ownershipId: failing.id, size: 10 });
    assert.equal(items.length, 1);
    assert.equal(items[0].id, failed.attempt.id);
    assert.equal(items[0].reasonCode, 'NOT_MATCHED');
    assert.equal(items[0].requester.id, user.id);
    assert.equal(meta.hasNext, false);
    assert.equal((await findOwnershipVerificationAttempts({ status: 'VERIFIED', ownershipId: ownership.id, size: 10 })).items[0].id, attempt.id);
  });

  // #477 시연 주소(테스트구 시연용 법정동) 호실: 세움터 발급·본인인증·발급 한도 없이 회원 본인을 대장 소유자로 보고 인증한다.
  // 시연용 법정동은 prisma/seed.js가 넣는다(로컬 DB에 시드가 돌아 있어야 한다).
  describe('시연 주소 인증(#477)', () => {
    const DEMO_JIBUN = { jibunAddress: '인천광역시 테스트구 데모동 1234 오드레몬아파트', mainLot: 1234, subLot: 0, isMountain: false, regionId: '2899010100' };
    const demoProperty = () => createProperty({ complex: DEMO_JIBUN });
    // 실제 러너는 없다(selectRunner null). 시연 주소는 러너를 쓰지 않아야 한다.
    const noRunnerDeps = { selectRunner: () => null, lookupIdentityVerification: async () => assert.fail('본인인증을 조회하면 안 된다') };

    test('본인인증 ID 없이 바로 인증, DEMO로 남기고 발급 한도·스냅숏·본인인증 사용 기록이 없다', async () => {
      const user = await createUser();
      const property = await demoProperty();
      const ownership = await own(user, property);

      const accepted = await startOwnershipVerification(user, { ownershipId: ownership.id, identityVerificationId: null }, null, noRunnerDeps);
      const attempt = await getAttempt(accepted.id);
      assert.equal(attempt.status, 'VERIFIED');
      assert.equal(attempt.verifiedVia, 'DEMO');
      assert.equal(attempt.ledgerKind, 'UNIT_EXCLUSIVE');
      assert.equal(attempt.dispatchedAt, null);

      const verified = await getOwnership(ownership.id);
      assert.equal(verified.verificationStatus, 'VERIFIED');
      assert.equal(verified.acquiredYearMonth, '2015-09');
      assert.equal(await prisma.ledgerSnapshot.count({ where: { propertyId: property.id } }), 0);
      assert.equal(await prisma.identityVerificationUse.count({ where: { userId: user.id } }), 0);
      const [requested] = await auditsOf(ownership, 'OWNERSHIP_VERIFICATION_REQUESTED');
      assert.equal(requested.after.demo, true);
      await assertNoPersonalData(user, ownership, accepted.id);
    });

    test('같은 호실을 하루 2번 넘게 인증해도 막히지 않고, 다른 시연 계정의 인증을 풀지 않는다', async () => {
      const property = await demoProperty();
      const first = await createUser();
      const second = await createUser('김시연둘');
      const firstOwnership = await own(first, property);
      const secondOwnership = await own(second, property, { startedAtOffset: 1000 });

      for (let i = 0; i < 3; i += 1) {
        await prisma.ownership.update({ where: { id: firstOwnership.id }, data: { verificationStatus: 'UNVERIFIED' } });
        const accepted = await startOwnershipVerification(first, { ownershipId: firstOwnership.id }, null, noRunnerDeps);
        assert.equal((await getAttempt(accepted.id)).status, 'VERIFIED');
      }
      await startOwnershipVerification(second, { ownershipId: secondOwnership.id }, null, noRunnerDeps);

      assert.equal((await getOwnership(firstOwnership.id)).verificationStatus, 'VERIFIED');
      assert.equal((await getOwnership(secondOwnership.id)).verificationStatus, 'VERIFIED');
      assert.deepEqual(await findIssueAvailability(first, firstOwnership.id), { available: true, retryAt: null, identityVerificationRequired: false });
    });

    test('실제 주소는 그대로: 본인인증이 필요하고 ID가 없으면 400', async () => {
      const user = await createUser();
      const ownership = await own(user, await createProperty());
      assert.equal((await findIssueAvailability(user, ownership.id)).identityVerificationRequired, true);
      await rejectsWith(startOwnershipVerification(user, { ownershipId: ownership.id, identityVerificationId: null }, null, inline().deps), 'VALIDATION_ERROR');
      assert.equal(await prisma.ownershipVerificationAttempt.count({ where: { ownershipId: ownership.id } }), 0);
    });

    test('ADDRESS_DEMO=off면 시연 주소도 실제 주소처럼 러너가 필요하다', async () => {
      const user = await createUser();
      const ownership = await own(user, await demoProperty());
      process.env.ADDRESS_DEMO = 'off';
      try {
        await rejectsWith(startOwnershipVerification(user, input(ownership), null, noRunnerDeps), 'VERIFICATION_RUNNER_UNAVAILABLE');
      } finally {
        delete process.env.ADDRESS_DEMO;
      }
    });
  });
});
