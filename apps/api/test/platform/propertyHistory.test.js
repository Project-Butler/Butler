// appendPropertyHistory 첨부: 개수 한도(422)와 uploader 확인. DB 없이 client를 흉내 낸다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_LOG_ATTACHMENTS } from '../../src/domains/documents/fileRules.js';
import { appendPropertyHistory } from '../../src/platform/propertyHistory.js';

const BASE = { propertyId: 'p', ownershipId: 'o', type: 'TICKET_SUMMARY', title: '수리 완료', occurredOn: '2026-12-01', source: { feature: 'platform' } };
const ids = (count) => Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);

const fakeClient = () => {
  const calls = { logs: 0, documents: 0 };
  return {
    calls,
    ownership: { findUnique: async () => ({}) },
    propertyLog: { create: async () => ({ id: 'log-1', ...(calls.logs += 1, {}) }) },
    document: {
      findMany: async ({ where }) => ids(11).filter((id) => where.id.in.includes(id)).map((id) => ({ id, mimeType: 'image/jpeg', sizeBytes: 1n })),
      updateMany: async ({ where, data }) => {
        calls.documents += 1;
        calls.attached = { resourceType: data.resourceType, resourceId: data.resourceId };
        return { count: where.id.in.length };
      },
    },
  };
};

test('첨부가 한도를 넘으면 기록을 만들기 전에 422 ATTACHMENT_LIMIT_EXCEEDED', async () => {
  const client = fakeClient();
  await assert.rejects(
    appendPropertyHistory({ ...BASE, client, attachmentDocumentIds: ids(MAX_LOG_ATTACHMENTS + 1), uploader: { id: 'u' } }),
    (error) => error.code === 'ATTACHMENT_LIMIT_EXCEEDED' && error.httpStatus === 422,
  );
  assert.equal(client.calls.logs, 0);
});

test('첨부가 없으면 문서를 건드리지 않는다(기존 호출자)', async () => {
  const client = fakeClient();
  const log = await appendPropertyHistory({ ...BASE, client });
  assert.equal(log.id, 'log-1');
  assert.equal(client.calls.documents, 0);
});

test('첨부는 만든 기록(MANAGEMENT_LOG)에 붙는다', async () => {
  const client = fakeClient();
  await appendPropertyHistory({ ...BASE, client, attachmentDocumentIds: ids(2), uploader: { id: 'u' } });
  assert.deepEqual(client.calls.attached, { resourceType: 'MANAGEMENT_LOG', resourceId: 'log-1' });
});

test('uploader 없이 첨부를 넘기면 TypeError', async () => {
  await assert.rejects(appendPropertyHistory({ ...BASE, client: fakeClient(), attachmentDocumentIds: ids(1) }), TypeError);
});
