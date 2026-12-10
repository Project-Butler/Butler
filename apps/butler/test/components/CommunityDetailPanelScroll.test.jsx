import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DetailPanel } from '../../src/landlord/web/components/CommunityLayout/DetailPanel';

describe('커뮤니티 웹 상세 패널 높이', () => {
  it('위에 붙고(sticky top-6), 화면보다 길 때만 패널 안에서 스크롤한다 — 최대 높이는 두 칸 아래 여백까지 빼서 페이지 끝에서도 머리가 보인다', () => {
    render(
      <DetailPanel label="글 상세" head={<h2>제목</h2>} onClose={() => {}}>
        <p>본문</p>
      </DetailPanel>,
    );
    const panel = screen.getByRole('complementary', { name: '글 상세' });
    expect(panel).toHaveClass('sticky', 'top-6', 'self-start', 'overflow-y-auto', 'max-h-[calc(100vh-6rem)]');
    expect(panel).not.toHaveClass('h-screen');
  });

  it('새 항목을 받는 동안(holdHeight)은 직전 패널 높이를 최소 높이로 두고, 다 받으면 푼다', () => {
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ height: 512, width: 370, top: 0, left: 0, right: 370, bottom: 512, x: 0, y: 0 });
    const heightMemo = createRef();
    const { rerender } = render(
      <DetailPanel label="글 상세" heightMemo={heightMemo} onClose={() => {}}>
        <p>앞 글</p>
      </DetailPanel>,
    );
    expect(heightMemo.current).toBe(512);
    spy.mockReturnValue({ height: 120, width: 370, top: 0, left: 0, right: 370, bottom: 120, x: 0, y: 0 });
    rerender(
      <DetailPanel label="글 상세" heightMemo={heightMemo} holdHeight onClose={() => {}}>
        <p>불러오는 중</p>
      </DetailPanel>,
    );
    const panel = screen.getByRole('complementary', { name: '글 상세' });
    expect(panel.style.minHeight).toBe('512px');
    // 받는 동안의 뼈대 높이(120)는 적지 않는다
    expect(heightMemo.current).toBe(512);
    rerender(
      <DetailPanel label="글 상세" heightMemo={heightMemo} onClose={() => {}}>
        <p>새 글</p>
      </DetailPanel>,
    );
    expect(panel.style.minHeight).toBe('');
    expect(heightMemo.current).toBe(120);
    spy.mockRestore();
  });
});
