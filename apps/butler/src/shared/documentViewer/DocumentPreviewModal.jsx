import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, FileVideo, Image as ImageIcon } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { Modal } from '../Modal/Modal';
import { isImageDocument, isPdfDocument, isVideoDocument, VIDEO_URL_FRESH_MS } from './documentFiles';
import { formatFileSize } from '../upload/attachment';
import { PANEL_EXTRA, PREVIEW_PLACEHOLDER, fitPreviewSize, previewBoxFor } from './previewSize';

// 팝업으로 미리 볼 수 있는 파일: 브라우저가 그리는 사진(JPG·PNG·WEBP·GIF), 동영상(MP4·MOV), PDF. HEIC 등은 새 탭으로 연다.
export const isPreviewableDocument = (document) => isImageDocument(document) || isVideoDocument(document) || isPdfDocument(document);

const ICONS = { image: ImageIcon, video: FileVideo, pdf: FileText };
const kindOf = (document) => (isImageDocument(document) ? 'image' : isVideoDocument(document) ? 'video' : 'pdf');

// 이전 · 다음: 둥근 바탕 없이 흰 화살표(밝은 사진 위에서도 보이게 그림자). 관리자 첨부 · 문서함 모두 같은 모양(#462).
const NAV_ARROW =
  'absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)] transition-opacity hover:opacity-80 disabled:opacity-30';

const readPreviewBox = () => {
  const rem = Number.parseFloat(window.getComputedStyle(window.document.documentElement).fontSize) || 16;
  return previewBoxFor(window.innerWidth, window.innerHeight, rem);
};

// 창 크기가 바뀌면 최대 칸도 다시 구한다.
const usePreviewBox = () => {
  const [box, setBox] = useState(readPreviewBox);
  useEffect(() => {
    const handleResize = () => setBox(readPreviewBox());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  return box;
};

// PC 웹 공용 미리보기 팝업(임대인 문서함, 관리자 첨부). 사진 · 동영상 · PDF를 같은 흰 팝업에 보여 준다.
//   - document: 한 파일만, documents + startIndex: 여러 파일을 이전 · 다음(← · →)으로 넘긴다(팝업으로 볼 수 있는 파일만 넘긴다).
//   - 사진 · 동영상(#462): 칸을 파일 크기에 딱 맞추고 팝업 폭도 따라 줄인다(previewSize.js). 작은 파일은 최소 폭까지 키운다.
//     크기를 알기 전(불러오는 중) · 열지 못함은 자리 칸(480 × 360). 넘길 때 크기가 다르면 팝업 크기도 바뀐다.
//   - 사진: 누르면 원래 크기(맞춘 칸 안에서 스크롤로 보기) ↔ 맞춤을 바꾼다.
//   - 동영상: 브라우저 기본 컨트롤로 재생. PDF: 브라우저 내장 PDF 뷰어, 칸은 지금 크기(최대 칸) 그대로.
//   - 열 때(넘길 때) 그 파일 하나의 새 주소를 받는다(감사 1줄 = 연 횟수). 옆 파일 주소는 미리 받지 않는다.
//   - Esc는 이 팝업만 닫는다(다른 팝업 위에서 열려도 뒤 팝업까지 닫히지 않게 window 캡처 단계에서 먼저 받는다).
//   - saveOnly(관리자 첨부, #456): 버튼은 [저장]만(원래 크기 · 새 탭 없음), 사진을 눌러 원래 크기로 바꾸지 않는다.
//   - 사진 · 동영상을 그리지 못하면 "파일을 열지 못했어요"를 보인다.
// urls: useDocumentUrls 결과(load · open · save).
export const DocumentPreviewModal = ({ document, documents, startIndex = 0, urls, onClose, saveOnly = false }) => {
  const list = documents?.length ? documents.filter(isPreviewableDocument) : [document];
  const [index, setIndex] = useState(() => {
    const start = documents?.length ? list.findIndex((item) => item.id === documents[startIndex]?.id) : 0;
    return Math.max(0, start);
  });
  const current = list[Math.min(index, list.length - 1)];
  const total = list.length;
  const kind = kindOf(current);
  const [preview, setPreview] = useState({ id: null, status: 'loading', url: null });
  const [isActualSize, setIsActualSize] = useState(false);
  // 주소는 받았는데 사진 · 동영상을 그리지 못한 파일 id
  const [brokenId, setBrokenId] = useState(null);
  // 그린 파일의 원래 크기(사진 naturalWidth · 동영상 videoWidth)
  const [natural, setNatural] = useState({ id: null, width: 0, height: 0 });
  const box = usePreviewBox();
  const { load } = urls;

  const goTo = useCallback((next) => {
    setIndex((prev) => Math.min(total - 1, Math.max(0, typeof next === 'function' ? next(prev) : next)));
    setIsActualSize(false);
  }, [total]);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onCloseRef.current();
      } else if (event.key === 'ArrowLeft' && total > 1) {
        goTo((prev) => prev - 1);
      } else if (event.key === 'ArrowRight' && total > 1) {
        goTo((prev) => prev + 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [goTo, total]);

  useEffect(() => {
    let isActive = true;
    setPreview({ id: current.id, status: 'loading', url: null });
    // force: 다시 열어도 새 주소를 받는다(열 때마다 감사). 동영상 주소는 60분 유효.
    load(current.id, { force: true, freshMs: isVideoDocument(current) ? VIDEO_URL_FRESH_MS : undefined }).then((url) => {
      if (isActive) setPreview({ id: current.id, status: url ? 'ready' : 'error', url });
    });
    return () => {
      isActive = false;
    };
  }, [current, load]);

  const broken = brokenId === current.id;
  const ready = preview.id === current.id && preview.status === 'ready' && !broken;
  const failed = (preview.id === current.id && preview.status === 'error') || broken;
  const isPdf = kind === 'pdf';
  const sized = ready && !isPdf && natural.id === current.id && natural.width > 0;
  const fit = fitPreviewSize(sized ? natural : null, box);

  const handleSized = (width, height) => {
    // 크기를 못 읽는 파일(영상 트랙 없음 등)은 자리 칸 비율로 둔다.
    setNatural({ id: current.id, width: width || PREVIEW_PLACEHOLDER.width, height: height || PREVIEW_PLACEHOLDER.height });
  };
  const markBroken = () => setBrokenId(current.id);

  const openInTab = () => {
    // 받은 주소가 있으면 그대로 쓰고(새 감사 없음), 실패했으면 새로 받아 연다.
    if (ready) window.open(preview.url, '_blank', 'noopener,noreferrer');
    else urls.open(current);
  };

  const navButtons = total > 1 && (
    <>
      <button type="button" aria-label="이전 파일" onClick={() => goTo(index - 1)} disabled={index === 0} className={`${NAV_ARROW} left-2`}>
        <ChevronLeft size={32} />
      </button>
      <button type="button" aria-label="다음 파일" onClick={() => goTo(index + 1)} disabled={index === total - 1} className={`${NAV_ARROW} right-2`}>
        <ChevronRight size={32} />
      </button>
    </>
  );

  // 크기를 알기 전에는 보이지 않게 그려 두고(같은 요소가 이어서 보인다) 자리 칸에 불러오는 중을 보인다.
  const hiddenUntilSized = sized ? '' : 'pointer-events-none absolute left-0 top-0 opacity-0';
  const mediaStyle = sized ? { width: fit.width, height: fit.height } : undefined;
  const subtitle = [total > 1 ? `${index + 1} / ${total}` : null, formatFileSize(current.sizeBytes)].filter(Boolean).join(' · ');

  return (
    <Modal
      title={current.fileName}
      subtitle={subtitle}
      icon={ICONS[kind]}
      iconTone="mute"
      size="xl"
      width={isPdf ? undefined : fit.frameWidth + PANEL_EXTRA}
      onClose={onClose}
      footer={
        <>
          {!saveOnly && kind === 'image' && sized && (
            <Button variant="secondary" size="h44" onClick={() => setIsActualSize((prev) => !prev)}>
              {isActualSize ? '화면에 맞추기' : '원래 크기'}
            </Button>
          )}
          <Button variant="secondary" size="h44" onClick={() => urls.save(current)} disabled={!ready && !failed}>
            <Download size={16} className="-ml-0.5 mr-1.5 inline-block align-[-3px]" aria-hidden="true" />
            저장
          </Button>
          {!saveOnly && (
            <Button variant="secondary" size="h44" onClick={openInTab}>
              <ExternalLink size={16} className="-ml-0.5 mr-1.5 inline-block align-[-3px]" aria-hidden="true" />
              새 탭에서 열기
            </Button>
          )}
        </>
      }
    >
      {/* PDF 는 최대 칸(팝업 머리 · 버튼 줄 · 여백을 뺀 높이, 최대 70vh). 사진 · 동영상은 파일 크기에 맞춘 칸(선 1 ×2 포함). */}
      <div
        data-testid="preview-frame"
        className={`relative mx-auto flex max-w-full items-center justify-center overflow-hidden rounded-input border border-dash bg-surface-2 ${isPdf ? 'h-[min(70vh,calc(100vh-17rem))] w-full' : ''}`}
        style={isPdf ? undefined : { width: fit.frameWidth + 2, height: fit.height + 2 }}
      >
        {navButtons}
        {!failed && !sized && !(isPdf && ready) && <PageSkeleton variant="detail" className="w-full p-4" />}
        {failed && <p className="text-body text-ink-3">파일을 열지 못했어요</p>}
        {ready && kind === 'image' && (saveOnly || !sized) && (
          <img
            src={preview.url}
            alt={current.fileName}
            onLoad={(event) => handleSized(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
            onError={markBroken}
            style={mediaStyle}
            className={`block max-w-none ${hiddenUntilSized}`}
          />
        )}
        {ready && kind === 'image' && !saveOnly && sized &&
          (isActualSize ? (
            <div className="h-full w-full overflow-auto">
              <button type="button" onClick={() => setIsActualSize(false)} className="block cursor-zoom-out" aria-label="화면에 맞추기">
                <img src={preview.url} alt={current.fileName} className="max-w-none" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setIsActualSize(true)} className="block cursor-zoom-in" aria-label="원래 크기로 보기">
              <img src={preview.url} alt={current.fileName} style={mediaStyle} className="block max-w-none" />
            </button>
          ))}
        {ready && kind === 'video' && (
          <video
            key={current.id}
            src={preview.url}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => handleSized(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
            onError={markBroken}
            style={mediaStyle}
            className={`block bg-ink ${hiddenUntilSized}`}
          >
            동영상을 재생할 수 없어요. [저장]으로 내려받아 보세요.
          </video>
        )}
        {ready && isPdf && <iframe key={current.id} title={`${current.fileName} 미리보기`} src={preview.url} className="h-full w-full bg-surface" />}
      </div>
    </Modal>
  );
};
