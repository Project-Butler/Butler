// 매도 등으로 소유가 끝난 계약의 관리자 표시(#374). 서버 status는 날짜 기준이라 '진행 중'으로 와도 '매도로 종료'와 안내로 보여 주고 D-day를 뺀다.
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getContract: vi.fn(), getAdminUser: vi.fn() }));
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { ContractDetailPage } from '../../src/admin/pages/ContractDetailPage';
import { UserDetailPage } from '../../src/admin/pages/UserDetailPage';
import { getAdminContractBadge, getAdminEndedNotice } from '../../src/admin/utils/contractStatus';

const handlers = () => ({ onNavigate: vi.fn(), onUnauthorized: vi.fn(), currentUser: { id: 'admin-1', role: 'ADMIN' } });
const renderAt = (Page, path, url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={path} element={<Page {...handlers()} />} />
      </Routes>
    </MemoryRouter>,
  );

const contract = (overrides = {}) => ({
  id: 'c1',
  property: { displayName: '테스트 단지 101동 1203호' },
  leaseType: 'MONTHLY',
  deposit: '50000000',
  monthlyRent: '800000',
  startDate: '2026-04-01',
  endDate: '2028-03-31',
  status: 'ACTIVE',
  daysUntilEnd: 484,
  endReason: null,
  landlord: { id: 'u1', name: '김임대' },
  landlordVerified: true,
  tenant: { name: '이임차', phone: '01000000000', userId: null },
  terminatedOn: null,
  previousContractId: null,
  createdAt: '2026-03-01T00:00:00.000Z',
  updatedAt: '2026-03-01T00:00:00.000Z',
  ...overrides,
});

describe('관리자 계약 상태 표시', () => {
  it('소유가 끝난 시작 전·진행 중 계약만 종료 사유로 바꾼다', () => {
    expect(getAdminContractBadge(contract({ endReason: 'SOLD' })).label).toBe('매도로 종료');
    expect(getAdminContractBadge(contract({ status: 'UPCOMING', endReason: 'SUPERSEDED' })).label).toBe('소유자 변경으로 종료');
    expect(getAdminContractBadge(contract({ endReason: 'ADMIN_ENDED' })).label).toBe('소유 종료');
    expect(getAdminContractBadge(contract()).label).toBe('진행 중');
    // 이미 만료·해지된 계약은 소유가 끝나도 원래 상태 그대로
    expect(getAdminContractBadge(contract({ status: 'EXPIRED', endReason: 'SOLD' })).label).toBe('만료');
    expect(getAdminEndedNotice(contract({ status: 'TERMINATED', endReason: 'SOLD' }))).toBeNull();
  });
});

describe('관리자 계약 상세', () => {
  beforeEach(() => vi.resetAllMocks());

  it('매도로 끝난 계약: 매도로 종료 · 안내 한 줄 · D-day 없음', async () => {
    api.getContract.mockResolvedValue(contract({ endReason: 'SOLD' }));
    renderAt(ContractDetailPage, '/contracts/:contractId', '/contracts/c1');
    expect(await screen.findByText('매도로 종료')).toBeInTheDocument();
    expect(screen.queryByText('진행 중')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('임대인이 호실을 매도해 소유가 끝난 계약이에요. 기록으로만 남아 있어요.');
    expect(screen.queryByText('D-484')).not.toBeInTheDocument();
  });

  it('진행 중 계약은 그대로: 진행 중 · D-day · 안내 없음', async () => {
    api.getContract.mockResolvedValue(contract());
    renderAt(ContractDetailPage, '/contracts/:contractId', '/contracts/c1');
    expect(await screen.findByText('진행 중')).toBeInTheDocument();
    expect(screen.getByText('D-484')).toBeInTheDocument();
    expect(screen.queryByText(/기록으로만 남아 있어요/)).not.toBeInTheDocument();
  });
});

describe('관리자 회원 상세 계약 목록', () => {
  beforeEach(() => vi.resetAllMocks());

  it('매도로 끝난 소유 관계의 진행 중 계약은 매도로 종료로 보인다', async () => {
    const ownership = (id, endReason, unitNo) => ({
      id,
      propertyId: `p-${id}`,
      complexId: 'cx1',
      displayName: `테스트 단지 101동 ${unitNo}호`,
      verificationStatus: 'VERIFIED',
      isActive: !endReason,
      startedAt: '2026-01-01T00:00:00.000Z',
      endedAt: endReason ? '2026-11-01T00:00:00.000Z' : null,
      endReason,
      contracts: [{ id: `c-${id}`, status: 'ACTIVE', startDate: '2026-04-01', endDate: '2028-03-31' }],
    });
    api.getAdminUser.mockResolvedValue({
      id: 'u1',
      name: '김임대',
      email: 'landlord@example.com',
      role: 'LANDLORD',
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00.000Z',
      ownerships: [ownership('o1', null, '1201'), ownership('o2', 'SOLD', '1203')],
    });
    renderAt(UserDetailPage, '/users/:userId', '/users/u1');
    expect(await screen.findByText('매도로 종료')).toBeInTheDocument();
    expect(screen.getByText('진행 중')).toBeInTheDocument();
  });
});
