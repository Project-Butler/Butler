// 수리 요청에서 [대화하기]로 열 대화방(shared/threads/ticketCard) — #303
import { describe, expect, it } from 'vitest';
import { getTicketThreadContext } from '../../../src/shared/threads/ticketCard';

describe('getTicketThreadContext', () => {
  it('계약이 있는 요청은 그 계약 대화방(임대인-임차인 대화방은 계약마다 하나)', () => {
    expect(getTicketThreadContext({ id: 'k1', contractId: 'c1' })).toEqual({ contextType: 'CONTRACT', contextId: 'c1' });
  });

  it('계약이 없는 요청은 지금처럼 그 요청 대화방', () => {
    expect(getTicketThreadContext({ id: 'k1', contractId: null })).toEqual({ contextType: 'TICKET', contextId: 'k1' });
    expect(getTicketThreadContext({ id: 'k1' })).toEqual({ contextType: 'TICKET', contextId: 'k1' });
  });
});
