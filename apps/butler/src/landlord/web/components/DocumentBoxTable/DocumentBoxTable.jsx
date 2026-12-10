import { useEffect, useRef, useState } from 'react';
import { FileText, FileVideo, Image, MoreHorizontal, Receipt, ShieldCheck } from 'lucide-react';
import { formatFileSize, isVideoMimeType } from '../../../../shared/upload/attachment';
import { canDeleteDocument, getDocumentTypeLabel } from '../../utils/documentBox';
import { formatDateKST } from '../../utils/format';
import { slashDate } from '../../../../shared/displayDate';

const isImage = (doc) => doc.mimeType?.startsWith('image/');
// 문서 종류는 색 그림이 없어 회색 타일 + 선 아이콘(docs/24 시안 R5). 사진·동영상은 형식 아이콘.
const TYPE_ICON = { REGISTRY_CERTIFICATE: ShieldCheck, SALE_CONTRACT: ShieldCheck, INSURANCE: ShieldCheck, RECEIPT: Receipt, LEASE_REPORT: Receipt };
const iconOf = (doc) => (isVideoMimeType(doc.mimeType) ? FileVideo : isImage(doc) ? Image : TYPE_ICON[doc.documentType] ?? FileText);
// 'application/pdf' → 'PDF', 사진 → '사진'
const formatKind = (doc) => (isImage(doc) ? '사진' : isVideoMimeType(doc.mimeType) ? '동영상' : (doc.mimeType?.split('/')[1] ?? '파일').toUpperCase());

// 더 보기 메뉴: 이름 보기 · 삭제(올린 본인만, 조건은 documentBox.canDeleteDocument). 그림자 없이 border-dash + bg-surface로 면을 나눈다.
const RowMenu = ({ doc, canDelete, onDelete }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState('menu');
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggle = () => {
    setView('menu');
    setIsOpen((prev) => !prev);
  };

  const itemClass = 'flex min-h-11 w-full items-center rounded-input px-3 text-left text-body text-ink transition-colors hover:bg-surface-2';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-label={`${doc.fileName} 더 보기`}
        aria-expanded={isOpen}
        onClick={toggle}
        className="flex h-11 w-11 items-center justify-center rounded-input text-ink-3 transition-colors hover:bg-surface hover:text-ink"
      >
        <MoreHorizontal size={18} />
      </button>
      {isOpen && (
        <div className="absolute right-0 top-full z-10 mt-1 w-64 rounded-input border border-dash bg-surface p-1">
          {view === 'menu' ? (
            <>
              <button type="button" className={itemClass} onClick={() => setView('info')}>
                이름 보기
              </button>
              {canDelete && (
                <button
                  type="button"
                  className={`${itemClass} text-crit-ink`}
                  onClick={() => {
                    setIsOpen(false);
                    onDelete(doc);
                  }}
                >
                  삭제
                </button>
              )}
            </>
          ) : (
            <dl className="space-y-2 px-3 py-2.5 text-body">
              <div>
                <dt className="text-sub text-ink-3">이름</dt>
                <dd className="break-all text-ink">{doc.fileName}</dd>
              </div>
              <div className="flex gap-4">
                <div>
                  <dt className="text-sub text-ink-3">크기</dt>
                  <dd className="font-num tabular-nums text-ink">{formatFileSize(doc.sizeBytes)}</dd>
                </div>
                <div>
                  <dt className="text-sub text-ink-3">올린 날</dt>
                  <dd className="font-num tabular-nums text-ink">{slashDate(formatDateKST(doc.createdAt))}</dd>
                </div>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
};

// 문서 줄 목록(docs/24 시안 W-목록, design.md §7-3 웹 줄): 타일 · 파일 이름/형식·크기 · 종류 · 올린 날 · 더 보기.
// 줄을 누르면 연다(따로 [열기] 버튼 없음). 고른 줄·hover 는 회색 면.
// contract: 계약 문서 목록이면 그 계약(삭제 조건 판단용), 내 소유 문서면 생략. urlEntries: useDocumentUrls의 entries(열기 상태).
export const DocumentBoxTable = ({ documents, userId, urlEntries, onOpen, onDelete }) => (
  <ul>
    {documents.map((doc) => {
      const status = urlEntries[doc.id]?.status;
      const isOpening = status === 'loading';
      const Icon = iconOf(doc);
      // 줄 어디를 눌러도 연다. 키보드는 파일 이름 버튼(Enter·Space)으로 열고, 그 클릭도 줄로 올라와 한 번만 연다.
      const handleRowClick = () => {
        if (!isOpening) onOpen(doc, documents);
      };
      return (
        <li
          key={doc.id}
          onClick={handleRowClick}
          className={`-mx-2 grid grid-cols-[40px_minmax(0,1fr)_8.5rem_4rem_2.75rem] items-center gap-4 rounded-btn border-t border-line px-2 py-2.5 transition-colors hover:border-transparent hover:bg-surface-2 ${
            isOpening ? 'cursor-progress' : 'cursor-pointer'
          }`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2 text-ink-2">
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <button
              type="button"
              aria-label={`${doc.fileName} 열기`}
              aria-busy={isOpening}
              className="block max-w-full truncate rounded-input text-left text-card-sm font-semibold text-ink"
              title={doc.fileName}
            >
              {doc.fileName}
            </button>
            <span className="block font-num text-label tabular-nums text-ink-3">
              {isOpening ? '여는 중' : status === 'error' ? '파일을 열지 못했어요' : `${formatKind(doc)} · ${formatFileSize(doc.sizeBytes)}`}
            </span>
          </span>
          <span className="truncate text-label text-ink-3">{getDocumentTypeLabel(doc.documentType)}</span>
          <span className="text-right font-num text-label tabular-nums text-ink-3">{slashDate(formatDateKST(doc.createdAt)?.slice(5))}</span>
          {/* 더 보기 메뉴를 눌러도 줄 열기가 일어나지 않게 막는다. */}
          <span className="text-right" onClick={(event) => event.stopPropagation()}>
            <RowMenu doc={doc} canDelete={canDeleteDocument(doc, { userId })} onDelete={onDelete} />
          </span>
        </li>
      );
    })}
  </ul>
);
