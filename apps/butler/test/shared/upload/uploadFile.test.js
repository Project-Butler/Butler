// 업로드 세션 → PUT(#280). 세션 값은 넘긴 파일(줄인 파일)에서 정한다.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ postUploadSession: vi.fn(), putUploadContent: vi.fn() }));
vi.mock('@butler/api-client', () => api);

const { uploadFile } = await import('../../../src/shared/upload/uploadFile');

beforeEach(() => {
  api.postUploadSession.mockReset().mockResolvedValue({ id: 's1', uploadUrl: 'u' });
  api.putUploadContent.mockReset().mockResolvedValue(undefined);
});

describe('uploadFile', () => {
  it('세션에 넘긴 파일의 이름·크기·형식을 보내고 같은 파일을 올린다', async () => {
    const file = new File([new Uint8Array(1234)], 'shot.jpg', { type: 'image/jpeg' });
    const onProgress = vi.fn();
    const session = await uploadFile(file, { documentType: 'PHOTO', targetResourceType: 'TICKET', onProgress });
    expect(session.id).toBe('s1');
    expect(api.postUploadSession).toHaveBeenCalledWith({
      fileName: 'shot.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1234,
      documentType: 'PHOTO',
      targetResourceType: 'TICKET',
    });
    expect(api.putUploadContent).toHaveBeenCalledWith({ id: 's1', uploadUrl: 'u' }, file, { onProgress });
  });
  it('PNG를 줄인 파일(image/jpeg)이면 세션 형식도 image/jpeg', async () => {
    const shrunk = new File([new Uint8Array(10)], 'shot.jpg', { type: 'image/jpeg' });
    await uploadFile(shrunk, { documentType: 'PHOTO' });
    expect(api.postUploadSession.mock.calls[0][0].mimeType).toBe('image/jpeg');
  });
  it('붙일 곳이 없으면 targetResourceType을 보내지 않는다', async () => {
    await uploadFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }), { documentType: 'CONTRACT_DOCUMENT' });
    expect(api.postUploadSession.mock.calls[0][0]).not.toHaveProperty('targetResourceType');
  });
});
