// PC 웹 미리보기 팝업(DocumentPreviewModal)의 사진 · 동영상 칸 크기 계산(#462). 화면과 떼어 두어 테스트한다.
// - 칸은 파일 크기에 딱 맞춘다(여백 없음). 최대 칸(box) 안에 들어가게 줄이고, 폭이 최소 폭보다 작으면 최소 폭까지 키운다(상한 없음).
// - 키운 높이가 최대 높이를 넘으면 높이에 맞춘다. 그래서 세로로 아주 긴 파일만 최소 폭을 못 채워 칸 양옆이 빈다.
// - 크기를 아직 모르면(불러오는 중 · 열지 못함) 자리 칸(480 × 360).
export const PREVIEW_MIN_WIDTH = 480;
export const PREVIEW_PLACEHOLDER = { width: 480, height: 360 };

// natural: 파일 원래 크기, box: 최대 칸 크기. 돌려주는 width · height 는 사진(동영상) 크기, frameWidth 는 칸 폭(최소 폭 반영).
export const fitPreviewSize = (natural, box, minWidth = PREVIEW_MIN_WIDTH) => {
  const floor = Math.min(minWidth, box.width);
  if (!natural?.width || !natural?.height) {
    const width = Math.min(PREVIEW_PLACEHOLDER.width, box.width);
    const height = Math.min(PREVIEW_PLACEHOLDER.height, box.height);
    return { width, height, frameWidth: width };
  }
  // 큰 파일만 줄이고(1배 이하), 최소 폭보다 좁으면 최소 폭까지 키운다(최대 높이는 넘지 않는다).
  let scale = Math.min(1, box.width / natural.width, box.height / natural.height);
  if (natural.width * scale < floor) scale = Math.min(floor / natural.width, box.height / natural.height);
  const width = Math.round(natural.width * scale);
  const height = Math.round(natural.height * scale);
  return { width, height, frameWidth: Math.max(width, floor) };
};

// 창 크기에서 최대 칸을 구한다. 팝업 최대 폭 1024(max-w-5xl) · 덮개 여백 24 ×2 · 팝업 안쪽 24 ×2 · 선 1 ×2(팝업 · 칸),
// 높이는 지금 PDF 칸과 같은 min(70vh, 100vh − 17rem)에서 칸 선 1 ×2 를 뺀다.
export const PANEL_EXTRA = 24 * 2 + 1 * 2 + 1 * 2;
export const previewBoxFor = (viewportWidth, viewportHeight, rem = 16) => ({
  width: Math.max(0, Math.min(1024, viewportWidth - 48) - PANEL_EXTRA),
  height: Math.max(0, Math.round(Math.min(viewportHeight * 0.7, viewportHeight - 17 * rem)) - 2),
});
