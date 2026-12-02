// Created: 2026-11-29 22:28
// 대장 스냅숏(#290). 발급한 대장 1쪽의 소유자현황을 대상(집합 전유부는 호실, 일반건축물대장은 건물)마다 하나 남긴다.
// - 스냅숏에 있는 사람은 다음 인증 때 대장을 다시 발급하지 않고 바로 인증한다(6개월 동안).
// - 소유자 이름·생년월일 원문은 저장하지 않는다. "이름|생년월일"의 HMAC-SHA256만 남긴다.
//   키는 FIELD_ENCRYPTION_KEY에서 HKDF로 이 용도 전용 키를 만든다(fieldCrypto.js의 용도별 키와 같은 방식).
//   이름·생년월일은 값의 범위가 좁아 키 없는 해시는 대입으로 원래 값을 알아낼 수 있다.
import { createHmac, hkdfSync } from 'node:crypto';
import { AppError } from '../../platform/AppError.js';
import { decryptField } from '../../platform/fieldCrypto.js';
import { normalizeName, pickAcquiredYearMonth } from '../../platform/ownershipVerificationRules.js';

export const SNAPSHOT_VALIDITY_MONTHS = 6;
const HASH_PURPOSE = 'butler:ledger-owner-hash';
const KEY_HEX_PATTERN = /^[0-9a-fA-F]{64}$/;
const BIRTH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// 키는 부를 때마다 읽는다(테스트·로컬에서 env를 나중에 채워도 동작하게). 없으면 fieldCrypto와 같이 500으로 끝낸다.
const getHashKey = () => {
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw || !KEY_HEX_PATTERN.test(raw)) {
    console.error('[ledgerSnapshot] FIELD_ENCRYPTION_KEY가 없거나 hex 64자가 아닙니다.');
    throw new AppError('INTERNAL_ERROR', 500, '서버 설정에 문제가 있습니다. 잠시 후 다시 시도해주세요.');
  }
  return Buffer.from(hkdfSync('sha256', Buffer.from(raw, 'hex'), Buffer.alloc(0), HASH_PURPOSE, 32));
};

// { name, birthDate('YYYY-MM-DD') } → 해시(hex 64자). 이름이나 생년월일이 없으면 null(대조할 수 없다).
// 이름은 matchOwner와 같이 정규화한다(NFC, 공백 제거).
export const hashOwner = ({ name, birthDate } = {}) => {
  const normalized = normalizeName(name);
  if (!normalized || typeof birthDate !== 'string' || !BIRTH_DATE_PATTERN.test(birthDate)) return null;
  return createHmac('sha256', getHashKey()).update(`${normalized}|${birthDate}`).digest('hex');
};

// 회원 정보(이름·생년월일 복호화)로 만든 해시. 회원이 없거나 생년월일을 읽지 못하면 null.
export const loadUserOwnerHash = async (client, userId) => {
  const user = await client.user.findUnique({ where: { id: userId }, select: { name: true, birthDate: true } });
  if (!user) return null;
  return hashOwner({ name: user.name, birthDate: decryptField(user.birthDate ?? null) });
};

// 대상 키. 집합 전유부는 호실, 일반건축물대장은 건물(단지·동).
export const unitTargetKey = (propertyId) => `UNIT:${propertyId}`;
export const buildingTargetKey = (complexId, buildingNo) => `BUILDING:${complexId}:${buildingNo}`;
const targetKeyFor = (ledgerKind, property) =>
  ledgerKind === 'GENERAL' ? buildingTargetKey(property.complexId, property.buildingNo) : unitTargetKey(property.id);

// 러너 결과의 소유자 줄 → 스냅숏 소유자 [{ ownerHash, acquiredYearMonth }].
// 이름·생년월일 중 하나라도 못 읽은 줄은 해시를 만들 수 없어 넣지 않는다.
// 같은 사람이 여러 줄이면 하나로 합치고, 취득 연월은 pickAcquiredYearMonth(일치한 줄 중 가장 늦은 날짜)로 고른다.
export const toSnapshotOwners = (owners, todayKst) => {
  const list = Array.isArray(owners) ? owners : [];
  const byHash = new Map();
  for (const owner of list) {
    const ownerHash = hashOwner(owner);
    if (!ownerHash || byHash.has(ownerHash)) continue;
    byHash.set(ownerHash, { ownerHash, acquiredYearMonth: pickAcquiredYearMonth(owner, list, todayKst) });
  }
  return [...byHash.values()];
};

const addMonths = (date, months) => {
  const result = new Date(date.getTime());
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
};

// 호실에 쓸 수 있는 스냅숏(만료 전). 호실 스냅숏과 건물 스냅숏 중 가장 최근에 발급한 것. 없으면 null.
// property: { id, complexId, buildingNo }. 소유자 목록을 함께 돌려준다.
export const findValidSnapshot = (client, property, now) =>
  client.ledgerSnapshot.findFirst({
    where: {
      targetKey: { in: [unitTargetKey(property.id), buildingTargetKey(property.complexId, property.buildingNo)] },
      expiresAt: { gt: now },
    },
    include: { owners: true },
    orderBy: [{ issuedAt: 'desc' }, { id: 'asc' }],
  });

// 보관 기간(발급 + 6개월, expiresAt)이 지난 스냅숏을 지운다. 소유자 줄(ledger_snapshot_owners)은 FK CASCADE로 같이 지워진다.
// 만료된 스냅숏은 대조에 쓰지 않으므로(findValidSnapshot) 남겨 둘 이유가 없다. 동의 문구의 보유 기간과 맞춘다. 지운 건수를 돌려준다.
export const purgeExpiredSnapshots = async (client, now) => {
  const { count } = await client.ledgerSnapshot.deleteMany({ where: { expiresAt: { lte: now } } });
  return count;
};

// 같은 대상의 스냅숏 쓰기를 줄 세운다(트랜잭션이 끝나면 풀린다). 일반건축물대장은 방마다 호실 행 잠금이 달라
// 같은 건물의 두 인증이 동시에 스냅숏을 덮어쓰지 않게 한다.
export const lockSnapshotTargetInTx = (tx, ledgerKind, property) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ledger-snapshot:${targetKeyFor(ledgerKind, property)}`}))`;

// 스냅숏을 새로 쓴다(같은 대상의 이전 스냅숏은 지운다).
// 돌려주는 값: { snapshotId, replaced(이전 스냅숏이 있었는지), ownerHashes(만든 스냅숏의 소유자 해시 Set) }.
// unit: 집합 전유부의 { exclusiveArea(문자열|null), floor(정수|null) }, 없으면 null.
export const writeSnapshotInTx = async (tx, { ledgerKind, property, attemptId, unit = null, owners, now }) => {
  const targetKey = targetKeyFor(ledgerKind, property);
  const isGeneral = ledgerKind === 'GENERAL';
  const { count: replacedCount } = await tx.ledgerSnapshot.deleteMany({ where: { targetKey } });
  const created = await tx.ledgerSnapshot.create({
    data: {
      targetKey,
      ledgerKind,
      propertyId: isGeneral ? null : property.id,
      complexId: isGeneral ? property.complexId : null,
      buildingNo: isGeneral ? property.buildingNo : null,
      exclusiveArea: !isGeneral ? (unit?.exclusiveArea ?? null) : null,
      floor: !isGeneral ? (unit?.floor ?? null) : null,
      attemptId,
      issuedAt: now,
      expiresAt: addMonths(now, SNAPSHOT_VALIDITY_MONTHS),
      owners: { create: owners.map(({ ownerHash, acquiredYearMonth }) => ({ ownerHash, acquiredYearMonth })) },
    },
    select: { id: true },
  });
  return { snapshotId: created.id, replaced: replacedCount > 0, ownerHashes: new Set(owners.map((owner) => owner.ownerHash)) };
};

// 스냅숏의 호실 값 → applyLedgerUnit이 받는 모양({ exclusiveArea: 문자열|null, floor }). 일반건축물대장이면 null.
export const snapshotUnit = (snapshot) =>
  snapshot.ledgerKind === 'UNIT_EXCLUSIVE'
    ? { exclusiveArea: snapshot.exclusiveArea === null ? null : snapshot.exclusiveArea.toFixed(2), floor: snapshot.floor }
    : null;
