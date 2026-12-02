import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toManagementLogResponse } from '../../src/platform/managementLogSerializer.js';

const NOW = new Date('2026-12-02T00:00:00Z');
const document = (id, type) => ({
  id,
  fileName: `${id}.jpg`,
  mimeType: 'image/jpeg',
  sizeBytes: 10n,
  createdAt: NOW,
  isLocked: false,
  type,
});
const log = (overrides = {}) => ({
  id: 'l1',
  propertyId: 'p1',
  property: { id: 'p1', complex: { id: 'c1', name: '단지', regionId: '1111', roadAddress: null }, buildingNo: '1', unitNo: '101', exclusiveArea: null, floor: null },
  scope: 'PROPERTY_HISTORY',
  type: 'TICKET_SUMMARY',
  title: '수리 완료',
  content: null,
  occurredOn: new Date('2026-12-01T00:00:00Z'),
  cost: null,
  room: null,
  authorId: null,
  author: null,
  sourceFeature: 'TICKET',
  sourceResourceType: 'TICKET',
  sourceResourceId: 't1',
  ownership: { userId: 'seller', endedAt: null },
  attachments: [document('photo', 'PHOTO'), document('receipt', 'RECEIPT'), document('video', 'VIDEO')],
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});
const ids = (response) => response.attachments.map((attachment) => attachment.id);

test('영수증은 그 소유 관계의 소유자에게만 첨부로 보인다', () => {
  const response = toManagementLogResponse(log(), { id: 'seller', role: 'LANDLORD' }, NOW);
  assert.deepEqual(ids(response), ['photo', 'receipt', 'video']);
  assert.deepEqual(
    response.attachments.map((attachment) => attachment.documentType),
    ['PHOTO', 'RECEIPT', 'VIDEO'],
  );
});

test('다음 소유자·ADMIN에게는 영수증이 빠지고 사진·영상은 남는다', () => {
  for (const user of [
    { id: 'buyer', role: 'LANDLORD' },
    { id: 'admin', role: 'ADMIN' },
  ]) {
    assert.deepEqual(ids(toManagementLogResponse(log(), user, NOW)), ['photo', 'video'], user.role);
  }
});

test('소유 관계 정보가 없으면 영수증을 숨긴다', () => {
  const response = toManagementLogResponse(log({ ownership: { userId: undefined, endedAt: null } }), { id: 'seller', role: 'LANDLORD' }, NOW);
  assert.deepEqual(ids(response), ['photo', 'video']);
});
