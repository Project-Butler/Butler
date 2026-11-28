// 문서함 업로드의 사진 줄이기(#280): 저장할 때 document 기준으로 줄이고, 실패한 뒤 다시 저장해도 또 줄이지 않는다.
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getUploadRules: vi.fn(),
  postUploadSession: vi.fn(),
  putUploadContent: vi.fn(),
  postDocument: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const shrink = vi.hoisted(() => ({ shrinkImage: vi.fn(), canShrinkImages: vi.fn(() => true) }));
vi.mock('../../../../src/shared/upload/imageShrink', async (importOriginal) => ({ ...(await importOriginal()), ...shrink }));

const { useDocumentBoxUploads } = await import('../../../../src/landlord/web/hooks/useDocumentBoxUploads');

const shrunk = new File([new Uint8Array(1500)], 'lease.jpg', { type: 'image/jpeg' });
const target = { resourceType: 'CONTRACT', resourceId: 'c1', documentType: 'CONTRACT_DOCUMENT' };

beforeEach(() => {
  api.getUploadRules.mockRejectedValue(new Error('규칙 없음'));
  api.postUploadSession.mockResolvedValue({ id: 's1', uploadUrl: 'u', method: 'PUT', headers: {} });
  api.putUploadContent.mockResolvedValue(undefined);
  api.postDocument.mockResolvedValue({ id: 'doc-1' });
  shrink.shrinkImage.mockResolvedValue(shrunk);
});

afterEach(() => vi.clearAllMocks());

describe('useDocumentBoxUploads 사진 줄이기', () => {
  it('저장할 때 document 기준으로 줄이고, 세션에 줄인 값을 보낸다', async () => {
    const { result } = renderHook(() => useDocumentBoxUploads());
    act(() => result.current.addFiles([new File(['png-bytes'], 'lease.png', { type: 'image/png' })], 10));
    await act(async () => {
      await result.current.save(target);
    });
    expect(shrink.shrinkImage).toHaveBeenCalledWith(expect.anything(), 'document', expect.anything());
    expect(api.postUploadSession).toHaveBeenCalledWith({
      fileName: 'lease.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1500,
      documentType: 'CONTRACT_DOCUMENT',
      targetResourceType: 'CONTRACT',
    });
    expect(result.current.items).toHaveLength(0);
  });

  it('올리기에 실패한 뒤 다시 저장하면 줄인 파일을 그대로 쓴다(또 줄이지 않음)', async () => {
    api.putUploadContent.mockRejectedValueOnce(new Error('network'));
    const { result } = renderHook(() => useDocumentBoxUploads());
    act(() => result.current.addFiles([new File(['png-bytes'], 'lease.png', { type: 'image/png' })], 10));
    await act(async () => {
      await result.current.save(target);
    });
    await waitFor(() => expect(result.current.items[0]).toMatchObject({ status: 'error', prepared: true, fileName: 'lease.jpg' }));

    await act(async () => {
      await result.current.save(target);
    });
    expect(shrink.shrinkImage).toHaveBeenCalledTimes(1);
    expect(api.putUploadContent).toHaveBeenLastCalledWith(expect.anything(), shrunk, expect.anything());
    expect(result.current.items).toHaveLength(0);
  });
});
