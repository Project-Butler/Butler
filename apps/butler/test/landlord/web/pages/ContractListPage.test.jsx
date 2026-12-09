// PC 계약 목록: 법적 효력 안내 자리(#426).
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const page = (items) => ({ items, meta: { total: items.length, page: 1, size: 20, hasNext: false } });
vi.mock('../../../../src/landlord/web/hooks/useGetContractList', () => ({
  useGetContractList: () => ({ data: page([]), error: null, isLoading: false, refetch: vi.fn() }),
}));
vi.mock('../../../../src/landlord/web/hooks/useGetPropertyList', () => ({
  useGetPropertyList: () => ({ data: page([]), error: null, isLoading: false }),
}));

import { ContractListPage } from '../../../../src/landlord/web/pages/ContractListPage';

describe('PC 계약 목록 (#426)', () => {
  it('법적 효력 안내는 목록 아래가 아니라 화면 맨 아래 왼쪽(글자 폭만큼)에 한 번만 둔다', () => {
    render(<ContractListPage onNavigate={vi.fn()} onUnauthorized={vi.fn()} />);
    const notice = screen.getByText('관리용 기록이며 법적 효력이 없어요.');
    expect(notice).toHaveClass('mt-auto', 'self-start');
    expect(notice.parentElement).toHaveClass('contracts-page', 'flex-col', 'min-h-full');
    expect(screen.getAllByText(/법적 효력이 없어요/)).toHaveLength(1);
    expect(screen.getByRole('region', { name: '계약 목록' })).not.toHaveTextContent('법적 효력');
  });

  it('목록 아래 "줄을 누르면 …" 안내는 두지 않는다(#426)', () => {
    render(<ContractListPage onNavigate={vi.fn()} onUnauthorized={vi.fn()} />);
    expect(screen.queryByText(/줄을 누르면/)).toBeNull();
  });
});
