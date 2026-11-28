// 업로드 세션 발급 → uploadUrl로 PUT(#280). 업로드 API는 이 파일에서만 부른다(ESLint로 막음).
// 파일은 prepareUpload를 거친 것을 넘긴다. 형식은 받은 파일로 다시 정한다(줄인 사진은 image/jpeg).
import { postUploadSession, putUploadContent } from '@butler/api-client';
import { resolveFileMimeType } from './attachment';

// 돌려주는 값: 업로드 세션(id로 POST /documents 등록)
export const uploadFile = async (file, { documentType, targetResourceType, onProgress } = {}) => {
  const session = await postUploadSession({
    fileName: file.name,
    mimeType: resolveFileMimeType(file),
    sizeBytes: file.size,
    documentType,
    ...(targetResourceType ? { targetResourceType } : {}),
  });
  await putUploadContent(session, file, { onProgress });
  return session;
};
