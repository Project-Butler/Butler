import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SharedDocuments } from '../../../src/shared/documentViewer/SharedDocuments';

const photos = [
  { id: 'p1', fileName: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 100 },
  { id: 'p2', fileName: 'b.png', mimeType: 'image/png', sizeBytes: 100 },
];
const fetchUrl = vi.fn(async (id) => ({ url: `https://example.test/${id}`, expiresAt: null }));

const tileOf = (number) => screen.getByRole('button', { name: `사진 ${number} 크게 보기` });

describe('SharedDocuments 사진 칸 (#414)', () => {
  it('기본(앱)은 3칸 격자에 칸을 채운다', async () => {
    const { container } = render(<SharedDocuments documents={photos} fetchUrl={fetchUrl} title="첨부" />);
    expect(tileOf(1).parentElement.className).toContain('grid-cols-3');
    expect(tileOf(1).className).toContain('h-[72px]');
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(2));
    expect(container.querySelector('img').className).toContain('object-cover');
  });

  it("photoLayout='whole'(관리자)은 128 정사각 칸을 줄 바꿈하며 놓고 사진 전체를 보인다", async () => {
    const { container } = render(<SharedDocuments documents={photos} fetchUrl={fetchUrl} title="첨부" photoLayout="whole" />);
    expect(tileOf(1).parentElement.className).toContain('flex-wrap');
    expect(tileOf(1).parentElement.className).not.toContain('grid-cols-3');
    expect(tileOf(2).className).toContain('h-32 w-32');
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(2));
    expect(container.querySelector('img').className).toContain('object-contain');
  });
});
