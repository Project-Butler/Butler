import { useCallback, useEffect, useState } from 'react';
import { FileText, FileVideo } from 'lucide-react';
import { postDocumentDownloadUrl } from '@butler/api-client';
import { isUnauthorizedError, toApiError } from '../apiError';
import { isRenderableImage, isVideoMimeType } from '../upload/attachment';
import { rememberDocumentUrl } from './documentUrlCache';

// 붙은 문서 한 건의 썸네일. 사진은 열 때 다운로드 URL(5분 유효, THUMBNAIL)을 받고, 사진이 안 뜨면(만료 등) 한 번만 다시 받는다.
// 브라우저가 못 그리는 형식(HEIC·PDF·동영상)은 주소를 미리 받지 않고(목록을 본 것만으로 열람 기록이 남지 않게) 아이콘을 보여 주며,
// 누를 때 VIEW 주소를 받아 새 탭에서 연다(동영상은 브라우저가 재생).
// onOpen: 주면 누를 때 새 탭 대신 이것을 부른다(예: 수리 요청 상세의 동영상을 공용 뷰어로 재생).
export const DocumentThumbnail = ({ document, onUnauthorized, onOpen, className = '' }) => {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  const [hasRetried, setHasRetried] = useState(false);
  const renderable = isRenderableImage(document.mimeType);

  const load = useCallback(async () => {
    try {
      const issued = await postDocumentDownloadUrl(document.id, { purpose: 'THUMBNAIL' });
      // 미리보기 팝업이 감사 대상이 아닌 파일이면 이 주소를 그대로 써서 사진을 다시 받지 않는다(#465).
      rememberDocumentUrl(document.id, issued.url);
      setUrl(issued.url);
      setError(null);
    } catch (requestError) {
      if (isUnauthorizedError(requestError)) {
        onUnauthorized?.();
        return;
      }
      const apiError = toApiError(requestError);
      setError(apiError.code === 'STORAGE_UNAVAILABLE' ? '사진 보기 준비 중' : apiError.message);
    }
  }, [document.id, onUnauthorized]);

  useEffect(() => {
    if (renderable) load();
  }, [load, renderable]);

  const handleImageError = () => {
    if (hasRetried) {
      setError('사진을 불러오지 못했어요');
      return;
    }
    setHasRetried(true);
    load();
  };

  // 썸네일 주소는 5분 뒤 만료되므로 원본은 누를 때 주소를 새로 받아 연다(href는 접근성용으로 남긴다).
  // 응답을 기다린 뒤 창을 열면 팝업 차단에 걸려서 빈 창을 먼저 열고 주소를 넣는다.
  const handleOpen = async (event) => {
    event.preventDefault();
    if (onOpen) {
      onOpen(document);
      return;
    }
    const opened = window.open('', '_blank');
    if (opened) opened.opener = null;
    try {
      const issued = await postDocumentDownloadUrl(document.id);
      setUrl(issued.url);
      if (opened) opened.location.href = issued.url;
      else window.open(issued.url, '_blank', 'noopener,noreferrer');
    } catch (requestError) {
      opened?.close();
      if (isUnauthorizedError(requestError)) onUnauthorized?.();
    }
  };

  const frame = `flex aspect-square items-center justify-center overflow-hidden rounded-input border border-dash bg-surface-2 ${className}`;

  if (error) {
    return (
      <div className={frame}>
        <p className="px-2 text-center text-chip text-ink-3">{error}</p>
      </div>
    );
  }
  if (!renderable) {
    const isVideo = isVideoMimeType(document.mimeType);
    const Icon = isVideo ? FileVideo : FileText;
    return (
      <button type="button" onClick={handleOpen} className={`${frame} flex-col gap-1.5 px-2 hover:bg-surface`} title={document.fileName}>
        <Icon size={24} className="text-ink-3" />
        <span className="w-full truncate text-center text-chip text-ink-2">{document.fileName}</span>
        <span className="text-chip font-semibold text-accent-strong">{isVideo ? '재생' : '다운로드'}</span>
      </button>
    );
  }
  if (!url) {
    return (
      <div className={frame}>
        <span role="status" aria-busy="true" className="block h-full w-full">
          <span aria-hidden="true" className="block h-full w-full animate-pulse bg-line motion-reduce:animate-none" />
          <span className="sr-only">불러오는 중입니다</span>
        </span>
      </div>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" onClick={handleOpen} className={`${frame} hover:opacity-90`} title={`${document.fileName} 원본 보기`}>
      <img src={url} alt={document.fileName} onError={handleImageError} className="h-full w-full object-cover" />
    </a>
  );
};
