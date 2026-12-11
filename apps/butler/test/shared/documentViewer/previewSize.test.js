import { describe, expect, it } from 'vitest';
import { PANEL_EXTRA, fitPreviewSize, previewBoxFor } from '../../../src/shared/documentViewer/previewSize';

// 1440×900 창의 최대 칸: 폭 1024 − 52, 높이 min(630, 628) − 2
const BOX = { width: 972, height: 626 };

describe('previewSize 미리보기 칸 크기 (#462)', () => {
  it('1440×900 창의 최대 칸', () => {
    expect(previewBoxFor(1440, 900)).toEqual(BOX);
    expect(PANEL_EXTRA).toBe(52);
  });

  it('최소 폭보다 작은 사진은 비율을 지켜 최소 폭 480까지 키운다', () => {
    expect(fitPreviewSize({ width: 200, height: 150 }, BOX)).toEqual({ width: 480, height: 360, frameWidth: 480 });
    expect(fitPreviewSize({ width: 60, height: 45 }, BOX)).toEqual({ width: 480, height: 360, frameWidth: 480 });
  });

  it('최소 폭과 최대 칸 사이 사진은 원래 크기 그대로', () => {
    expect(fitPreviewSize({ width: 640, height: 480 }, BOX)).toEqual({ width: 640, height: 480, frameWidth: 640 });
  });

  it('큰 사진은 최대 칸 안으로 줄인다', () => {
    expect(fitPreviewSize({ width: 4032, height: 3024 }, BOX)).toEqual({ width: 835, height: 626, frameWidth: 835 });
    expect(fitPreviewSize({ width: 1920, height: 1080 }, BOX)).toEqual({ width: 972, height: 547, frameWidth: 972 });
  });

  it('세로로 긴 사진은 최대 높이에 맞추고 칸은 최소 폭을 지킨다(양옆 빈 칸)', () => {
    expect(fitPreviewSize({ width: 360, height: 640 }, BOX)).toEqual({ width: 352, height: 626, frameWidth: 480 });
    expect(fitPreviewSize({ width: 1536, height: 2048 }, BOX)).toEqual({ width: 470, height: 626, frameWidth: 480 });
  });

  it('크기를 모르면 자리 칸 480 × 360', () => {
    expect(fitPreviewSize(null, BOX)).toEqual({ width: 480, height: 360, frameWidth: 480 });
  });

  it('창이 좁으면 최소 폭도 창 폭까지만', () => {
    expect(fitPreviewSize({ width: 200, height: 150 }, { width: 400, height: 600 })).toEqual({ width: 400, height: 300, frameWidth: 400 });
  });
});
