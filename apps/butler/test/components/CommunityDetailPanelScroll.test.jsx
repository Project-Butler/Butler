import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailPanel } from '../../src/landlord/web/components/CommunityLayout/DetailPanel';

describe('커뮤니티 웹 상세 패널 높이', () => {
  it('위에 붙고(sticky top-6), 화면보다 길 때만 패널 안에서 스크롤한다', () => {
    render(
      <DetailPanel label="글 상세" head={<h2>제목</h2>} onClose={() => {}}>
        <p>본문</p>
      </DetailPanel>,
    );
    const panel = screen.getByRole('complementary', { name: '글 상세' });
    expect(panel).toHaveClass('sticky', 'top-6', 'self-start', 'overflow-y-auto', 'max-h-[calc(100vh-3rem)]');
    expect(panel).not.toHaveClass('h-screen');
  });
});
