// 공유 계약서 파일 구분·표기(공개 초대 화면 B3 · 임차인 계약서 E2 · 뷰어 B4).
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const isImageDocument = (document) => IMAGE_TYPES.has(document?.mimeType);
export const isPdfDocument = (document) => document?.mimeType === 'application/pdf';
// 동영상(MP4·MOV)은 뷰어 안에서 재생한다(새 탭으로 열지 않음).
export const isVideoDocument = (document) => typeof document?.mimeType === 'string' && document.mimeType.startsWith('video/');
// 동영상 재생 주소는 60분 유효하다(서버 업로드 규칙 viewUrlTtlMs). 55분이 지나면 다시 받는다.
export const VIDEO_URL_FRESH_MS = 55 * 60 * 1000;

// 주소를 받을 때 서버가 감사 기록을 남기는 파일인지(서버 apps/api/src/domains/documents/fileRules.js isAuditedDownload 와 같은 기준, #465).
//   계약서 · 등기부이거나, 소유 관계 · 계약에 붙은 파일이면 감사 대상이다.
//   resourceType: 문서에 붙은 곳이 없을 때(하우스 로그 · 유지보수 첨부 응답) 화면이 알려 주는 붙은 곳.
//   문서 종류나 붙은 곳을 모르면 감사 대상으로 본다(열 때마다 새 주소 — 지금까지와 같음).
const AUDITED_DOCUMENT_TYPES = ['CONTRACT_DOCUMENT', 'REGISTRY_CERTIFICATE'];
const AUDITED_RESOURCE_TYPES = ['OWNERSHIP', 'CONTRACT'];
export const isAuditedDocument = (document, { resourceType } = {}) => {
  const documentType = document?.documentType;
  const attachedTo = document?.resourceType !== undefined ? document.resourceType : resourceType;
  if (documentType === undefined || attachedTo === undefined) return true;
  return AUDITED_DOCUMENT_TYPES.includes(documentType) || AUDITED_RESOURCE_TYPES.includes(attachedTo);
};

// 사진이 아닌 파일(PDF 등)은 위에 줄로, 사진은 아래 3칸 격자로 보여 준다. 뷰어는 이 순서 그대로 한 줄로 넘긴다.
export const splitDocuments = (documents = []) => {
  const files = documents.filter((document) => !isImageDocument(document));
  const photos = documents.filter(isImageDocument);
  return { files, photos, ordered: [...files, ...photos] };
};

// 1234567 → '1.2MB', 2048 → '2KB'
export const formatBytes = (bytes) => {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')}MB`;
};

// 파일 종류 짧은 표지(PDF 칸 글자)
export const getFileBadge = (document) => {
  if (isPdfDocument(document)) return 'PDF';
  const ext = document?.fileName?.split('.').pop();
  return ext && ext !== document?.fileName ? ext.slice(0, 4).toUpperCase() : 'FILE';
};
