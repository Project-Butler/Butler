// 계약 요청 형식 검사(R-01)와 응답. 상태에 따른 규칙은 service.js.
import { AppError } from '../../platform/AppError.js';
import {
  CONTRACT_EDITABLE_FIELDS,
  CONTRACT_STATUSES,
  LEASE_TYPES,
  isRentPaymentDayInRange,
  isValidDateString,
  normalizeTenantPhone,
} from '../../platform/contractRules.js';
import {
  assertAllowedBody,
  assertSingleValues,
  parsePagination,
  throwIfInvalid,
} from '../../platform/requestValidation.js';
import { sendData, sendList } from '../../platform/respond.js';
import { isUuid } from '../../platform/uuid.js';
import { RENEWAL_NOTICE_KINDS, RENEWAL_NOTICE_METHODS } from '../../platform/renewalNotice.js';
import { getTodayKST } from '../../platform/dateUtils.js';
import {
  createRenewalNotice,
  deleteRenewalNotice,
  findRenewalNotices,
  MAX_RENEWAL_NOTICE_ATTACHMENTS,
  throwRenewalNoticeNotFound,
} from './renewalNoticeService.js';
import {
  createContract,
  findContractForUser,
  findContracts,
  findPreviousOwnerContractNotice,
  terminateContract,
  updateContract,
} from './service.js';

const CREATE_FIELDS = ['ownershipId', ...CONTRACT_EDITABLE_FIELDS, 'previousContractId'];
const TERMINATE_FIELDS = ['terminatedOn', 'reason'];
const NULLABLE_FIELDS = ['memo', 'rentPaymentDay'];
const MAX_TENANT_NAME_LENGTH = 30;
const MAX_MEMO_LENGTH = 1000;
const MAX_REASON_LENGTH = 200;
const SORT_PATTERN = /^(endDate|startDate|createdAt):(asc|desc)$/;

const throwContractNotFound = () => {
  throw new AppError('CONTRACT_NOT_FOUND', 404, '계약을 찾을 수 없습니다.');
};

// 칸마다 형식만 본다. 값이 맞으면 저장할 모양으로 바꿔 data에 넣는다.
const FIELD_PARSERS = {
  leaseType: (value, details) => {
    if (LEASE_TYPES.includes(value)) return value;
    details.push({ field: 'leaseType', reason: 'MONTHLY 또는 JEONSE여야 합니다.' });
    return undefined;
  },
  deposit: (value, details) => parseMoney('deposit', value, details),
  monthlyRent: (value, details) => parseMoney('monthlyRent', value, details),
  // 월세 입금일: 1~31 정수(31 = 말일) 또는 null(비움). 전세 규칙은 계약 유형과 합쳐 service.js가 본다.
  rentPaymentDay: (value, details) => {
    if (value === null || isRentPaymentDayInRange(value)) return value;
    details.push({ field: 'rentPaymentDay', reason: '1~31 사이의 정수 또는 null이어야 합니다.' });
    return undefined;
  },
  startDate: (value, details) => parseDate('startDate', value, details),
  endDate: (value, details) => parseDate('endDate', value, details),
  tenantName: (value, details) => {
    const name = typeof value === 'string' ? value.trim() : '';
    if (name.length >= 1 && name.length <= MAX_TENANT_NAME_LENGTH) return name;
    details.push({ field: 'tenantName', reason: `1~${MAX_TENANT_NAME_LENGTH}자여야 합니다.` });
    return undefined;
  },
  tenantPhone: (value, details) => {
    const phone = normalizeTenantPhone(value);
    if (phone) return phone;
    details.push({ field: 'tenantPhone', reason: 'INVALID_PHONE' });
    return undefined;
  },
  memo: (value, details) => {
    if (value === null) return null;
    if (typeof value === 'string' && value.length <= MAX_MEMO_LENGTH) return value.trim() || null;
    details.push({ field: 'memo', reason: `${MAX_MEMO_LENGTH}자 이하 문자열이어야 합니다.` });
    return undefined;
  },
};

// 원 단위 정수 → DB bigint
function parseMoney(field, value, details) {
  if (Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  details.push({ field, reason: '0 이상의 정수여야 합니다.' });
  return undefined;
}

function parseDate(field, value, details) {
  if (isValidDateString(value)) return value;
  details.push({ field, reason: '2000-01-01~2099-12-31 사이의 YYYY-MM-DD 날짜여야 합니다.' });
  return undefined;
}

const parseFields = (body, fields, details) => {
  const data = {};
  for (const field of fields) {
    if (body[field] !== undefined) data[field] = FIELD_PARSERS[field](body[field], details);
  }
  return data;
};

const parseCreateBody = (body) => {
  assertAllowedBody(body, CREATE_FIELDS);
  const details = [];
  const required = ['ownershipId', 'leaseType', 'deposit', 'monthlyRent', 'startDate', 'endDate', 'tenantName', 'tenantPhone'];
  for (const field of required) {
    if (body[field] === undefined || body[field] === null) details.push({ field, reason: '필수 값입니다.' });
  }
  throwIfInvalid(details);

  if (!isUuid(body.ownershipId)) details.push({ field: 'ownershipId', reason: 'UUID여야 합니다.' });
  const previousContractId = body.previousContractId ?? null;
  if (previousContractId !== null && !isUuid(previousContractId)) {
    details.push({ field: 'previousContractId', reason: 'UUID여야 합니다.' });
  }
  const data = parseFields(body, CONTRACT_EDITABLE_FIELDS, details);
  throwIfInvalid(details);
  return { ownershipId: body.ownershipId, previousContractId, memo: null, rentPaymentDay: null, ...data };
};

const parseUpdateBody = (body) => {
  assertAllowedBody(body, CONTRACT_EDITABLE_FIELDS);
  if (Object.keys(body).length === 0) {
    throw new AppError('VALIDATION_ERROR', 400, '수정할 값이 없습니다.', [
      { field: 'body', reason: `${CONTRACT_EDITABLE_FIELDS.join(', ')} 중 하나 이상이 필요합니다.` },
    ]);
  }
  const details = [];
  // memo·rentPaymentDay 말고는 null로 비울 수 없는 필수 칸이다.
  for (const field of CONTRACT_EDITABLE_FIELDS) {
    if (!NULLABLE_FIELDS.includes(field) && body[field] === null) details.push({ field, reason: '비울 수 없습니다.' });
  }
  throwIfInvalid(details);
  const data = parseFields(body, CONTRACT_EDITABLE_FIELDS, details);
  throwIfInvalid(details);
  return data;
};

const parseTerminateBody = (body) => {
  const input = body ?? {};
  assertAllowedBody(input, TERMINATE_FIELDS);
  const details = [];
  const terminatedOn = parseDate('terminatedOn', input.terminatedOn, details);
  let reason = null;
  if (input.reason !== undefined && input.reason !== null) {
    if (typeof input.reason === 'string' && input.reason.length <= MAX_REASON_LENGTH) reason = input.reason.trim() || null;
    else details.push({ field: 'reason', reason: `${MAX_REASON_LENGTH}자 이하 문자열이어야 합니다.` });
  }
  throwIfInvalid(details);
  return { terminatedOn, reason };
};

const RENEWAL_NOTICE_FIELDS = ['kind', 'method', 'sentOn', 'deliveredOn', 'memo', 'attachmentDocumentIds'];
const MAX_RENEWAL_NOTICE_MEMO_LENGTH = 500;

// 갱신 거절 통지 기록(#157). 보낸 날·도달한 날은 오늘(KST) 이전이고, 도달한 날은 보낸 날 이후다.
// 구간(만료 6~2개월 전) 밖의 날짜도 그대로 받는다 — 늦게 보낸 통지도 기록으로 남기고, 응답의 timing이 LATE로 알려 준다.
const parseRenewalNoticeBody = (body) => {
  const input = body ?? {};
  assertAllowedBody(input, RENEWAL_NOTICE_FIELDS);
  const details = [];
  for (const field of ['kind', 'method', 'sentOn']) {
    if (input[field] === undefined || input[field] === null) details.push({ field, reason: '필수 값입니다.' });
  }
  throwIfInvalid(details);

  if (!RENEWAL_NOTICE_KINDS.includes(input.kind)) details.push({ field: 'kind', reason: `${RENEWAL_NOTICE_KINDS.join(', ')} 중 하나여야 합니다.` });
  if (!RENEWAL_NOTICE_METHODS.includes(input.method)) {
    details.push({ field: 'method', reason: `${RENEWAL_NOTICE_METHODS.join(', ')} 중 하나여야 합니다.` });
  }
  const todayKST = getTodayKST();
  const sentOn = parseDate('sentOn', input.sentOn, details);
  const deliveredOn = input.deliveredOn === undefined || input.deliveredOn === null ? null : parseDate('deliveredOn', input.deliveredOn, details);
  if (sentOn && sentOn > todayKST) details.push({ field: 'sentOn', reason: '오늘 이후 날짜는 기록할 수 없습니다.' });
  if (deliveredOn && deliveredOn > todayKST) details.push({ field: 'deliveredOn', reason: '오늘 이후 날짜는 기록할 수 없습니다.' });
  if (sentOn && deliveredOn && deliveredOn < sentOn) details.push({ field: 'deliveredOn', reason: '보낸 날 이후여야 합니다.' });

  let memo = null;
  if (input.memo !== undefined && input.memo !== null) {
    if (typeof input.memo === 'string' && input.memo.length <= MAX_RENEWAL_NOTICE_MEMO_LENGTH) memo = input.memo.trim() || null;
    else details.push({ field: 'memo', reason: `${MAX_RENEWAL_NOTICE_MEMO_LENGTH}자 이하 문자열이어야 합니다.` });
  }

  const attachmentDocumentIds = input.attachmentDocumentIds ?? [];
  if (!Array.isArray(attachmentDocumentIds) || !attachmentDocumentIds.every(isUuid)) {
    details.push({ field: 'attachmentDocumentIds', reason: 'UUID 배열이어야 합니다.' });
  } else if (attachmentDocumentIds.length > MAX_RENEWAL_NOTICE_ATTACHMENTS) {
    details.push({ field: 'attachmentDocumentIds', reason: `${MAX_RENEWAL_NOTICE_ATTACHMENTS}개까지 붙일 수 있습니다.` });
  } else if (new Set(attachmentDocumentIds).size !== attachmentDocumentIds.length) {
    details.push({ field: 'attachmentDocumentIds', reason: '같은 문서를 두 번 넣을 수 없습니다.' });
  }
  throwIfInvalid(details);
  return { kind: input.kind, method: input.method, sentOn, deliveredOn, memo, attachmentDocumentIds };
};

const parseListQuery = (query) => {
  assertSingleValues(query);
  const details = [];
  for (const field of ['propertyId', 'ownershipId']) {
    if (query[field] !== undefined && !isUuid(query[field])) details.push({ field, reason: 'UUID여야 합니다.' });
  }
  const statuses = query.status ? query.status.split(',').map((status) => status.trim()) : [];
  if (statuses.some((status) => !CONTRACT_STATUSES.includes(status))) {
    details.push({ field: 'status', reason: `${CONTRACT_STATUSES.join(', ')} 중에서 쉼표로 고릅니다.` });
  }
  if (query.activeOwnership !== undefined && query.activeOwnership !== 'true') {
    details.push({ field: 'activeOwnership', reason: 'true만 받습니다.' });
  }
  if (query.includeEndedOwnership !== undefined && query.includeEndedOwnership !== 'true') {
    details.push({ field: 'includeEndedOwnership', reason: 'true만 받습니다.' });
  }
  // #290 같은 호실의 인증된 다른 소유자가 등록한 계약만(보기 전용). 호실을 지정해야 한다.
  if (query.coOwners !== undefined && query.coOwners !== 'true') {
    details.push({ field: 'coOwners', reason: 'true만 받습니다.' });
  } else if (query.coOwners === 'true' && query.propertyId === undefined) {
    details.push({ field: 'propertyId', reason: 'coOwners=true이면 호실을 지정해야 합니다.' });
  }
  const sortMatch = SORT_PATTERN.exec(query.sort ?? 'endDate:asc');
  if (!sortMatch) details.push({ field: 'sort', reason: 'endDate|startDate|createdAt:asc|desc 형식이어야 합니다.' });
  const { page, size } = parsePagination(query, details);
  throwIfInvalid(details);

  return {
    propertyId: query.propertyId ?? null,
    ownershipId: query.ownershipId ?? null,
    activeOwnership: query.activeOwnership === 'true',
    includeEndedOwnership: query.includeEndedOwnership === 'true',
    coOwners: query.coOwners === 'true',
    statuses,
    sort: { field: sortMatch[1], direction: sortMatch[2] },
    page,
    size,
  };
};

// Express 4는 async 핸들러의 에러를 자동으로 넘기지 않아서 next(error)로 넘긴다.
export const postContract = async (req, res, next) => {
  try {
    sendData(res, await createContract(req.user, parseCreateBody(req.body), req), { status: 201 });
  } catch (error) {
    next(error);
  }
};

export const listContracts = async (req, res, next) => {
  try {
    const { items, meta } = await findContracts(req.user, parseListQuery(req.query));
    sendList(res, items, meta);
  } catch (error) {
    next(error);
  }
};

// GET /contracts/previous-owner-notice?propertyId= (#301) — 이전 소유자 계약 안내(가장 늦은 종료일만)
export const getPreviousOwnerContractNotice = async (req, res, next) => {
  try {
    assertSingleValues(req.query);
    if (!isUuid(req.query.propertyId)) throwIfInvalid([{ field: 'propertyId', reason: 'UUID여야 합니다.' }]);
    sendData(res, await findPreviousOwnerContractNotice(req.user, req.query.propertyId));
  } catch (error) {
    next(error);
  }
};

export const getContract = async (req, res, next) => {
  try {
    const { contractId } = req.params;
    const contract = isUuid(contractId) ? await findContractForUser(req.user, contractId, req) : null;
    if (!contract) throwContractNotFound();
    sendData(res, contract);
  } catch (error) {
    next(error);
  }
};

export const patchContract = async (req, res, next) => {
  try {
    const { contractId } = req.params;
    if (!isUuid(contractId)) throwContractNotFound();
    sendData(res, await updateContract(req.user, contractId, parseUpdateBody(req.body), req));
  } catch (error) {
    next(error);
  }
};

export const postContractTermination = async (req, res, next) => {
  try {
    const { contractId } = req.params;
    if (!isUuid(contractId)) throwContractNotFound();
    sendData(res, await terminateContract(req.user, contractId, parseTerminateBody(req.body), req));
  } catch (error) {
    next(error);
  }
};

// GET /contracts/:contractId/renewal-notices
export const listRenewalNotices = async (req, res, next) => {
  try {
    const { contractId } = req.params;
    if (!isUuid(contractId)) throwContractNotFound();
    sendData(res, await findRenewalNotices(req.user, contractId));
  } catch (error) {
    next(error);
  }
};

// POST /contracts/:contractId/renewal-notices
export const postRenewalNotice = async (req, res, next) => {
  try {
    const { contractId } = req.params;
    if (!isUuid(contractId)) throwContractNotFound();
    sendData(res, await createRenewalNotice(req.user, contractId, parseRenewalNoticeBody(req.body), req), { status: 201 });
  } catch (error) {
    next(error);
  }
};

// DELETE /contracts/:contractId/renewal-notices/:noticeId
export const removeRenewalNotice = async (req, res, next) => {
  try {
    const { contractId, noticeId } = req.params;
    if (!isUuid(contractId)) throwContractNotFound();
    if (!isUuid(noticeId)) throwRenewalNoticeNotFound();
    await deleteRenewalNotice(req.user, contractId, noticeId, req);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
