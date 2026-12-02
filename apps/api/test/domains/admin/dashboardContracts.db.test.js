// 관리자 대시보드 진행 중 계약 수(실제 로컬 Postgres). RUN_DB_TESTS=1일 때만 돈다(testSupport/dbTest.js).
// 전체 개수라 다른 데이터가 있어도 되게, 계약을 만들기 전후의 차이로 본다.
import { createDbFixture, dbTestSkip } from '../../helpers/dbTest.js';
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { getDashboardCounts } from '../../../src/domains/admin/service.js';
import { prisma } from '../../../src/platform/prismaClient.js';

const contractRow = (ownershipId) => ({
  ownershipId,
  leaseType: 'MONTHLY',
  deposit: 50000000n,
  monthlyRent: 800000n,
  startDate: new Date('2020-01-01T00:00:00Z'),
  endDate: new Date('2099-12-31T00:00:00Z'),
  tenantName: '이임차',
  tenantPhone: '01098765432',
});

describe('관리자 대시보드 진행 중 계약 수', { skip: dbTestSkip }, () => {
  const fixture = createDbFixture();
  after(() => fixture.cleanup());

  const createOwnership = async (user, unitNo, data = {}) => {
    const complex = await fixture.createComplex();
    const property = await prisma.property.create({ data: { complexId: complex.id, buildingNo: '101', unitNo } });
    return prisma.ownership.create({ data: { propertyId: property.id, userId: user.id, ...data } });
  };

  test('매도로 소유가 끝난 호실의 진행 중 계약은 진행 중 수에서 빼고, 전체 수에는 남긴다', async () => {
    const before = (await getDashboardCounts()).contracts;
    const user = await fixture.createUser();
    const owned = await createOwnership(user, '3001');
    const sold = await createOwnership(user, '3002', { endedAt: new Date(), endReason: 'SOLD' });
    await prisma.contract.create({ data: contractRow(owned.id) });
    await prisma.contract.create({ data: contractRow(sold.id) });

    const after = (await getDashboardCounts()).contracts;
    assert.equal(after.total - before.total, 2);
    assert.equal(after.active - before.active, 1);
  });
});
