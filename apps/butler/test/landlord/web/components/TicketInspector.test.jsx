// 요청 상세 패널: 완료일(서버 completedOn)·생긴 날·취소일.
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getTicket: vi.fn(),
  patchTicket: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
}));

import { getTicket } from '@butler/api-client';
import { TicketInspector } from '../../../../src/landlord/web/components/TicketInspector/TicketInspector';

const ticket = (overrides) => ({
  id: 't1',
  propertyId: 'p1',
  property: { displayName: '101동 1203호' },
  category: 'REPAIR',
  room: 'KITCHEN',
  title: '싱크대 아래 물이 새요',
  description: '물이 새요',
  status: 'DONE',
  cost: null,
  requester: { role: 'LANDLORD' },
  historyLogId: 'log-1',
  attachments: [],
  occurredOn: '2026-11-20',
  completedOn: '2026-12-01',
  closedAt: '2026-12-02T01:00:00Z',
  createdAt: '2026-11-24T13:46:00Z',
  ...overrides,
});

const renderInspector = () => render(<TicketInspector ticketId="t1" onNavigate={vi.fn()} onComplete={vi.fn()} />);

beforeEach(() => vi.mocked(getTicket).mockReset());

describe('TicketInspector 날짜', () => {
  it('완료일은 서버 completedOn(closedAt 아님), 생긴 날을 보여 주고 하우스 로그로 갈 수 있다', async () => {
    vi.mocked(getTicket).mockResolvedValue(ticket());
    renderInspector();
    expect((await screen.findByText('완료일')).nextElementSibling).toHaveTextContent('2026-12-01');
    expect(screen.getByText('생긴 날').nextElementSibling).toHaveTextContent('2026-11-20');
    expect(screen.getByRole('button', { name: /하우스 로그에 남은 기록 보기/ })).toBeInTheDocument();
  });

  it('취소한 요청은 취소일(closedAt)만 보인다', async () => {
    vi.mocked(getTicket).mockResolvedValue(ticket({ status: 'CANCELED', completedOn: null, historyLogId: null, occurredOn: null }));
    renderInspector();
    expect((await screen.findByText('취소일')).nextElementSibling).toHaveTextContent('2026-12-02');
    expect(screen.queryByText('완료일')).not.toBeInTheDocument();
    expect(screen.queryByText('생긴 날')).not.toBeInTheDocument();
  });
});
