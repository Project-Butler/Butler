import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppCard } from '../../src/landlord/app/components/CommunityApp/AppCard';
import { AppChipGroup } from '../../src/landlord/app/components/CommunityApp/AppControls';
import { AppNewsRow, AppPollRow } from '../../src/landlord/app/components/CommunityApp/AppListRows';
import { SectionChips } from '../../src/landlord/app/components/CommunityApp/CommunityAppHeader';

// 12/2 디자인 개편(앱 C안, #336) — 커뮤니티 앱 부품의 모양 규칙(.claude/design.md §5 · §7-2 · §7-8 · §8, docs/design/design.md §6-4)
// 앱 머리(상단 바 로고 + 흰 요약 카드)는 test/landlord/AppCommunity.test.jsx 첫 테스트가 본다

describe('앱 카드 — 회색 바탕 위 흰 카드', () => {
  it('모서리 20 · 테두리 없음, 머리 제목 18/700, 오른쪽 "모두 보기"(웹과 같은 문구 · 이름)', () => {
    render(
      <AppCard title="시세" scope="파크리오 · 매매" onMore={vi.fn()}>
        <p>내용</p>
      </AppCard>,
    );
    const card = screen.getByRole('region', { name: '시세' });
    expect(card).toHaveClass('rounded-panel', 'bg-surface');
    expect(card.className).not.toMatch(/(^|\s)border(\s|$)|border-line/);
    expect(screen.getByRole('heading', { name: '시세' })).toHaveClass('text-section', 'font-bold');
    expect(screen.getByRole('button', { name: '시세 모두 보기' })).toHaveTextContent('모두 보기');
  });
});

describe('앱 칩 — 테두리 없는 알약, 선택은 초록 면 + 흰 글자, 보이는 32 · 누르는 44, 넘치면 가로 스크롤', () => {
  it('칩 줄(게시판 분류 · 투표 범위 · 면적대)은 줄바꿈 없이 한 줄 가로 스크롤', () => {
    const options = [{ value: 'ALL', label: '전체' }, { value: 'FREE', label: '자유' }];
    render(<AppChipGroup label="게시판 분류" options={options} value="ALL" onChange={vi.fn()} />);
    const group = screen.getByRole('radiogroup', { name: '게시판 분류' });
    expect(group).toHaveClass('overflow-x-auto');
    expect(group).not.toHaveClass('flex-wrap');
    const checked = within(group).getByRole('radio', { checked: true });
    expect(checked).toHaveClass('min-h-11');
    expect(checked.firstElementChild).toHaveClass('h-8', 'rounded-full', 'bg-accent', 'text-white');
    expect(checked.firstElementChild.className).not.toMatch(/border|accent-soft/);
    expect(within(group).getByRole('radio', { name: '자유' }).firstElementChild).toHaveClass('bg-surface', 'text-ink-2');
  });

  it('섹션 칩 줄(탭 대신)도 같은 칩 — 지금 화면 칩이 초록 면', () => {
    render(
      <MemoryRouter>
        <SectionChips activeSection="market" top={56} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: '커뮤니티 메뉴' });
    const current = within(nav).getByRole('button', { name: '시세' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current.firstElementChild).toHaveClass('bg-accent', 'text-white');
    expect(within(nav).getByRole('button', { name: '뉴스' }).firstElementChild).toHaveClass('bg-surface');
    expect(nav.className).not.toMatch(/border|z-\[/);
  });
});

describe('앱 목록 줄 — 색 칩 대신 글자 · 점 + 글자(웹 투표 카드 · 뉴스 줄과 같은 부품)', () => {
  it('투표 줄: 범위 글자 · D-day 글자 · ● 참여함', () => {
    const poll = { id: 'p-1', scope: 'REGION', title: '주차 규칙', closesAt: new Date(Date.now() + 10 * 86400000).toISOString(), isClosed: false, voteCount: 4, hasVoted: true };
    render(
      <ul>
        <AppPollRow poll={poll} dongName="잠실동" onOpen={vi.fn()} />
      </ul>,
    );
    const row = screen.getByRole('button', { name: /주차 규칙/ });
    expect(within(row).getByText('잠실동')).not.toHaveClass('rounded-chip');
    expect(within(row).getByText(/^D-/)).not.toHaveClass('rounded-full');
    expect(within(row).getByText('참여함')).not.toHaveClass('rounded-full');
    expect(within(row).getByText('참여함').querySelector('i')).toHaveClass('bg-ok');
    expect(within(row).getByText('주차 규칙')).toHaveClass('text-card-sm', 'font-medium');
  });

  it('뉴스 줄의 "우리 단지"는 칩이 아니라 점 + 글자', () => {
    const item = { id: 'n-1', title: '잠실 기사', url: 'https://news.example/1', publisher: '한빛일보', publishedAt: '2026-11-04T01:00:00.000Z' };
    render(
      <ul>
        <AppNewsRow item={item} isComplex />
      </ul>,
    );
    const mark = screen.getByText('우리 단지');
    expect(mark).not.toHaveClass('rounded-chip');
    expect(mark.className).not.toMatch(/accent-soft/);
    expect(mark.querySelector('i')).toHaveClass('bg-accent');
  });
});
