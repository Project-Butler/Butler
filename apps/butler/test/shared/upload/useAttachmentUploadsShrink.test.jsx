// 공용 첨부 업로드 훅의 사진 줄이기(#280): 줄인 크기·형식으로 세션을 열고, 줄이는 중에 빼면 세션을 만들지 않는다.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getUploadRules: vi.fn(),
  postUploadSession: vi.fn(),
  putUploadContent: vi.fn(),
  postDocument: vi.fn(),
  deleteDocument: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const shrink = vi.hoisted(() => ({ shrinkImage: vi.fn(), canShrinkImages: vi.fn(() => true) }));
vi.mock('../../../src/shared/upload/imageShrink', async (importOriginal) => ({ ...(await importOriginal()), ...shrink }));

const { useAttachmentUploads } = await import('../../../src/shared/upload/useAttachmentUploads');

const MB = 1024 * 1024;
let latest;
const Probe = ({ options }) => {
  const uploads = useAttachmentUploads([], options);
  latest = uploads;
  return <input type="file" multiple aria-label="파일" onChange={(event) => uploads.addFiles(event.target.files)} />;
};

// File 크기는 실제 바이트 수라, 큰 파일은 size만 바꾼 객체로 흉내 낸다.
const bigFile = (name, type, size) => Object.defineProperty(new File(['x'], name, { type }), 'size', { value: size });

beforeEach(() => {
  let seq = 0;
  URL.createObjectURL = vi.fn(() => {
    seq += 1;
    return `blob:preview-${seq}`;
  });
  URL.revokeObjectURL = vi.fn();
  api.getUploadRules.mockRejectedValue(new Error('규칙 없음'));
  api.postUploadSession.mockResolvedValue({ id: 'session-1', uploadUrl: 'http://api/upload', method: 'PUT', headers: {} });
  api.putUploadContent.mockResolvedValue(undefined);
  api.postDocument.mockResolvedValue({ id: 'doc-1' });
  shrink.canShrinkImages.mockReturnValue(true);
});

afterEach(() => {
  vi.clearAllMocks();
  latest = undefined;
});

describe('useAttachmentUploads 사진 줄이기', () => {
  it('imagePolicy photo: 30MB PNG를 줄여 세션에 줄인 이름·크기·형식을 보내고, 미리보기도 줄인 파일로', async () => {
    const shrunk = new File([new Uint8Array(2048)], 'shot.jpg', { type: 'image/jpeg' });
    shrink.shrinkImage.mockResolvedValue(shrunk);
    render(<Probe options={{ imagePolicy: 'photo' }} />);
    await userEvent.upload(screen.getByLabelText('파일'), [bigFile('shot.png', 'image/png', 30 * MB)]);

    await waitFor(() => expect(latest.documentIds).toEqual(['doc-1']));
    expect(shrink.shrinkImage).toHaveBeenCalledWith(expect.anything(), 'photo', expect.objectContaining({ isCancelled: expect.any(Function) }));
    expect(api.postUploadSession).toHaveBeenCalledWith({ fileName: 'shot.jpg', mimeType: 'image/jpeg', sizeBytes: 2048, documentType: 'PHOTO' });
    expect(api.putUploadContent).toHaveBeenCalledWith(expect.anything(), shrunk, expect.anything());
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalledWith(shrunk);
    expect(latest.items[0]).toMatchObject({ fileName: 'shot.jpg', sizeBytes: 2048, mimeType: 'image/jpeg', previewUrl: 'blob:preview-1' });
  });

  it('기본(original)은 줄이지 않는다 — 다른 담당자 화면은 지금과 같다', async () => {
    render(<Probe options={{}} />);
    await userEvent.upload(screen.getByLabelText('파일'), [new File(['jpeg'], 'a.jpg', { type: 'image/jpeg' })]);
    await waitFor(() => expect(latest.documentIds).toEqual(['doc-1']));
    expect(shrink.shrinkImage).not.toHaveBeenCalled();
  });

  it('줄인 뒤에도 한도를 넘으면 그 항목만 오류, 세션을 열지 않는다', async () => {
    shrink.shrinkImage.mockImplementation(async (file) => file);
    render(<Probe options={{ imagePolicy: 'photo' }} />);
    await userEvent.upload(screen.getByLabelText('파일'), [bigFile('big.jpg', 'image/jpeg', 30 * MB)]);
    await waitFor(() => expect(latest.hasFailed).toBe(true));
    expect(latest.items[0].error).toBe('big.jpg: 한 파일은 20MB까지 올릴 수 있어요.');
    expect(api.postUploadSession).not.toHaveBeenCalled();
  });

  it('줄이는 중에 빼면 세션을 만들지 않고, 미리보기 주소도 만들지 않는다', async () => {
    let finish;
    shrink.shrinkImage.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(new File(['small'], 'a.jpg', { type: 'image/jpeg' }));
        }),
    );
    render(<Probe options={{ imagePolicy: 'photo' }} />);
    await userEvent.upload(screen.getByLabelText('파일'), [new File(['jpeg'], 'a.jpg', { type: 'image/jpeg' })]);
    await waitFor(() => expect(shrink.shrinkImage).toHaveBeenCalled());

    act(() => latest.remove(latest.items[0].key));
    await act(async () => finish());

    expect(latest.items).toHaveLength(0);
    expect(api.postUploadSession).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
