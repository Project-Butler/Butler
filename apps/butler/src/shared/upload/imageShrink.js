// 사진 줄이기 부품(#280). prepareUpload.js 안에서만 쓴다(줄인 뒤 용량 검사를 빠뜨리지 않게 ESLint로 막음).
// 브라우저에서 사진을 읽어 캔버스에 작게 그린 뒤 JPEG로 다시 저장한다. 서버는 파일 내용을 거치지 않는다.
//
// 같은 방식의 사진 줄이기가 계약서 OCR에도 따로 있다: landlord/web/utils/contractOcrFile.js(B팀, #168·#181).
// 그쪽은 OCR 서버 4MB 한도에 맞추려고 단계별로 줄여 PDF로 묶고, 여기는 저장 용량을 줄이려고 정해 둔 기준으로 JPEG 한 장을 만든다.
// 읽기(new Image)·흰 바탕 캔버스·toBlob JPEG 흐름이 같으므로, 한쪽에서 방향·화질 문제를 고치면 다른 쪽도 확인한다.
import { isRenderableImage, resolveFileMimeType } from './attachment';

const MB = 1024 * 1024;

// 용도별 기준(docs 20 R3). photo: 현장 사진(하우스 로그·수리 요청·채팅), document: 글자를 읽어야 하는 사진(문서함·계약서).
export const SHRINK_POLICIES = {
  photo: { maxEdge: 2048, quality: 0.8 },
  document: { maxEdge: 3000, quality: 0.9 },
};

// 이보다 큰 사진은 폰 메모리를 지키려고 줄이지 않고 원본으로 넘긴다(뒤의 용량 검사가 판단).
export const SHRINK_INPUT_MAX_BYTES = 50 * MB;
export const SHRINK_INPUT_MAX_PIXELS = 50_000_000;

// 사진을 그릴 수 있는 브라우저인지. jsdom(테스트) 같은 환경은 원본 그대로 둔다.
export const canShrinkImages = () =>
  typeof window !== 'undefined' &&
  typeof window.createImageBitmap === 'function' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  typeof HTMLCanvasElement.prototype.toBlob === 'function';

// 긴 변을 maxEdge에 맞춘 크기(이미 작으면 그대로)
export const fitLongEdge = (width, height, maxEdge) => {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
};

// 'IMG_1.PNG' → 'IMG_1.jpg', 'photo' → 'photo.jpg'
export const toJpegName = (name) => {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.jpg`;
};

// 계약서 OCR의 loadImage와 같다. 읽은 뒤 주소는 바로 돌려준다.
const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_LOAD_FAILED'));
    };
    image.src = url;
  });

// 계약서 OCR의 encodeJpeg와 같은 흐름(흰 바탕 → 그리기 → JPEG). 결과는 Blob 또는 null.
const encodeJpeg = (image, { width, height }, quality) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);
  // PNG의 투명한 부분이 검게 나오지 않게 흰 바탕을 깐다.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
};

// 여러 장을 한꺼번에 줄이면 폰 메모리가 모자랄 수 있어 앱 전체에서 한 장씩 차례로 줄인다.
let queue = Promise.resolve();
const enqueue = (task) => {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
};

// 사진을 기준(policy)대로 줄인 File, 줄일 수 없거나 줄일 필요가 없으면 원본 file 그대로.
// isCancelled: 차례를 기다리는 동안 뺀 항목이면 줄이지 않고 원본을 돌려준다(부르는 쪽이 취소로 처리).
export const shrinkImage = (file, policy, { isCancelled } = {}) =>
  enqueue(async () => {
    const rule = SHRINK_POLICIES[policy];
    if (!rule || isCancelled?.()) return file;
    const mimeType = resolveFileMimeType(file);
    if (!canShrinkImages() || !isRenderableImage(mimeType) || file.size > SHRINK_INPUT_MAX_BYTES) return file;
    try {
      const image = await loadImage(file);
      const { naturalWidth, naturalHeight } = image;
      if (!naturalWidth || !naturalHeight || naturalWidth * naturalHeight > SHRINK_INPUT_MAX_PIXELS) return file;
      if (Math.max(naturalWidth, naturalHeight) <= rule.maxEdge && mimeType === 'image/jpeg') return file;
      if (isCancelled?.()) return file;
      const blob = await encodeJpeg(image, fitLongEdge(naturalWidth, naturalHeight, rule.maxEdge), rule.quality);
      if (!blob || blob.size === 0 || blob.size >= file.size) return file;
      return new File([blob], toJpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified });
    } catch {
      return file;
    }
  });
