import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it("viewer='web'(관리자 PC)은 사진을 흰 미리보기 팝업으로 열고 버튼은 [저장]만 둔다 (#456)", async () => {
    render(<SharedDocuments documents={photos} fetchUrl={fetchUrl} title="첨부" photoLayout="whole" viewer="web" />);
    await userEvent.click(tileOf(1));
    const dialog = await screen.findByRole('dialog', { name: 'a.jpg' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: '저장' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '새 탭에서 열기' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '원래 크기' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: '계약서 크게 보기' })).not.toBeInTheDocument();
    // 이전·다음은 둥근 바탕 없는 흰 화살표
    await waitFor(() => expect(screen.getByRole('button', { name: '다음 파일' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: '다음 파일' }).className).toContain('text-white');
    expect(screen.getByRole('button', { name: '다음 파일' }).className).not.toContain('rounded-full');
  });

  it('기본(앱)은 어두운 전체 화면 뷰어로 연다', async () => {
    render(<SharedDocuments documents={photos} fetchUrl={fetchUrl} title="첨부" />);
    await userEvent.click(tileOf(1));
    expect(await screen.findByRole('dialog', { name: '계약서 크게 보기' })).toBeInTheDocument();
  });
});
