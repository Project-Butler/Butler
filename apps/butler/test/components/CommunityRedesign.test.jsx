import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuildingSwitcherRow } from '../../src/landlord/web/components/CommunityBuildingSwitcher/BuildingSwitcher';
import { CommunityCard } from '../../src/landlord/web/components/CommunityLayout/CommunityCard';
import { MarketSource } from '../../src/landlord/web/components/CommunityMarket/MarketSource';
import { CommunitySurfaceProvider } from '../../src/landlord/web/components/CommunityLayout/CommunitySurface';
import { VerificationBadge } from '../../src/landlord/web/components/CommunityLayout/VerificationBadge';
import { StatusDot } from '../../src/landlord/web/components/CommunityLayout/StatusDot';
import { DdayText } from '../../src/landlord/web/components/CommunityPoll/DdayBadge';
import { scopeLabel } from '../../src/landlord/web/components/CommunityPoll/ScopeChip';

// 커뮤니티 웹 · 앱이 같이 쓰는 조각의 모양 규칙

describe('인증 칩', () => {
  it('인증 완료는 남색(seal) + 체크 아이콘 — 초록이 아니다', () => {
    render(<VerificationBadge />);
    const badge = screen.getByText('인증 완료');
    expect(badge).toHaveClass('bg-seal-soft', 'text-seal-ink');
    expect(badge).not.toHaveClass('bg-ok-soft');
    expect(badge.querySelector('svg')).not.toBeNull();
  });

  it('미인증(UNVERIFIED)은 "미인증" 점선 회색, 인증 만료(EXPIRED)는 주황', () => {
    const { rerender } = render(<VerificationBadge blockedReason="UNVERIFIED" />);
    expect(screen.getByText('미인증')).toHaveClass('border-dashed', 'border-dash');
    expect(screen.queryByText('인증 전')).not.toBeInTheDocument();
    rerender(<VerificationBadge blockedReason="EXPIRED" />);
    expect(screen.getByText('인증 만료')).toHaveClass('bg-warn-soft', 'text-warn-ink');
  });
});

describe('커뮤니티 카드(테두리 없음)', () => {
  it('웹은 회색 카드(surface-2, 모서리 16), 앱은 흰 카드(surface, 모서리 20) — 둘 다 테두리 없음', () => {
    const { rerender } = render(<CommunityCard>웹</CommunityCard>);
    expect(screen.getByText('웹')).toHaveClass('rounded-card', 'bg-surface-2');
    expect(screen.getByText('웹').className).not.toMatch(/(^|\s)border(\s|$)/);
    rerender(
      <CommunitySurfaceProvider isApp>
        <CommunityCard>앱</CommunityCard>
      </CommunitySurfaceProvider>,
    );
    expect(screen.getByText('앱')).toHaveClass('rounded-panel', 'bg-surface');
  });
});

describe('투표 줄 조각 — 목록 안이라 색 칩 대신 글자 · 점 + 글자(웹 투표 표 · 브리핑 최근 투표 · 앱 투표 줄)', () => {
  it('범위는 글자, 참여함은 점 + 글자, D-day 는 칩이 아닌 글자 — 마감 3일 이내는 임박 글자(warn-ink)', () => {
    render(
      <p>
        <span>{scopeLabel('COMPLEX', '잠실동')}</span>
        <StatusDot tone="ok">참여함</StatusDot>
        <DdayText closesAt={new Date(Date.now() + 2 * 86400000).toISOString()} isClosed={false} />
      </p>,
    );
    expect(screen.getByText('우리 단지')).not.toHaveClass('rounded-chip');
    expect(screen.getByText('참여함')).not.toHaveClass('rounded-full');
    expect(screen.getByText('참여함').querySelector('i')).toHaveClass('bg-ok');
    const dday = screen.getByText(/^D-/);
    expect(dday).toHaveClass('text-warn-ink', 'font-num', 'tabular-nums');
    expect(dday).not.toHaveClass('rounded-full');
  });

  it('미참여는 흐린 글자, 마감은 "마감" 글자', () => {
    render(
      <p>
        <StatusDot tone="muted">미참여</StatusDot>
        <DdayText closesAt="2026-01-01T00:00:00.000Z" isClosed />
      </p>,
    );
    expect(screen.getByText('미참여')).toHaveClass('text-ink-3');
    expect(screen.getByText('마감')).toHaveClass('text-ink-3');
  });
});

describe('건물 바꾸기 줄', () => {
  it('고른 줄은 회색 면 + 진한 글자(공용 PropertySwitcher 와 같다) — 초록 면이 아니다', () => {
    const building = { complexId: 'c-1', name: '잠실한빛아파트', unitCount: 2, regionName: '서울 송파구 잠실동', memberCount: 8 };
    render(<BuildingSwitcherRow building={building} isActive onPick={vi.fn()} />);
    const row = screen.getByRole('menuitemradio', { name: /잠실한빛아파트/ });
    expect(row).toHaveClass('bg-surface-2', 'text-ink');
    expect(row).not.toHaveClass('bg-accent-soft');
  });
});

describe('웹 · 앱이 같이 쓰는 조각의 날짜 · 구분', () => {
  it('출처 줄: 웹은 간격, 앱은 " · " 로 잇고 날짜는 둘 다 슬래시', () => {
    const { container, rerender } = render(<MarketSource source="국토교통부 실거래가" asOf="2026-11-17" />);
    expect(container.querySelector('p')).toHaveTextContent(/^출처: 국토교통부 실거래가 기준 2026\/11\/17$/);
    expect(container.querySelector('p').textContent).not.toContain('·');
    rerender(
      <CommunitySurfaceProvider isApp>
        <MarketSource source="국토교통부 실거래가" asOf="2026-11-17" />
      </CommunitySurfaceProvider>,
    );
    expect(container.querySelector('p')).toHaveTextContent(/^출처: 국토교통부 실거래가 · 기준 2026\/11\/17$/);
  });
});
