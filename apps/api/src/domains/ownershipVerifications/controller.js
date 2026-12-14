// 권리자 인증 요청 형식 검사와 응답. 절차는 service.js.
import { AppError } from '../../platform/AppError.js';
import { parseRunnerResult } from '../../platform/ownershipVerificationRules.js';
import { assertAllowedBody, assertSingleValues, throwIfInvalid } from '../../platform/requestValidation.js';
import { sendData } from '../../platform/respond.js';
import { isUuid } from '../../platform/uuid.js';
import { IDENTITY_VERIFICATION_ID_PATTERN } from './identityVerification.js';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyRunnerSignature } from './runnerSignature.js';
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
  startOwnershipVerification,
} from './service.js';

// testMode: [임시·시연용] 본인인증 인적사항 대조를 건너뛴다. 운영 배포 전 제거.
const START_FIELDS = ['ownershipId', 'consent', 'identityVerificationId', 'testMode'];
// unit: 전유부 전용면적·층(2026-11-26 추가, 발급 서버가 전유부를 읽었을 때만 보낸다).
const RESULT_FIELDS = ['attemptId', 'kind', 'ledgerKind', 'owners', 'unit'];

// 400 details에 입력값을 담지 않는다.
export const parseStartBody = (body) => {
  assertAllowedBody(body, START_FIELDS);
  const details = [];
  if (!isUuid(body.ownershipId)) details.push({ field: 'ownershipId', reason: 'UUID여야 합니다.' });
  if (body.consent !== true) details.push({ field: 'consent', reason: 'CONSENT_REQUIRED' });
  // 시연 주소 호실(#477)은 본인인증 없이 요청한다. 없으면 service가 시연 주소인지 보고 아니면 400으로 거절한다.
  const hasIdentityVerificationId = body.identityVerificationId !== undefined;
  if (hasIdentityVerificationId && (typeof body.identityVerificationId !== 'string' || !IDENTITY_VERIFICATION_ID_PATTERN.test(body.identityVerificationId))) {
    details.push({ field: 'identityVerificationId', reason: '본인인증 ID가 필요합니다.' });
  }
  if (body.testMode !== undefined && typeof body.testMode !== 'boolean') details.push({ field: 'testMode', reason: 'true 또는 false여야 합니다.' });
  throwIfInvalid(details);
  return {
    ownershipId: body.ownershipId,
    identityVerificationId: hasIdentityVerificationId ? body.identityVerificationId : null,
    testMode: body.testMode === true,
  };
};

const throwInvalidResult = () => {
  throw new AppError('VALIDATION_ERROR', 400, '결과 형식이 올바르지 않습니다.', [{ field: 'body', reason: 'INVALID_RUNNER_RESULT' }]);
};

// 서명을 먼저 본 뒤 파싱한다. JSON.parse 오류 메시지에는 본문 일부가 들어가므로 쓰지 않는다.
export const parseSignedResult = (req, attemptId, secret = process.env.OWNERSHIP_VERIFICATION_RUNNER_SECRET) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  const isSigned = verifyRunnerSignature({
    secret,
    timestamp: req.get(TIMESTAMP_HEADER),
    signature: req.get(SIGNATURE_HEADER),
    body: rawBody,
  });
  if (!isSigned) throw new AppError('VERIFICATION_RUNNER_SIGNATURE_INVALID', 401, '서명이 올바르지 않습니다.');

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throwInvalidResult();
  }
  // 서명은 경로를 덮지 않으므로, 서명된 본문의 attemptId가 경로와 같아야 한다.
  if (!isUuid(attemptId) || body?.attemptId !== attemptId) throwInvalidResult();
  if (Object.keys(body).some((key) => !RESULT_FIELDS.includes(key))) throwInvalidResult();

  const result = parseRunnerResult(body);
  if (!result) throwInvalidResult();
  return result;
};

// Express 4는 async 핸들러의 에러를 자동으로 넘기지 않아서 next(error)로 넘긴다.
export const postOwnershipVerification = async (req, res, next) => {
  try {
    sendData(res, await startOwnershipVerification(req.user, parseStartBody(req.body), req), { status: 202 });
  } catch (error) {
    next(error);
  }
};

export const getOwnershipVerification = async (req, res, next) => {
  try {
    const { attemptId } = req.params;
    if (!isUuid(attemptId)) throw new AppError('OWNERSHIP_VERIFICATION_NOT_FOUND', 404, '인증 시도를 찾을 수 없습니다.');
    sendData(res, await findAttemptForUser(req.user, attemptId));
  } catch (error) {
    next(error);
  }
};

export const getLatestOwnershipVerification = async (req, res, next) => {
  try {
    assertSingleValues(req.query);
    if (!isUuid(req.query.ownershipId)) throwIfInvalid([{ field: 'ownershipId', reason: 'UUID여야 합니다.' }]);
    sendData(res, await findLatestAttempt(req.user, req.query.ownershipId));
  } catch (error) {
    next(error);
  }
};

// GET /ownership-verifications/availability?ownershipId= (#292) — 부동산별 하루 2번 확인(본인인증 전에 부른다).
export const getIssueAvailability = async (req, res, next) => {
  try {
    assertSingleValues(req.query);
    if (!isUuid(req.query.ownershipId)) throwIfInvalid([{ field: 'ownershipId', reason: 'UUID여야 합니다.' }]);
    sendData(res, await findIssueAvailability(req.user, req.query.ownershipId));
  } catch (error) {
    next(error);
  }
};

export const listInProgressAttempts = async (req, res, next) => {
  try {
    sendData(res, await findInProgressAttempts(req.user));
  } catch (error) {
    next(error);
  }
};

export const listRenewalTargets = async (req, res, next) => {
  try {
    sendData(res, await findRenewalTargets(req.user));
  } catch (error) {
    next(error);
  }
};

// 사용자 인증 없이 서명만 본다. 늦은 결과도 200이다(accepted: false).
export const postOwnershipVerificationResult = async (req, res, next) => {
  try {
    const { attemptId } = req.params;
    const result = parseSignedResult(req, attemptId);
    sendData(res, await receiveRunnerResult(attemptId, result));
  } catch (error) {
    next(error);
  }
};

// GET /api/cron/ownership-verification-queue (cronRouter.js, #292) — 하루 한 번. 보낼 때가 된 대기를 보낸다. 꺼낸 수만 돌려준다.
export const runVerificationQueueRelease = async (req, res, next) => {
  try {
    sendData(res, await releaseQueuedAttempts());
  } catch (error) {
    next(error);
  }
};

// GET /api/cron/ownership-identity-verifications (cronRouter.js) — 하루 한 번. 보관 기간이 지난 본인인증 사용 기록(하루)과
// 대장 스냅숏(발급 + 6개월)을 지운다. 지운 건수만 돌려준다: { deleted(본인인증 사용 기록), deletedSnapshots(대장 스냅숏) }.
// 한쪽이 실패해도 다른 쪽은 지운다(다음 날 다시 돈다). 둘 다 실패하면 오류로 끝낸다.
export const runIdentityVerificationUsePurge = async (req, res, next) => {
  try {
    const [uses, snapshots] = await Promise.allSettled([purgeExpiredIdentityVerificationUses(), purgeExpiredLedgerSnapshots()]);
    if (uses.status === 'rejected' && snapshots.status === 'rejected') throw uses.reason;
    if (uses.status === 'rejected') console.error('[ownershipVerifications] 본인인증 사용 기록 정리 실패', uses.reason?.message);
    if (snapshots.status === 'rejected') console.error('[ownershipVerifications] 대장 스냅숏 정리 실패', snapshots.reason?.message);
    sendData(res, {
      deleted: uses.status === 'fulfilled' ? uses.value.deleted : null,
      deletedSnapshots: snapshots.status === 'fulfilled' ? snapshots.value.deleted : null,
    });
  } catch (error) {
    next(error);
  }
};
