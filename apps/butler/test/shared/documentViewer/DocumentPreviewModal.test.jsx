import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPreviewModal } from '../../../src/shared/documentViewer/DocumentPreviewModal';

const docs = [
  { id: 'p1', fileName: 'small.jpg', mimeType: 'image/jpeg', sizeBytes: 100 },
  { id: 'p2', fileName: 'contract.pdf', mimeType: 'application/pdf', sizeBytes: 100 },
  { id: 'v1', fileName: 'leak.mp4', mimeType: 'video/mp4', sizeBytes: 100 },
];
const urls = { load: vi.fn(async (id) => `https://example.test/${id}`), open: vi.fn(), save: vi.fn() };

// jsdom 창 1024×768 → 최대 칸 924 × 494
const renderModal = (startIndex = 0, props = {}) =>
  render(<DocumentPreviewModal documents={docs} startIndex={startIndex} urls={urls} onClose={() => {}} {...props} />);
const frame = () => screen.getByTestId('preview-frame');
const setSize = (element, key, width, height) => {
  Object.defineProperty(element, `${key}Width`, { configurable: true, value: width });
  Object.defineProperty(element, `${key}Height`, { configurable: true, value: height });
};

describe('DocumentPreviewModal 크기 맞춤 (#462)', () => {
  it('사진 크기를 알기 전에는 480 × 360 자리 칸, 알면 최소 폭까지 키운 사진에 칸과 팝업을 맞춘다', async () => {
    renderModal(0);
    const dialog = screen.getByRole('dialog', { name: 'small.jpg' });
    expect(dialog.style.width).toBe('532px');
    expect(frame().style.width).toBe('482px');
    expect(frame().style.height).toBe('362px');
    const img = await waitFor(() => screen.getByAltText('small.jpg'));
    expect(img.className).toContain('opacity-0');
    setSize(img, 'natural', 200, 150);
    fireEvent.load(img);
    await waitFor(() => expect(screen.getByAltText('small.jpg').style.width).toBe('480px'));
    expect(screen.getByAltText('small.jpg').style.height).toBe('360px');
    expect(screen.getByAltText('small.jpg').className).not.toContain('opacity-0');
    expect(dialog.style.width).toBe('532px');
    expect(screen.getByRole('button', { name: '원래 크기' })).toBeInTheDocument();
  });

  it('큰 사진은 최대 칸 안으로 줄이고 팝업 폭도 사진 폭만큼', async () => {
    renderModal(0, { saveOnly: true });
    const img = await waitFor(() => screen.getByAltText('small.jpg'));
    setSize(img, 'natural', 4032, 3024);
    fireEvent.load(img);
    await waitFor(() => expect(img.style.width).toBe('659px'));
    expect(img.style.height).toBe('494px');
    expect(screen.getByRole('dialog').style.width).toBe('711px');
  });

  it('동영상도 크기를 읽어 같은 규칙으로 맞춘다', async () => {
    renderModal(2);
    // 팝업은 document.body 에 그린다(portal)
    await waitFor(() => expect(document.querySelector('video')).not.toBeNull());
    const video = document.querySelector('video');
    setSize(video, 'video', 1080, 1920);
    fireEvent(video, new Event('loadedmetadata'));
    await waitFor(() => expect(video.style.height).toBe('494px'));
    expect(video.style.width).toBe('278px');
    expect(frame().style.width).toBe('482px');
  });

  it('PDF 는 지금 크기(최대 칸) 그대로', async () => {
    renderModal(1);
    await waitFor(() => expect(screen.getByTitle('contract.pdf 미리보기')).toBeInTheDocument());
    expect(screen.getByRole('dialog').style.width).toBe('');
    expect(screen.getByRole('dialog').className).toContain('max-w-5xl');
    expect(frame().className).toContain('h-[min(70vh,calc(100vh-17rem))]');
  });

  it('그리지 못한 사진은 "파일을 열지 못했어요"', async () => {
    renderModal(0);
    const img = await waitFor(() => screen.getByAltText('small.jpg'));
    fireEvent.error(img);
    expect(await screen.findByText('파일을 열지 못했어요')).toBeInTheDocument();
  });

  it('이전 · 다음은 문서함(기본)도 흰 화살표', async () => {
    renderModal(0);
    const next = screen.getByRole('button', { name: '다음 파일' });
    expect(next.className).toContain('text-white');
    expect(next.className).not.toContain('rounded-full');
  });
});

describe('DocumentPreviewModal 넘기기 (#465)', () => {
  const photos = [
    { id: 'a', fileName: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 100, documentType: 'PHOTO' },
    { id: 'b', fileName: 'b.jpg', mimeType: 'image/jpeg', sizeBytes: 100, documentType: 'PHOTO' },
  ];
  const makeUrls = () => ({ load: vi.fn(async (id) => `https://example.test/${id}`), open: vi.fn(), save: vi.fn() });

  it('감사 대상이 아닌 파일은 받아 둔 주소를 다시 쓰고(reuse), 모르면 열 때마다 새 주소(force)', async () => {
    const reuseUrls = makeUrls();
    const { unmount } = render(<DocumentPreviewModal documents={photos} urls={reuseUrls} resourceType="MANAGEMENT_LOG" onClose={() => {}} />);
    await waitFor(() => expect(reuseUrls.load).toHaveBeenCalledWith('a', expect.objectContaining({ force: false, reuse: true })));
    unmount();
    const forceUrls = makeUrls();
    render(<DocumentPreviewModal documents={photos} urls={forceUrls} onClose={() => {}} />);
    await waitFor(() => expect(forceUrls.load).toHaveBeenCalledWith('a', expect.objectContaining({ force: true, reuse: false })));
  });

  it('넘기는 동안 앞 사진과 팝업 크기를 그대로 두고, 오래 걸리면 불러오는 중을 얹고, 다 뜨면 바꾼다', async () => {
    render(<DocumentPreviewModal documents={photos} urls={makeUrls()} resourceType="TICKET" saveOnly onClose={() => {}} />);
    const first = await waitFor(() => screen.getByAltText('a.jpg'));
    setSize(first, 'natural', 800, 600);
    fireEvent.load(first);
    await waitFor(() => expect(frame().style.width).toBe('661px'));
    const dialogWidth = screen.getByRole('dialog').style.width;

    fireEvent.click(screen.getByRole('button', { name: '다음 파일' }));
    // 다음 사진(b)은 보이지 않게 불러오는 중, 앞 사진(a)은 같은 크기로 그대로
    const next = await waitFor(() => screen.getByAltText('b.jpg'));
    expect(next.className).toContain('opacity-0');
    const heldImage = document.querySelector('img[aria-hidden="true"]');
    expect(heldImage.getAttribute('src')).toBe('https://example.test/a');
    expect(frame().style.width).toBe('661px');
    expect(screen.getByRole('dialog').style.width).toBe(dialogWidth);
    expect(frame().querySelector('.animate-pulse')).toBeNull();
    expect(await screen.findByRole('status', { name: '불러오는 중' }, { timeout: 2000 })).toBeInTheDocument();

    setSize(next, 'natural', 300, 600);
    fireEvent.load(next);
    await waitFor(() => expect(next.className).not.toContain('opacity-0'));
    expect(document.querySelector('img[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByRole('status', { name: '불러오는 중' })).toBeNull();
    expect(frame().style.width).toBe('482px');
  });

  it('PDF 로 넘기면 앞 사진을 두지 않고 바로 PDF 칸', async () => {
    const mixed = [photos[0], { id: 'f', fileName: 'f.pdf', mimeType: 'application/pdf', sizeBytes: 100, documentType: 'OTHER' }];
    render(<DocumentPreviewModal documents={mixed} urls={makeUrls()} resourceType="TICKET" onClose={() => {}} />);
    const first = await waitFor(() => screen.getByAltText('a.jpg'));
    setSize(first, 'natural', 800, 600);
    fireEvent.load(first);
    await waitFor(() => expect(frame().style.width).toBe('661px'));
    fireEvent.click(screen.getByRole('button', { name: '다음 파일' }));
    await waitFor(() => expect(frame().className).toContain('w-full'));
    expect(document.querySelector('img[aria-hidden="true"]')).toBeNull();
  });

  it('다시 쓴 주소로 못 그리면 한 번만 새 주소로 다시 받고, 또 못 그리면 열지 못함', async () => {
    const retryUrls = makeUrls();
    render(<DocumentPreviewModal documents={photos} urls={retryUrls} resourceType="TICKET" saveOnly onClose={() => {}} />);
    fireEvent.error(await waitFor(() => screen.getByAltText('a.jpg')));
    await waitFor(() => expect(retryUrls.load).toHaveBeenLastCalledWith('a', expect.objectContaining({ force: true })));
    fireEvent.error(await waitFor(() => screen.getByAltText('a.jpg')));
    expect(await screen.findByText('파일을 열지 못했어요')).toBeInTheDocument();
  });
});
