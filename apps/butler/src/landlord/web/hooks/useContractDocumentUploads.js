import { useCallback, useEffect, useRef, useState } from 'react';
import { postDocument } from '@butler/api-client';
import { isUnauthorizedError, toApiError } from '../../../shared/apiError';
import { resolveFileMimeType } from '../../../shared/upload/attachment';
import { checkUploadType, prepareUpload, willShrink } from '../../../shared/upload/prepareUpload';
import { uploadFile } from '../../../shared/upload/uploadFile';
import { useGetUploadRules } from '../../../shared/upload/useGetUploadRules';
import { contractUploadOptions, isContractPhoto } from '../utils/tenantInvite';

// 사진이면 내 컴퓨터 주소를 만들어 created에 넣는다(언마운트 때 돌려준다).
const createPreviewUrl = (created, file, mimeType) => {
  if (!isContractPhoto(mimeType)) return null;
  const url = URL.createObjectURL(file);
  created.add(url);
  return url;
};

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return `contract-upload-${nextKey}`;
};

// 초대 팝업(A2)의 계약서 올리기. 순서: prepareUpload(사진 줄이기) → 업로드 세션(CONTRACT_DOCUMENT) → PUT → POST /documents(resourceType CONTRACT).
// 계약 서류함에 바로 붙으므로 초대를 만들지 않아도 남는다. 다 올라가면 onUploaded(document)로 알려 선택 상태로 만든다.
// items: 올리는 중·실패한 파일만(다 올라간 파일은 uploaded로 옮겨 서류함 목록과 합쳐 그린다).
// previewUrls: 문서 id → 내 컴퓨터의 사진 주소(서버 주소를 다시 받지 않고 바로 그린다). 줄인 사진은 줄인 파일로 그린다.
export const useContractDocumentUploads = (contractId, { onUploaded, onUnauthorized } = {}) => {
  const rules = useGetUploadRules();
  const [items, setItems] = useState([]);
  const [uploaded, setUploaded] = useState([]);
  const [notice, setNotice] = useState(null);
  const [previewUrls, setPreviewUrls] = useState({});
  const createdUrls = useRef(new Set());
  const isUnmountedRef = useRef(false);
  const onUploadedRef = useRef(onUploaded);
  useEffect(() => {
    onUploadedRef.current = onUploaded;
  });

  useEffect(() => {
    isUnmountedRef.current = false;
    const urls = createdUrls.current;
    return () => {
      isUnmountedRef.current = true;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  const patchItem = useCallback((key, patch) => {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }, []);

  const upload = useCallback(
    async (key, file, previewUrl) => {
      try {
        const prepared = await prepareUpload(file, { ...contractUploadOptions(rules), isCancelled: () => isUnmountedRef.current });
        if (prepared.cancelled) return;
        if (!prepared.ok) {
          patchItem(key, { status: 'error', error: prepared.error });
          return;
        }
        const { file: uploadTarget, mimeType } = prepared;
        const shownUrl = uploadTarget === file ? previewUrl : createPreviewUrl(createdUrls.current, uploadTarget, mimeType);
        if (uploadTarget !== file) patchItem(key, { fileName: uploadTarget.name, mimeType });
        const session = await uploadFile(uploadTarget, {
          documentType: 'CONTRACT_DOCUMENT',
          onProgress: (progress) => patchItem(key, { progress }),
        });
        const document = await postDocument({ uploadSessionId: session.id, resourceType: 'CONTRACT', resourceId: contractId });
        if (shownUrl) setPreviewUrls((prev) => ({ ...prev, [document.id]: shownUrl }));
        setItems((prev) => prev.filter((item) => item.key !== key));
        setUploaded((prev) => [...prev, document]);
        onUploadedRef.current?.(document);
      } catch (error) {
        const apiError = toApiError(error);
        if (isUnauthorizedError(error)) onUnauthorized?.();
        patchItem(key, {
          status: 'error',
          error: apiError.code === 'STORAGE_UNAVAILABLE' ? '지금은 파일을 올릴 수 없어요. 계약서 없이도 초대할 수 있어요.' : apiError.message,
        });
      }
    },
    [contractId, onUnauthorized, patchItem, rules],
  );

  const addFiles = useCallback(
    (fileList) => {
      const options = contractUploadOptions(rules);
      const messages = [];
      const accepted = [];
      for (const file of Array.from(fileList)) {
        const problem = checkUploadType(file, options);
        if (problem) messages.push(problem);
        else accepted.push(file);
      }
      setNotice(messages.length > 0 ? messages.join(' ') : null);
      for (const file of accepted) {
        const mimeType = resolveFileMimeType(file);
        // 줄일 사진은 원본을 그리지 않고 줄인 뒤에 미리보기를 만든다.
        const previewUrl = willShrink(file, options.imagePolicy) ? null : createPreviewUrl(createdUrls.current, file, mimeType);
        const key = newKey();
        setItems((prev) => [...prev, { key, fileName: file.name, mimeType, status: 'uploading', progress: 0, error: null }]);
        upload(key, file, previewUrl);
      }
    },
    [upload, rules],
  );

  const dismiss = useCallback((key) => setItems((prev) => prev.filter((item) => item.key !== key)), []);

  return {
    items,
    uploaded,
    previewUrls,
    notice,
    addFiles,
    dismiss,
    isUploading: items.some((item) => item.status === 'uploading'),
  };
};
