// 올리기 전 파일 준비(#280): 형식 → 사진 줄이기 → 줄인 파일 용량. 옮겨 온 checkAttachmentFile·checkContractFile 케이스 포함.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const shrink = vi.hoisted(() => ({ shrinkImage: vi.fn(), canShrinkImages: vi.fn(() => true) }));
vi.mock('../../../src/shared/upload/imageShrink', async (importOriginal) => ({ ...(await importOriginal()), ...shrink }));

const { checkUploadType, prepareUpload, willShrink } = await import('../../../src/shared/upload/prepareUpload');
const { DEFAULT_UPLOAD_RULES } = await import('../../../src/shared/upload/attachment');
const { contractUploadOptions } = await import('../../../src/landlord/web/utils/tenantInvite');

const MB = 1024 * 1024;
const fakeFile = (name, type, size = 1000) => ({ name, type, size });
const withVideo = ['IMAGE', 'PDF', 'VIDEO'];

beforeEach(() => {
  shrink.shrinkImage.mockReset();
  shrink.canShrinkImages.mockReturnValue(true);
});

describe('checkUploadType — 형식·크기 (옮겨 온 checkAttachmentFile 케이스)', () => {
  it('형식·크기를 미리 검사한다', () => {
    expect(checkUploadType(fakeFile('a.jpg', 'image/jpeg'))).toBeNull();
    expect(checkUploadType(fakeFile('a.gif', 'image/gif'))).toContain('JPEG·PNG·WEBP·HEIC');
    expect(checkUploadType(fakeFile('big.jpg', 'image/jpeg', 20 * MB + 1))).toContain('20MB');
    expect(checkUploadType(fakeFile('empty.jpg', 'image/jpeg', 0))).toContain('빈 파일');
  });
  it('기본(사진·PDF)은 동영상을 거절하고, 동영상을 받는 곳은 50MB까지', () => {
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4'))).toContain('사진과 PDF만');
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4', 50 * MB), { kinds: withVideo })).toBeNull();
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4', 50 * MB + 1), { kinds: withVideo })).toContain('동영상은 50MB');
    // 사진 한도는 그대로 20MB(줄이지 않는 기본값)
    expect(checkUploadType(fakeFile('a.jpg', 'image/jpeg', 20 * MB + 1), { kinds: withVideo })).toContain('20MB');
  });
  it('kinds를 빼면 그 곳(resourceType) 규칙의 묶음을 쓴다', () => {
    const rules = { ...DEFAULT_UPLOAD_RULES, resourceKinds: { TICKET: withVideo } };
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4'), { rules, resourceType: 'TICKET' })).toBeNull();
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4'), { rules, resourceType: 'MANAGEMENT_LOG' })).toContain('사진과 PDF만');
  });
});

describe('checkUploadType — 계약서 옵션 (옮겨 온 checkContractFile 케이스)', () => {
  const options = contractUploadOptions(DEFAULT_UPLOAD_RULES);
  it('계약서 형식은 PDF·JPG·PNG만', () => {
    expect(checkUploadType(fakeFile('a.pdf', 'application/pdf', 10), options)).toBeNull();
    expect(checkUploadType(fakeFile('a.jpg', '', 10), options)).toBeNull();
    expect(checkUploadType(fakeFile('a.heic', 'image/heic', 10), options)).toMatch('PDF 또는 사진');
    expect(checkUploadType(fakeFile('a.webp', 'image/webp', 10), options)).toMatch('PDF 또는 사진');
    expect(checkUploadType(fakeFile('a.mp4', 'video/mp4', 10), options)).toMatch('PDF 또는 사진');
    expect(checkUploadType(fakeFile('a.png', 'image/png', 0), options)).toMatch('빈 파일');
  });
  it('계약서 PDF도 업로드 규칙 한도(기본 20MB)를 따른다', () => {
    expect(checkUploadType(fakeFile('a.pdf', 'application/pdf', 20 * MB + 1), options)).toContain('20MB');
  });
});

describe('붙일 곳별 한도 (#280 PR 2)', () => {
  it('대화 메시지는 PDF·줄이지 못한 사진이 10MB까지, 다른 곳은 20MB', async () => {
    expect(checkUploadType(fakeFile('a.pdf', 'application/pdf', 11 * MB), { resourceType: 'THREAD_MESSAGE' })).toBe('a.pdf: 한 파일은 10MB까지 올릴 수 있어요.');
    expect(checkUploadType(fakeFile('a.pdf', 'application/pdf', 11 * MB), { resourceType: 'TICKET' })).toBeNull();
    shrink.shrinkImage.mockImplementation(async (file) => file);
    const result = await prepareUpload(fakeFile('a.jpg', 'image/jpeg', 11 * MB), { resourceType: 'THREAD_MESSAGE', imagePolicy: 'photo' });
    expect(result).toEqual({ ok: false, error: 'a.jpg: 한 파일은 10MB까지 올릴 수 있어요.' });
  });
});

describe('willShrink — 줄일 파일 판단', () => {
  it('JPEG·PNG·WEBP이고 기준이 있으며 50MB 이하일 때만', () => {
    expect(willShrink(fakeFile('a.jpg', 'image/jpeg'), 'photo')).toBe(true);
    expect(willShrink(fakeFile('a.png', 'image/png'), 'document')).toBe(true);
    expect(willShrink(fakeFile('a.jpg', 'image/jpeg'), 'original')).toBe(false);
    expect(willShrink(fakeFile('a.jpg', 'image/jpeg'), undefined)).toBe(false);
    expect(willShrink(fakeFile('a.heic', 'image/heic'), 'photo')).toBe(false);
    expect(willShrink(fakeFile('a.pdf', 'application/pdf'), 'photo')).toBe(false);
    expect(willShrink(fakeFile('a.mp4', 'video/mp4'), 'photo')).toBe(false);
    expect(willShrink(fakeFile('a.jpg', 'image/jpeg', 50 * MB + 1), 'photo')).toBe(false);
  });
  it('사진을 그릴 수 없는 환경이면 줄이지 않는다', () => {
    shrink.canShrinkImages.mockReturnValue(false);
    expect(willShrink(fakeFile('a.jpg', 'image/jpeg'), 'photo')).toBe(false);
  });
  it('줄일 사진은 고를 때 용량을 보지 않고, 줄이지 않는 파일은 고를 때 본다', () => {
    expect(checkUploadType(fakeFile('big.jpg', 'image/jpeg', 30 * MB), { imagePolicy: 'photo' })).toBeNull();
    expect(checkUploadType(fakeFile('big.heic', 'image/heic', 30 * MB), { imagePolicy: 'photo' })).toContain('20MB');
    expect(checkUploadType(fakeFile('big.pdf', 'application/pdf', 30 * MB), { imagePolicy: 'photo' })).toContain('20MB');
    expect(checkUploadType(fakeFile('huge.jpg', 'image/jpeg', 51 * MB), { imagePolicy: 'photo' })).toContain('20MB');
  });
});

describe('prepareUpload', () => {
  it('30MB JPEG도 줄여서 통과하고, 줄인 파일·형식을 돌려준다', async () => {
    const original = fakeFile('big.png', 'image/png', 30 * MB);
    const shrunk = fakeFile('big.jpg', 'image/jpeg', 2 * MB);
    shrink.shrinkImage.mockResolvedValue(shrunk);
    const result = await prepareUpload(original, { imagePolicy: 'photo' });
    expect(result).toEqual({ ok: true, file: shrunk, mimeType: 'image/jpeg' });
    expect(shrink.shrinkImage).toHaveBeenCalledWith(original, 'photo', { isCancelled: undefined });
  });
  it('imagePolicy를 그대로 넘긴다', async () => {
    shrink.shrinkImage.mockImplementation(async (file) => file);
    await prepareUpload(fakeFile('a.jpg', 'image/jpeg'), { imagePolicy: 'document' });
    expect(shrink.shrinkImage).toHaveBeenCalledWith(expect.anything(), 'document', expect.anything());
  });
  it('줄인 뒤에도 한도를 넘거나 줄이지 못하면 원본 크기로 판단해 거절한다', async () => {
    shrink.shrinkImage.mockImplementation(async (file) => file);
    const result = await prepareUpload(fakeFile('big.jpg', 'image/jpeg', 30 * MB), { imagePolicy: 'photo' });
    expect(result).toEqual({ ok: false, error: 'big.jpg: 한 파일은 20MB까지 올릴 수 있어요.' });
  });
  it('줄이지 않는 기준이면 shrinkImage를 부르지 않고 원본 그대로', async () => {
    const file = fakeFile('a.jpg', 'image/jpeg');
    const result = await prepareUpload(file);
    expect(shrink.shrinkImage).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, file, mimeType: 'image/jpeg' });
  });
  it('형식이 안 맞으면 줄이지 않고 안내', async () => {
    const result = await prepareUpload(fakeFile('a.gif', 'image/gif'), { imagePolicy: 'photo' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('JPEG·PNG·WEBP·HEIC');
    expect(shrink.shrinkImage).not.toHaveBeenCalled();
  });
  it('isCancelled가 참이면 취소로 끝낸다', async () => {
    shrink.shrinkImage.mockImplementation(async (file) => file);
    const result = await prepareUpload(fakeFile('a.jpg', 'image/jpeg'), { imagePolicy: 'photo', isCancelled: () => true });
    expect(result).toEqual({ ok: false, cancelled: true });
  });
  it('willShrink 판단은 checkUploadType과 prepareUpload가 같다', async () => {
    shrink.canShrinkImages.mockReturnValue(false);
    // 줄일 수 없는 환경: 고를 때 이미 용량을 보고 거절, prepareUpload도 같은 문구
    const file = fakeFile('big.jpg', 'image/jpeg', 30 * MB);
    const atPick = checkUploadType(file, { imagePolicy: 'photo' });
    const atUpload = await prepareUpload(file, { imagePolicy: 'photo' });
    expect(atPick).toContain('20MB');
    expect(atUpload).toEqual({ ok: false, error: atPick });
    expect(shrink.shrinkImage).not.toHaveBeenCalled();
  });
});
