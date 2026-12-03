// 공용 대화 부품(말풍선·메시지 목록·대화 목록 한 줄) — 역할 폴더를 모르고 myUserId 로만 나/상대를 가른다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessageList } from '../../../src/shared/threads/MessageList';
import { ThreadList } from '../../../src/shared/threads/ThreadList';

const api = vi.hoisted(() => ({ postDocumentDownloadUrl: vi.fn() }));
vi.mock('@butler/api-client', () => api);

afterEach(() => vi.clearAllMocks());

const ME = 'landlord-1';
const msg = (id, overrides = {}) => ({
  id,
  body: `본문 ${id}`,
  sender: { id: 'tenant-1' },
  attachments: [],
  isHidden: false,
  sentAt: '2026-11-26T05:20:00.000Z',
  ...overrides,
});

describe('MessageList · MessageBubble', () => {
  it('날짜 줄로 묶고, 내 메시지는 오른쪽(초록 accent)·상대는 왼쪽(흰 바탕), 시각은 24시간', () => {
    render(
      <MessageList
        myUserId={ME}
        messages={[msg('m1', { sentAt: '2026-11-25T09:02:00.000Z' }), msg('m2', { sender: { id: ME }, body: '확인했어요' })]}
      />,
    );
    expect(screen.getByRole('region', { name: '2026-11-25 (수)' })).toBeInTheDocument();
    const today = screen.getByRole('region', { name: '2026-11-26 (목)' });
    const mine = within(today).getByText('확인했어요').closest('li');
    expect(mine.className).toMatch(/items-end/);
    // 디자인 개편(design.md §11): 내 말풍선은 accent + 흰 글자
    expect(within(mine).getByText('확인했어요').parentElement.className).toMatch(/\bbg-accent\b.*text-white/);
    expect(within(today).getByText('14:20')).toBeInTheDocument();
    const theirs = screen.getByText('본문 m1').closest('li');
    expect(theirs.className).toMatch(/items-start/);
  });

  it('상대 말풍선은 테두리 없이 앱은 흰 면, 웹(tone="web")은 회색 면(#323)', () => {
    const { rerender } = render(<MessageList myUserId={ME} messages={[msg('m1')]} />);
    const bubble = () => screen.getByText('본문 m1').parentElement.className;
    expect(bubble()).toMatch(/\bbg-surface\b/);
    expect(bubble()).not.toMatch(/border/);
    rerender(<MessageList myUserId={ME} messages={[msg('m1')]} tone="web" />);
    expect(bubble()).toMatch(/\bbg-surface-2\b/);
  });

  it('운영자가 숨긴 메시지는 내용 대신 안내만, 첨부는 썸네일로', () => {
    const pdf = { id: 'd1', fileName: '견적서.pdf', mimeType: 'application/pdf', sizeBytes: 10 };
    render(<MessageList myUserId={ME} messages={[msg('m1', { isHidden: true, body: null }), msg('m2', { body: '', attachments: [pdf] })]} />);
    expect(screen.getByText('운영자가 숨긴 메시지입니다')).toBeInTheDocument();
    expect(screen.getByTitle('견적서.pdf')).toBeInTheDocument();
  });

  it('첨부가 1장이면 한 칸, 2장 이상이면 2칸 격자(1장에 빈 칸이 남아 말풍선이 넓어지지 않게)', () => {
    const file = (id) => ({ id, fileName: `${id}.pdf`, mimeType: 'application/pdf', sizeBytes: 10 });
    render(<MessageList myUserId={ME} messages={[msg('m1', { attachments: [file('a')] }), msg('m2', { attachments: [file('b'), file('c')] })]} />);
    const [one, two] = screen.getAllByRole('list', { name: '첨부' });
    expect(one.className).toMatch(/\bgrid-cols-1\b/);
    expect(one.className).not.toMatch(/\bgrid-cols-2\b/);
    expect(two.className).toMatch(/\bgrid-cols-2\b/);
  });

  it('메시지가 없으면 빈 대화 안내', () => {
    render(<MessageList myUserId={ME} messages={[]} />);
    expect(screen.getByText('아직 메시지가 없어요. 먼저 인사를 건네 보세요.')).toBeInTheDocument();
  });
});

// #286 수리 요청 카드(kind TICKET_EVENT)
const card = (id, status, overrides = {}) =>
  msg(id, {
    kind: 'TICKET_EVENT',
    body: `카드 본문 ${id}`,
    ticket: { id: `ticket-${id}`, title: '보일러 누수', status },
    ...overrides,
  });

describe('MessageList · TicketEventCard', () => {
  it('카드 메시지는 말풍선 대신 카드(머리글·요청 제목·지금 단계), 일반 글은 그대로 말풍선', () => {
    render(<MessageList myUserId={ME} messages={[card('c1', 'IN_PROGRESS'), msg('m1', { kind: 'TEXT', ticket: null, body: '언제 오세요?' })]} />);
    const section = screen.getByRole('region', { name: '수리 처리 중: 보일러 누수' });
    expect(within(section).getByText('보일러 누수')).toBeInTheDocument();
    expect(within(section).queryByText('카드 본문 c1')).not.toBeInTheDocument();
    const steps = within(section).getByRole('list', { name: '진행 단계' });
    expect(within(steps).getByText('처리 중').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(within(steps).getByText('요청').closest('li')).not.toHaveAttribute('aria-current');
    expect(screen.getByText('언제 오세요?').closest('li').className).toMatch(/items-start/);
  });

  it('취소된 요청은 단계 대신 "취소됨"', () => {
    render(<MessageList myUserId={ME} messages={[card('c1', 'CANCELED')]} />);
    const section = screen.getByRole('region', { name: '수리 요청 취소: 보일러 누수' });
    expect(within(section).getByText('취소됨')).toBeInTheDocument();
    expect(within(section).queryByRole('list', { name: '진행 단계' })).not.toBeInTheDocument();
  });

  it('onOpenTicket 이 있으면 [요청 상세 보기]로 요청 id를 넘기고, 없으면 버튼이 없다', async () => {
    const onOpenTicket = vi.fn();
    const { rerender } = render(<MessageList myUserId={ME} messages={[card('c1', 'OPEN')]} onOpenTicket={onOpenTicket} />);
    await userEvent.click(screen.getByRole('button', { name: '요청 상세 보기' }));
    expect(onOpenTicket).toHaveBeenCalledWith('ticket-c1');

    rerender(<MessageList myUserId={ME} messages={[card('c1', 'OPEN')]} />);
    expect(screen.queryByRole('button', { name: '요청 상세 보기' })).not.toBeInTheDocument();
  });

  it('숨긴 카드(ticket null)는 카드가 아니라 숨김 안내 말풍선', () => {
    render(<MessageList myUserId={ME} messages={[card('c1', 'OPEN', { isHidden: true, body: null, ticket: null })]} />);
    expect(screen.getByText('운영자가 숨긴 메시지입니다')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /수리 요청/ })).not.toBeInTheDocument();
  });
});

const thread = (overrides = {}) => ({
  id: 't1',
  title: '101동 1001호 · 싱크대 누수',
  participants: [
    { id: ME, name: '김주인', role: 'LANDLORD' },
    { id: 'tenant-1', name: '이세입', role: 'TENANT' },
  ],
  lastMessage: msg('m1', { body: '네 괜찮아요!' }),
  unreadCount: 0,
  isReadOnly: false,
  createdAt: '2026-11-20T00:00:00.000Z',
  ...overrides,
});
const NOW = new Date('2026-11-26T06:00:00.000Z');

describe('ThreadList · ThreadListItem', () => {
  it('한 줄에 상대 이름 · 제목, 마지막 메시지, 시각, 안 읽은 수를 보이고 누르면 onOpen', async () => {
    const onOpen = vi.fn();
    render(<ThreadList threads={[thread({ unreadCount: 2 })]} myUserId={ME} onOpen={onOpen} now={NOW} />);
    // 버튼 이름 = 보이는 글 전체(미리보기·시각 포함) + 스크린리더용 안 읽은 수
    const row = screen.getByRole('button', { name: /^이세입 · 101동 1001호 · 싱크대 누수.*14:20.*네 괜찮아요!.*안 읽은 메시지 2개$/ });
    expect(within(row).getByText('네 괜찮아요!')).toBeInTheDocument();
    expect(within(row).getByText('14:20')).toBeInTheDocument();
    expect(within(row).getByText('2')).toBeInTheDocument();
    await userEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });

  it('읽기 전용이면 "지난 대화" 칩, 안 읽은 게 없으면 숫자 없음', () => {
    render(<ThreadList threads={[thread({ id: 'old', isReadOnly: true, title: '1108동 502호 계약' })]} myUserId={ME} onOpen={() => {}} now={NOW} />);
    const row = screen.getByRole('button', { name: /^이세입 · 1108동 502호 계약.*지난 대화/ });
    expect(within(row).getByText('지난 대화')).toBeInTheDocument();
    expect(within(row).queryByText(/^\d+$/)).not.toBeInTheDocument();
    expect(within(row).queryByText(/안 읽은 메시지/)).not.toBeInTheDocument();
  });

  it('임차인이 보면 상대는 임대인(역할을 따지지 않고 나 아닌 참여자)', () => {
    render(<ThreadList threads={[thread()]} myUserId="tenant-1" onOpen={() => {}} now={NOW} />);
    expect(screen.getByRole('button', { name: /^김주인 · / })).toBeInTheDocument();
    expect(screen.getByText('나: 네 괜찮아요!')).toBeInTheDocument();
  });

  it('대화가 없으면 화면이 준 문구', () => {
    render(<ThreadList threads={[]} myUserId={ME} onOpen={() => {}} emptyText="아직 대화가 없어요. 호실 상세에서 시작할 수 있어요." />);
    expect(screen.getByText('아직 대화가 없어요. 호실 상세에서 시작할 수 있어요.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '대화 목록' })).not.toBeInTheDocument();
  });
});
