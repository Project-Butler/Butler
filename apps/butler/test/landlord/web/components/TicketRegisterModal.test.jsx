// 요청 등록 팝업: 생긴 날(G5).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  postTicket: vi.fn(),
  getUploadRules: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
}));

import { postTicket } from '@butler/api-client';
import { TicketRegisterModal } from '../../../../src/landlord/web/components/TicketRegisterModal/TicketRegisterModal';
import { todayDateInputValue } from '../../../../src/shared/ticketDates';

const HOME = { id: 'p1', displayName: '101동 1203호' };

const fill = async () => {
  await userEvent.type(screen.getByLabelText(/제목/), '욕실 실리콘 교체');
  await userEvent.type(screen.getByLabelText(/내용/), '곰팡이');
};

beforeEach(() => {
  vi.mocked(postTicket).mockReset().mockResolvedValue({ id: 't9' });
});

describe('TicketRegisterModal 생긴 날', () => {
  it('기본은 오늘이고 occurredOn 으로 보낸다', async () => {
    render(<TicketRegisterModal properties={[HOME]} onClose={vi.fn()} onCreated={vi.fn()} />);
    expect(screen.getByLabelText('생긴 날')).toHaveValue(todayDateInputValue());
    await fill();
    await userEvent.click(screen.getByRole('button', { name: '요청 등록' }));
    expect(postTicket).toHaveBeenCalledWith(expect.objectContaining({ occurredOn: todayDateInputValue() }));
  });

  it('고른 날짜(과거)를 보낸다', async () => {
    render(<TicketRegisterModal properties={[HOME]} onClose={vi.fn()} onCreated={vi.fn()} />);
    const date = screen.getByLabelText('생긴 날');
    await userEvent.clear(date);
    await userEvent.type(date, '2026-11-01');
    await fill();
    await userEvent.click(screen.getByRole('button', { name: '요청 등록' }));
    expect(postTicket).toHaveBeenCalledWith(expect.objectContaining({ occurredOn: '2026-11-01' }));
  });
});
