import { useEffect, useMemo, useState } from 'react';
import { DocumentViewer } from './DocumentViewer';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { formatBytes, getFileBadge, isVideoDocument, splitDocuments } from './documentFiles';
import { useDocumentUrls } from './useDocumentUrls';

const PhotoTile = ({ document, number, entry, onOpen, onError, height, fit = 'object-cover' }) => (
  <button
    type="button"
    aria-label={`사진 ${number} 크게 보기`}
    onClick={onOpen}
    className={`relative overflow-hidden rounded-input border border-dash bg-surface-2 ${height}`}
  >
    {entry?.url && entry.status !== 'error' && (
      <img src={entry.url} alt="" draggable={false} onError={onError} className={`h-full w-full ${fit}`} loading="lazy" />
    )}
    <span className="absolute bottom-1 right-1 rounded bg-ink/70 px-1 font-num text-[10px] tabular-nums text-white">{number}</span>
    <span className="sr-only">{document.fileName}</span>
  </button>
);

// 공유된 계약서(시안 B3 · E2): PDF 등 파일은 줄로 [열기](동영상은 [재생] → 뷰어에서 재생), 사진은 3칸 격자 → 누르면 전체 화면 뷰어(B4).
// 보기만 한다(올리기 없음, 결정 4). fetchUrl(documentId) 는 화면마다 다르다(초대 확인 세션 주소 · 로그인 문서 주소).
// variant: 'inline'(B3, 카드 하나 안에) | 'cards'(E2, 파일·사진 칸을 각각 카드로)
// inlineClassName: inline 카드 모양을 바꿀 때(앱 C안 흰 카드 등). 주지 않으면 지금 모양.
// photoLayout: 'grid'(앱, 3칸 격자 · 칸을 채움) | 'whole'(넓은 화면, 128 정사각 칸을 줄 바꿈하며 놓고 사진 전체를 보임 · #414)
// viewer: 'app'(어두운 전체 화면 뷰어) | 'web'(PC 웹 흰 미리보기 팝업, [저장]만 · #456 관리자 첨부)
// resourceType: viewer 'web' 에서 파일이 붙은 곳(예: 'TICKET'). 감사 대상이 아니면 팝업이 썸네일 주소를 다시 쓴다(#465).
export const SharedDocuments = ({
  documents,
  fetchUrl,
  variant = 'inline',
  title,
  inlineClassName = 'rounded-card border border-line bg-surface p-3',
  photoLayout = 'grid',
  viewer = 'app',
  resourceType,
}) => {
  const urls = useDocumentUrls(fetchUrl);
  const { files, photos, ordered } = useMemo(() => splitDocuments(documents), [documents]);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [openError, setOpenError] = useState('');
  const { load } = urls;

  // 격자 썸네일 주소(THUMBNAIL — 감사하지 않음). 뷰어로 크게 볼 때 VIEW 주소를 새로 받아 감사한다.
  useEffect(() => {
    photos.forEach((photo) => load(photo.id, { purpose: 'THUMBNAIL' }));
  }, [photos, load]);

  const openFile = async (document) => {
    setOpenError('');
    const ok = await urls.open(document);
    if (!ok) setOpenError('파일을 열지 못했어요. 잠시 후 다시 시도해 주세요.');
  };

  const isCards = variant === 'cards';
  const isWhole = photoLayout === 'whole';
  const fileRows = files.map((document, position) => {
    const isVideo = isVideoDocument(document);
    return (
    <li key={document.id} className={isCards ? 'flex items-center gap-3 rounded-card border border-line bg-surface p-3' : 'flex items-center gap-3'}>
      <span
        className={`flex shrink-0 items-center justify-center rounded border border-dash font-num text-[10px] font-bold ${isVideo ? 'bg-surface-2 text-ink-2' : 'bg-crit-box text-crit-ink'} ${isCards ? 'h-10 w-8' : 'h-14 w-11'}`}
      >
        {getFileBadge(document)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold text-ink ${isCards ? 'text-body' : 'text-m-sub'}`}>{document.fileName}</span>
        <span className="font-num text-m-sub tabular-nums text-ink-3">{formatBytes(document.sizeBytes)}</span>
      </span>
      <button
        type="button"
        onClick={() => (isVideo ? setViewerIndex(position) : openFile(document))}
        aria-label={`${document.fileName} ${isVideo ? '재생' : '열기'}`}
        className={isCards ? 'h-9 rounded-btn border border-dash bg-surface px-3 text-btn-sm font-semibold text-ink hover:bg-surface-2' : 'px-1 text-m-sub font-semibold text-accent'}
      >
        {isVideo ? '재생' : '열기'}
      </button>
    </li>
    );
  });

  const photoGrid = photos.length > 0 && (
    <div className={isCards ? 'rounded-card border border-line bg-surface p-3' : files.length > 0 ? 'border-t border-line pt-3' : ''}>
      <p className="mb-2 text-m-sub text-ink-3">
        사진 <span className="font-num tabular-nums">{photos.length}</span>장 · 누르면 크게 봐요
      </p>
      <div className={isWhole ? 'flex flex-wrap gap-2' : 'grid grid-cols-3 gap-2'}>
        {photos.map((photo, position) => (
          <PhotoTile
            key={photo.id}
            document={photo}
            number={position + 1}
            entry={urls.entries[photo.id]}
            height={isWhole ? 'h-32 w-32' : isCards ? 'h-16' : 'h-[72px]'}
            fit={isWhole ? 'object-contain' : 'object-cover'}
            onOpen={() => setViewerIndex(files.length + position)}
            onError={() => urls.reportError(photo.id)}
          />
        ))}
      </div>
    </div>
  );

  return (
    <>
      {isCards ? (
        <section aria-label={title} className="space-y-3">
          <p className="text-m-sub font-semibold text-ink-2">{title}</p>
          {ordered.length === 0 && <p className="rounded-card border border-line bg-surface p-4 text-body text-ink-3">공유받은 계약서가 없어요.</p>}
          {files.length > 0 && <ul className="space-y-3">{fileRows}</ul>}
          {photoGrid}
        </section>
      ) : (
        <section aria-label={title} className={`space-y-3 ${inlineClassName}`}>
          <p className="text-m-sub font-semibold text-ink-2">
            {title} <span className="font-num tabular-nums">{ordered.length}</span>
          </p>
          {ordered.length === 0 && <p className="text-m-sub text-ink-3">함께 공유된 파일이 없어요.</p>}
          {files.length > 0 && <ul className="space-y-3">{fileRows}</ul>}
          {photoGrid}
        </section>
      )}
      {openError && (
        <p role="alert" className="text-m-sub text-crit-ink">
          {openError}
        </p>
      )}
      {viewerIndex !== null &&
        (viewer === 'web' ? (
          <DocumentPreviewModal documents={ordered} startIndex={viewerIndex} urls={urls} saveOnly resourceType={resourceType} onClose={() => setViewerIndex(null)} />
        ) : (
          <DocumentViewer documents={ordered} startIndex={viewerIndex} urls={urls} onClose={() => setViewerIndex(null)} />
        ))}
    </>
  );
};
