// 사진 줄이기 부품(#280). jsdom에는 사진 읽기·캔버스가 없어 Image·캔버스·createImageBitmap을 가짜로 둔다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canShrinkImages,
  fitLongEdge,
  shrinkImage,
  SHRINK_INPUT_MAX_BYTES,
  toJpegName,
} from '../../../src/shared/upload/imageShrink';

const MB = 1024 * 1024;
const makeFile = (name, type, size) => new File([new Uint8Array(size)], name, { type });

let imageSize;
let imageFails;
let drawn;
let toBlobSize;
let fillStyles;

class FakeImage {
  set src(_url) {
    queueMicrotask(() => {
      if (imageFails) this.onerror?.();
      else {
        this.naturalWidth = imageSize.width;
        this.naturalHeight = imageSize.height;
        this.onload?.();
      }
    });
  }
}

beforeEach(() => {
  imageSize = { width: 4284, height: 5712 };
  imageFails = false;
  drawn = [];
  fillStyles = [];
  toBlobSize = 300 * 1024;
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('createImageBitmap', vi.fn());
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext() {
    const canvas = this;
    return {
      set fillStyle(value) {
        fillStyles.push(value);
      },
      fillRect: vi.fn(),
      drawImage: (_image, _x, _y, width, height) => drawn.push({ width, height, canvas: [canvas.width, canvas.height] }),
    };
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type, quality) =>
    callback(Object.assign(new Blob([new Uint8Array(toBlobSize)], { type }), { quality })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('계산 함수', () => {
  it('fitLongEdge: 긴 변을 기준에 맞추고, 이미 작으면 그대로', () => {
    expect(fitLongEdge(4284, 5712, 2048)).toEqual({ width: 1536, height: 2048 });
    expect(fitLongEdge(5712, 4284, 3000)).toEqual({ width: 3000, height: 2250 });
    expect(fitLongEdge(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });
  it('toJpegName: 확장자를 .jpg로', () => {
    expect(toJpegName('IMG_1.PNG')).toBe('IMG_1.jpg');
    expect(toJpegName('a.b.webp')).toBe('a.b.jpg');
    expect(toJpegName('photo')).toBe('photo.jpg');
  });
});

describe('shrinkImage', () => {
  it('photo 기준: 긴 변 2,048px·품질 0.8 JPEG, 이름 .jpg', async () => {
    const result = await shrinkImage(makeFile('a.jpg', 'image/jpeg', 4 * MB), 'photo');
    expect(drawn).toEqual([{ width: 1536, height: 2048, canvas: [1536, 2048] }]);
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.8);
    expect(result.name).toBe('a.jpg');
    expect(result.type).toBe('image/jpeg');
    expect(result.size).toBe(toBlobSize);
  });
  it('document 기준: 긴 변 3,000px·품질 0.9', async () => {
    await shrinkImage(makeFile('a.jpg', 'image/jpeg', 4 * MB), 'document');
    expect(drawn[0]).toMatchObject({ width: 2250, height: 3000 });
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.9);
  });
  it('PNG는 흰 바탕을 깔고 JPEG로', async () => {
    const result = await shrinkImage(makeFile('shot.png', 'image/png', 4 * MB), 'photo');
    expect(fillStyles).toEqual(['#ffffff']);
    expect(result.name).toBe('shot.jpg');
  });
  it('원본 그대로인 경우: original·HEIC·PDF·동영상·50MB 초과', async () => {
    for (const [file, policy] of [
      [makeFile('a.jpg', 'image/jpeg', 1000), 'original'],
      [makeFile('a.heic', 'image/heic', 1000), 'photo'],
      [makeFile('a.pdf', 'application/pdf', 1000), 'photo'],
      [makeFile('a.mp4', 'video/mp4', 1000), 'photo'],
    ]) {
      expect(await shrinkImage(file, policy)).toBe(file);
    }
    const huge = { name: 'huge.jpg', type: 'image/jpeg', size: SHRINK_INPUT_MAX_BYTES + 1 };
    expect(await shrinkImage(huge, 'photo')).toBe(huge);
    expect(drawn).toHaveLength(0);
  });
  it('50MP가 넘으면 캔버스에 그리지 않는다', async () => {
    imageSize = { width: 10000, height: 6000 };
    const file = makeFile('a.jpg', 'image/jpeg', 4 * MB);
    expect(await shrinkImage(file, 'photo')).toBe(file);
    expect(drawn).toHaveLength(0);
  });
  it('이미 작은 JPEG는 그대로, 읽기 실패·결과가 더 크면 원본', async () => {
    imageSize = { width: 1200, height: 900 };
    const small = makeFile('small.jpg', 'image/jpeg', 500 * 1024);
    expect(await shrinkImage(small, 'photo')).toBe(small);

    imageSize = { width: 4000, height: 3000 };
    toBlobSize = 600 * 1024;
    const tiny = makeFile('tiny.jpg', 'image/jpeg', 500 * 1024);
    expect(await shrinkImage(tiny, 'photo')).toBe(tiny);

    imageFails = true;
    const broken = makeFile('broken.jpg', 'image/jpeg', 4 * MB);
    expect(await shrinkImage(broken, 'photo')).toBe(broken);
  });
  it('사진을 그릴 수 없는 환경(createImageBitmap 없음)이면 원본', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    expect(canShrinkImages()).toBe(false);
    const file = makeFile('a.jpg', 'image/jpeg', 4 * MB);
    expect(await shrinkImage(file, 'photo')).toBe(file);
  });
  it('차례를 기다리는 동안 뺀 항목은 줄이지 않는다', async () => {
    const file = makeFile('a.jpg', 'image/jpeg', 4 * MB);
    expect(await shrinkImage(file, 'photo', { isCancelled: () => true })).toBe(file);
    expect(drawn).toHaveLength(0);
  });
  it('여러 장은 한 장씩 차례로 줄인다', async () => {
    const order = [];
    let active = 0;
    HTMLCanvasElement.prototype.toBlob.mockImplementation((callback, type) => {
      active += 1;
      order.push(active);
      setTimeout(() => {
        active -= 1;
        callback(new Blob([new Uint8Array(toBlobSize)], { type }));
      }, 5);
    });
    await Promise.all([1, 2, 3].map((n) => shrinkImage(makeFile(`${n}.jpg`, 'image/jpeg', 4 * MB), 'photo')));
    expect(order).toEqual([1, 1, 1]);
  });
});
