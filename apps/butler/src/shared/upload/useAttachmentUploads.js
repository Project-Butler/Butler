import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteDocument, postDocument } from '@butler/api-client';
import { isUnauthorizedError, toApiError } from '../apiError';
import { allowedFileKinds, isRenderableImage, MAX_LOG_ATTACHMENTS, resolveFileMimeType, toDocumentType } from './attachment';
import { checkUploadType, prepareUpload, willShrink } from './prepareUpload';
import { uploadFile } from './uploadFile';
import { useGetUploadRules } from './useGetUploadRules';

const describeCountNotice = (countNotice, maxCount) => {
  if (typeof countNotice === 'function') return countNotice(maxCount);
  return countNotice ?? `사진은 기록 하나에 ${maxCount}장까지 붙일 수 있어요.`;
};

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return `upload-${nextKey}`;
};

// 이미 붙은 문서(수정 화면)를 목록 항목으로
const toExistingItem = (attachment) => ({
  key: attachment.id,
  documentId: attachment.id,
  fileName: attachment.fileName,
  mimeType: attachment.mimeType,
  sizeBytes: attachment.sizeBytes,
  isLocked: attachment.isLocked,
  status: 'done',
  progress: 1,
  previewUrl: null,
  error: null,
});

// 하우스 로그 사진 첨부 업로드 상태.
// 순서: prepareUpload(형식 → 사진 줄이기 → 용량) → 업로드 세션 발급 → uploadUrl로 PUT → POST /documents(리소스 없이 = 미연결 문서).
// 기록은 아직 없을 수도 있어서(작성 화면) 문서를 먼저 미연결로 등록하고, 저장할 때 attachmentDocumentIds로 한꺼번에 붙인다.
// 수정 화면도 같은 방식이다 — 저장할 때 최종 목록을 보내면 서버가 빠진 문서는 지우고 새 문서는 붙인다(저장 전 취소하면 그대로).
// 저장소를 쓸 수 없는 환경(503 STORAGE_UNAVAILABLE)이면 storageUnavailable이 true가 되고, 글 작성은 그대로 된다.
// maxCount: 붙일 수 있는 최대 개수(기본 하우스 로그 10장). 갱신 거절 통지 증빙은 5개다.
// resourceType: 붙일 곳(예: 'TICKET'). 주면 그 곳이 받는 형식(동영상 포함 여부)을 업로드 규칙에서 찾고 세션에 targetResourceType으로 보낸다.
// 빼면 지금처럼 사진·PDF만 받는다(하우스 로그·갱신 거절 통지).
// fetchRules: false 면 업로드 규칙을 받지 않고 기본값(사진·PDF)을 쓴다(첨부를 아직 켜지 않은 화면에서 요청을 늘리지 않게).
// countNotice: 개수를 넘을 때 안내(문자열 또는 (maxCount) => 문자열). 빼면 하우스 로그 문구 그대로.
// clear(): 보낸 뒤(대화 메시지처럼 이미 붙은 뒤) 목록을 비운다. 문서는 지우지 않는다. 올리는 중인 칸이 있을 때는 부르지 않는다.
// documentType: 올리는 문서 종류(예: 'RECEIPT'). 주면 파일 형식으로 고른 종류 대신 이걸 쓴다. 빼면 사진 'PHOTO'·PDF 'OTHER'.
// maxCount는 이미 붙은 첨부(initialAttachments)도 센다 — 목록 길이(items)로 남은 자리를 계산한다.
// imagePolicy: 사진 줄이기 기준('photo' · 'document' · 'original'). 기본은 줄이지 않음 — 줄일 화면에서만 준다(#280).
export const useAttachmentUploads = (
  initialAttachments = [],
  { onUnauthorized, maxCount = MAX_LOG_ATTACHMENTS, resourceType, countNotice, fetchRules = true, imagePolicy = 'original', documentType } = {},
) => {
  const rules = useGetUploadRules({ enabled: fetchRules });
  const kinds = useMemo(() => allowedFileKinds(rules, resourceType), [rules, resourceType]);
  const [items, setItems] = useState(() => initialAttachments.map(toExistingItem));
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [notice, setNotice] = useState(null);
  const existingIds = useRef(new Set(initialAttachments.map((attachment) => attachment.id)));
  const previewUrls = useRef(new Set());
  // 올리는 중에 뺀 항목. 등록 전이면 등록하지 않고, 이미 등록됐으면 바로 지운다.
  const cancelledKeys = useRef(new Set());

  useEffect(
    () => () => {
      for (const url of previewUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const patchItem = useCallback((key, patch) => {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }, []);

  const dropItem = useCallback((key) => {
    setItems((prev) => {
      const target = prev.find((item) => item.key === key);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrls.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.key !== key);
    });
  }, []);

  const upload = useCallback(
    async (key, file) => {
      try {
        const isCancelled = () => cancelledKeys.current.has(key);
        const prepared = await prepareUpload(file, { rules, resourceType, imagePolicy, kinds, isCancelled });
        // 줄이는 동안 뺐으면 세션을 만들지 않는다.
        if (cancelledKeys.current.delete(key)) return;
        if (!prepared.ok) {
          patchItem(key, { status: 'error', error: prepared.error });
          return;
        }
        const { file: uploadTarget, mimeType } = prepared;
        if (uploadTarget !== file) {
          // 줄인 사진: 이름·크기·형식을 바꾸고, 미리보기도 줄인 파일로 만든다.
          const previewUrl = isRenderableImage(mimeType) ? URL.createObjectURL(uploadTarget) : null;
          if (previewUrl) previewUrls.current.add(previewUrl);
          patchItem(key, { fileName: uploadTarget.name, sizeBytes: uploadTarget.size, mimeType, previewUrl });
        }
        const session = await uploadFile(uploadTarget, {
          documentType: documentType ?? toDocumentType(mimeType),
          targetResourceType: resourceType,
          onProgress: (progress) => patchItem(key, { progress }),
        });
        // 등록 안 한 업로드 세션은 서버 정리 작업이 지운다.
        if (cancelledKeys.current.delete(key)) return;
        const document = await postDocument({ uploadSessionId: session.id });
        if (cancelledKeys.current.delete(key)) {
          deleteDocument(document.id).catch(() => {});
          return;
        }
        patchItem(key, { documentId: document.id, status: 'done', progress: 1 });
      } catch (error) {
        cancelledKeys.current.delete(key);
        const apiError = toApiError(error);
        // 로그인이 풀려도 올리는 중으로 남겨 두지 않는다(저장 버튼이 계속 막히지 않게).
        if (isUnauthorizedError(error)) {
          onUnauthorized?.();
          patchItem(key, { status: 'error', error: apiError.message });
          return;
        }
        if (apiError.code === 'STORAGE_UNAVAILABLE') {
          setStorageUnavailable(true);
          dropItem(key);
          return;
        }
        patchItem(key, { status: 'error', error: apiError.message });
      }
    },
    [dropItem, onUnauthorized, patchItem, resourceType, rules, kinds, imagePolicy, documentType],
  );

  const addFiles = useCallback(
    (fileList) => {
      const files = Array.from(fileList);
      const room = maxCount - items.length;
      const messages = [];
      if (files.length > room) messages.push(describeCountNotice(countNotice, maxCount));
      const accepted = [];
      for (const file of files.slice(0, Math.max(room, 0))) {
        const problem = checkUploadType(file, { rules, resourceType, imagePolicy, kinds });
        if (problem) messages.push(problem);
        else accepted.push(file);
      }
      setNotice(messages.length > 0 ? messages.join(' ') : null);

      const added = accepted.map((file) => {
        const mimeType = resolveFileMimeType(file);
        // 줄일 사진은 원본을 그리지 않고(큰 사진 디코딩을 피함) 줄인 뒤에 미리보기를 만든다.
        const previewUrl = isRenderableImage(mimeType) && !willShrink(file, imagePolicy) ? URL.createObjectURL(file) : null;
        if (previewUrl) previewUrls.current.add(previewUrl);
        return {
          item: {
            key: newKey(),
            documentId: null,
            fileName: file.name,
            mimeType,
            sizeBytes: file.size,
            isLocked: false,
            status: 'uploading',
            progress: 0,
            previewUrl,
            error: null,
          },
          file,
        };
      });
      setItems((prev) => [...prev, ...added.map(({ item }) => item)]);
      for (const { item, file } of added) upload(item.key, file);
    },
    [items.length, maxCount, upload, rules, kinds, countNotice, resourceType, imagePolicy],
  );

  // 이번에 새로 올린 문서는 바로 지운다(미연결이라 남겨 둬도 24시간 뒤 정리되지만 빨리 치운다). 이미 붙은 문서는 저장할 때 서버가 지운다.
  const remove = useCallback(
    (key) => {
      const target = items.find((item) => item.key === key);
      if (target?.status === 'uploading') cancelledKeys.current.add(key);
      if (target?.documentId && !existingIds.current.has(target.documentId)) {
        deleteDocument(target.documentId).catch(() => {});
      }
      dropItem(key);
    },
    [dropItem, items],
  );

  // 붙은 뒤 비우기: 미리보기 주소를 돌려주고, 뺀 표시·안내도 지운다(서버 문서는 그대로 둔다).
  const clear = useCallback(() => {
    for (const url of previewUrls.current) URL.revokeObjectURL(url);
    previewUrls.current.clear();
    setItems([]);
    cancelledKeys.current.clear();
    setNotice(null);
  }, []);

  const doneItems = items.filter((item) => item.status === 'done');
  return {
    items,
    addFiles,
    remove,
    clear,
    notice,
    storageUnavailable,
    isUploading: items.some((item) => item.status === 'uploading'),
    hasFailed: items.some((item) => item.status === 'error'),
    documentIds: doneItems.map((item) => item.documentId),
    maxCount,
    // AttachmentPicker가 accept·안내 문구에 쓴다.
    rules,
    kinds,
  };
};
