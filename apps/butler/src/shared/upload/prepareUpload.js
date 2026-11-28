// 올리기 전 파일 준비(#280): 형식 검사 → 사진이면 줄이기 → 줄인 파일로 용량 검사를 한 곳에서 이 순서대로 한다.
// 고를 때는 checkUploadType(바로 안내), 올릴 때는 prepareUpload → uploadFile(세션·PUT)을 부른다.
// 옵션은 형식 목록·문구 같은 데이터만 받는다(화면 이름으로 갈리는 분기는 두지 않는다).
import {
  allowedFileKinds,
  DEFAULT_UPLOAD_RULES,
  describeFileKinds,
  describeSizeProblem,
  isRenderableImage,
  kindOfMimeType,
  maxBytesFor,
  resolveFileMimeType,
} from './attachment';
import { canShrinkImages, SHRINK_INPUT_MAX_BYTES, SHRINK_POLICIES, shrinkImage } from './imageShrink';

// imagePolicy: 'photo' · 'document' · 'original'(줄이지 않음, 기본)
// 줄일 파일인지 판단은 여기 한 곳에서 한다(고를 때와 올릴 때 판단이 어긋나지 않게).
export const willShrink = (file, imagePolicy) =>
  Boolean(SHRINK_POLICIES[imagePolicy]) &&
  isRenderableImage(resolveFileMimeType(file)) &&
  file.size <= SHRINK_INPUT_MAX_BYTES &&
  canShrinkImages();

const sizeProblem = (fileName, size, { rules, resourceType, kind }) => {
  const maxBytes = maxBytesFor(rules, resourceType, kind);
  return size > maxBytes ? describeSizeProblem(fileName, kind, maxBytes) : null;
};

// 고를 때 검사. 올릴 수 없으면 안내 문구, 올릴 수 있으면 null.
// kinds: 받는 묶음(빼면 그 곳 규칙), mimeTypes: 묶음 안에서 더 좁힐 형식 목록(배열), typeNotice: 형식 안내 문구.
// 줄일 사진은 줄인 뒤에 용량을 보므로 여기서는 보지 않고, 줄이지 않는 파일(PDF·HEIC·동영상, 50MB 넘는 사진 등)만 용량을 본다.
export const checkUploadType = (
  file,
  { rules = DEFAULT_UPLOAD_RULES, resourceType, imagePolicy = 'original', kinds, mimeTypes, typeNotice } = {},
) => {
  const allowed = kinds ?? allowedFileKinds(rules, resourceType);
  const mimeType = resolveFileMimeType(file);
  const kind = kindOfMimeType(mimeType);
  if (!kind || !allowed.includes(kind) || (mimeTypes && !mimeTypes.includes(mimeType))) {
    return `${file.name}: ${typeNotice ?? `${describeFileKinds(allowed)} 올릴 수 있어요.`}`;
  }
  if (!willShrink(file, imagePolicy)) {
    const problem = sizeProblem(file.name, file.size, { rules, resourceType, kind });
    if (problem) return problem;
  }
  if (file.size === 0) return `${file.name}: 빈 파일은 올릴 수 없어요.`;
  return null;
};

// 올릴 때 준비. 돌려주는 값:
// { ok: true, file, mimeType } — file은 줄인 파일(이름 .jpg, 형식 image/jpeg) 또는 원본
// { ok: false, error } — 형식·용량 문제(안내 문구)
// { ok: false, cancelled: true } — isCancelled()가 참(그 사이 뺀 항목)
export const prepareUpload = async (file, options = {}) => {
  const { rules = DEFAULT_UPLOAD_RULES, resourceType, imagePolicy = 'original', isCancelled } = options;
  const problem = checkUploadType(file, options);
  if (problem) return { ok: false, error: problem };

  const prepared = willShrink(file, imagePolicy) ? await shrinkImage(file, imagePolicy, { isCancelled }) : file;
  // 줄인 결과(원본)만으로는 취소인지 실패인지 알 수 없어 여기서 다시 확인한다.
  if (isCancelled?.()) return { ok: false, cancelled: true };

  const mimeType = resolveFileMimeType(prepared);
  const error = sizeProblem(file.name, prepared.size, { rules, resourceType, kind: kindOfMimeType(mimeType) });
  if (error) return { ok: false, error };
  return { ok: true, file: prepared, mimeType };
};
