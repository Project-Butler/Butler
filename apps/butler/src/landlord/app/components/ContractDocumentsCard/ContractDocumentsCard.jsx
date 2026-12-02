// Created: 2026-12-03
// 임대인 앱 계약 관리(M07)의 [첨부 문서] 카드. 이 계약에 올린 문서(GET /documents?resourceType=CONTRACT&resourceId)를
// 최근 순으로 PREVIEW_SIZE개까지 문서함과 같은 줄 모양(종류 · 올린 날 · 크기)으로 보여 주고, 누르면 문서함처럼 연다
// (사진·동영상은 뷰어로 크게, 그 밖(PDF 등)은 새 탭). 올리기는 [문서함에서 보기]로 이 호실 문서함에 가서 한다.
// 줄 모양은 앱 문서함(DocumentBoxPage)의 DocumentRow 와 같게 맞췄다(그 파일은 건드리지 않음 — 나중에 하나로 합칠 수 있다).
import { useState } from 'react';
import { ChevronRight, FileText, FileVideo, Image, Receipt, ShieldCheck } from 'lucide-react';
import { PageSkeleton } from '@butler/ui';
import { postDocumentDownloadUrl } from '@butler/api-client';
import { DocumentViewer } from '../../../../shared/documentViewer/DocumentViewer';
import { isImageDocument, isVideoDocument } from '../../../../shared/documentViewer/documentFiles';
import { useDocumentUrls } from '../../../../shared/documentViewer/useDocumentUrls';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { useGetContractDocumentList } from '../../../web/hooks/useGetContractDocumentList';
import { describeDocument } from '../../utils/documentBoxView';

const PREVIEW_SIZE = 3;
// 문서함과 같은 종류 아이콘(회색 타일 + 선 아이콘)
const TYPE_ICON = { REGISTRY_CERTIFICATE: ShieldCheck, SALE_CONTRACT: ShieldCheck, INSURANCE: ShieldCheck, RECEIPT: Receipt, LEASE_REPORT: Receipt };
const iconOf = (document) => (isVideoDocument(document) ? FileVideo : isImageDocument(document) ? Image : (TYPE_ICON[document.documentType] ?? FileText));
const byCreatedAtDesc = (a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

const DocumentRow = ({ document, onOpen }) => {
  const { typeLabel, date, size } = describeDocument(document);
  const Icon = iconOf(document);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(document)}
        className="grid w-full grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-3 border-t border-line py-2.5 text-left"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2 text-ink-2">
          <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-medium text-ink">{document.fileName}</span>
          <span className="block truncate font-num text-m-label tabular-nums text-ink-3">{[typeLabel, date, size].filter(Boolean).join(' · ')}</span>
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
      </button>
    </li>
  );
};

// className: 계약 화면의 카드 틀(테두리 카드)을 받는다. onOpenBox: 이 호실 문서함으로.
export const ContractDocumentsCard = ({ contractId, className, onOpenBox, onUnauthorized }) => {
  const list = useGetContractDocumentList(contractId, { onUnauthorized });
  const urls = useDocumentUrls(postDocumentDownloadUrl);
  const [viewing, setViewing] = useState(null);
  const [openError, setOpenError] = useState(null);
  const documents = [...(list.data ?? [])].sort(byCreatedAtDesc);

  const handleOpen = async (document) => {
    setOpenError(null);
    if (isImageDocument(document) || isVideoDocument(document)) {
      setViewing(document);
      return;
    }
    const isOpened = await urls.open(document);
    if (!isOpened) setOpenError('문서를 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
  };

  return (
    <section aria-labelledby="contract-documents-title" className={`${className} flex flex-col px-4 pb-2 pt-3`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="contract-documents-title" className="text-m-card font-semibold text-ink">
          첨부 문서
          {documents.length > 0 && <span className="ml-1 font-num text-m-sub font-normal tabular-nums text-ink-3">{documents.length}</span>}
        </h2>
        <button type="button" onClick={onOpenBox} className="flex min-h-11 items-center text-body text-ink-3">
          문서함에서 보기
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      {openError && <NoticeBox className="mb-2">{openError}</NoticeBox>}
      {list.error && !list.data && <NoticeBox className="mb-2">{list.error.message}</NoticeBox>}
      {!list.data && !list.error && <PageSkeleton variant="text" rows={2} className="py-2" />}
      {list.data && documents.length === 0 && <p className="pb-2 text-m-sub text-ink-3">아직 이 계약에 올린 문서가 없어요</p>}
      {documents.length > 0 && (
        <ul aria-label="이 계약의 문서">
          {documents.slice(0, PREVIEW_SIZE).map((document) => (
            <DocumentRow key={document.id} document={document} onOpen={handleOpen} />
          ))}
        </ul>
      )}
      {viewing && <DocumentViewer documents={[viewing]} urls={urls} onClose={() => setViewing(null)} />}
    </section>
  );
};
