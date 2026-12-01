import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, FileText, FileVideo, Image, Plus, Receipt, ShieldCheck } from 'lucide-react';
import { BuildingArt, Button, FilterChip, PageSkeleton } from '@butler/ui';
import { postDocumentDownloadUrl } from '@butler/api-client';
import { DocumentViewer } from '../../../shared/documentViewer/DocumentViewer';
import { isImageDocument, isVideoDocument } from '../../../shared/documentViewer/documentFiles';
import { useDocumentUrls } from '../../../shared/documentViewer/useDocumentUrls';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetAllPropertyList } from '../../web/hooks/useGetAllPropertyList';
import { useGetPropertyDocumentBox } from '../../web/hooks/useGetPropertyDocumentBox';
import { hasUploadTarget, splitContracts, splitPropertyName } from '../../web/utils/documentBox';
import searchIcon from '../assets/icon-search.svg';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { DocumentUploadSheet } from '../components/DocumentUploadSheet/DocumentUploadSheet';
import { ALL_CATEGORY, countByCategory, describeDocument, DOCUMENT_CATEGORIES, filterDocuments, findCategory, flattenDocuments } from '../utils/documentBoxView';
import { useGoBack, useGoTo } from '../utils/navigation';

// 앱 흰 카드(design.md §7-2): 회색 바탕 위 흰 면, 모서리 20, 테두리 없음.
const CARD_CLASS = 'rounded-panel bg-surface';
// 문서 종류는 색 그림이 없어 회색 타일 + 선 아이콘(docs/24 시안 R5).
const TYPE_ICON = { REGISTRY_CERTIFICATE: ShieldCheck, SALE_CONTRACT: ShieldCheck, INSURANCE: ShieldCheck, RECEIPT: Receipt, LEASE_REPORT: Receipt };
const iconOf = (document) => (isVideoDocument(document) ? FileVideo : isImageDocument(document) ? Image : TYPE_ICON[document.documentType] ?? FileText);

// 'YYYY-MM-DD…' → '2026년 11월'. 날짜가 없으면 '날짜 없음'.
const toMonthLabel = (value) => (value ? `${value.slice(0, 4)}년 ${Number(value.slice(5, 7))}월` : '날짜 없음');
// 받은 순서(최근 순)를 지키며 올린 달마다 묶는다.
const groupByMonth = (documents) =>
  documents.reduce((groups, document) => {
    const month = toMonthLabel(document.createdAt);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(document);
    else groups.push({ month, items: [document] });
    return groups;
  }, []);

const DocumentRow = ({ document, onOpen }) => {
  const { typeLabel, date, size } = describeDocument(document);
  const Icon = iconOf(document);
  const contractLabel = document.contract?.tenantName ? `${document.contract.tenantName} 계약` : null;
  return (
    <li>
      <button type="button" onClick={() => onOpen(document)} className="grid w-full grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-3 py-2 text-left">
        <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2 text-ink-2">
          <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-medium text-ink">{document.fileName}</span>
          <span className="block truncate font-num text-m-label tabular-nums text-ink-3">{[typeLabel, contractLabel, date, size].filter(Boolean).join(' · ')}</span>
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
      </button>
    </li>
  );
};

// 흰 카드 하나: 첫 줄 검색 → 올린 달마다 묶은 문서 줄(A-목록).
const DocumentList = ({ documents, label, emptyText, query, onQueryChange, onOpen }) => (
  <section aria-label={label} className={`${CARD_CLASS} px-4 py-3`}>
    <label className="flex h-11 items-center gap-2 rounded-input border border-dash px-3 focus-within:border-accent">
      <input
        type="search"
        aria-label="문서 이름 검색"
        placeholder="문서 이름 검색"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
      />
      <img src={searchIcon} alt="" width={18} height={18} />
    </label>
    {documents.length > 0 ? (
      <ul aria-label={`${label} 목록`}>
        {groupByMonth(documents).map((group) => (
          <li key={group.month}>
            <h3 className="pb-0.5 pt-3 font-num text-body font-semibold tabular-nums text-ink-2">{group.month}</h3>
            <ul>
              {group.items.map((document) => (
                <DocumentRow key={document.id} document={document} onOpen={onOpen} />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    ) : (
      <p className="py-8 text-center text-body text-ink-3">{emptyText}</p>
    )}
  </section>
);

// 호실 고르기 시트: 내 호실(문서 수) + 예전 호실(읽기 전용 표시). 고르면 그 호실 문서함으로.
const PropertySheet = ({ owners, formers, propertyId, onSelect, onClose }) => {
  const row = (property, index, isFormer) => {
    const { unitLabel, complexName } = splitPropertyName(property);
    const selected = property.id === propertyId;
    return (
      <li key={property.id} className="border-t border-line first:border-t-0">
        <button type="button" aria-pressed={selected} onClick={() => onSelect(property.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-ground ${isFormer ? 'opacity-50' : ''}`}>
            <BuildingArt index={index} size={32} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-card-sm ${selected ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>{unitLabel}</span>
            <span className="block truncate text-m-label text-ink-3">
              {[complexName, property.documentCount != null ? `문서 ${property.documentCount}` : null].filter(Boolean).join(' · ')}
            </span>
          </span>
          {selected && <Check size={18} className="shrink-0 text-accent" aria-hidden="true" />}
        </button>
      </li>
    );
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="호실 고르기" className="fixed inset-0 z-30 flex items-end justify-center bg-ink/45" onClick={onClose}>
      <div className="max-h-[80vh] w-full max-w-[430px] overflow-y-auto rounded-t-panel bg-surface px-5 pb-7 pt-3" onClick={(event) => event.stopPropagation()}>
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-dash" />
        <h2 className="pb-1 text-section font-bold text-ink">호실 고르기</h2>
        <ul>{owners.map((property, index) => row(property, index, false))}</ul>
        {formers.length > 0 && (
          <>
            <h3 className="pb-1 pt-4 text-body font-semibold text-ink-2">예전 호실 · 읽기 전용</h3>
            <ul>{formers.map((property, index) => row(property, owners.length + index, true))}</ul>
          </>
        )}
      </div>
    </div>
  );
};

// 임대인 앱 문서함(docs/24 시안 A-목록 + 호실 고르기). 호실 하나의 문서함이다(내 자산 → 호실 상세 → 문서에서 그 호실로 들어온다).
// 맨 위 흰 카드: 지금 호실 + [바꾸기](호실 고르기 시트) → 종류 칩(전체 · 계약서 · 등기부·인증 · 영수증 · 사진, 개수) → 흰 카드 하나에 검색 + 월별 문서.
// 웹 문서함과 같은 API(GET /properties/:propertyId/documents). category(주소의 ?type): 없거나 'all'이면 전체, 묶음 key 면 그 종류.
// 문서 삭제는 웹 문서함에서 한다. 열기: 사진·동영상은 공용 뷰어(누를 때 새 주소 — 감사), 그 밖(PDF 등)은 새 탭.
export const DocumentBoxPage = ({ propertyId, category, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack(propertyId ? 'propertyDetail' : 'buildingList', { propertyId });
  const box = useGetPropertyDocumentBox(propertyId, { onUnauthorized });
  const owners = useGetAllPropertyList('OWNER', { onUnauthorized }).data ?? [];
  const formers = useGetAllPropertyList('FORMER_OWNER', { onUnauthorized }).data ?? [];
  const urls = useDocumentUrls(postDocumentDownloadUrl);
  const [query, setQuery] = useState('');
  const [viewing, setViewing] = useState(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isPropertySheetOpen, setIsPropertySheetOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [openError, setOpenError] = useState(null);

  const data = box.data;
  const canUpload = Boolean(data && hasUploadTarget(data));
  // 상단 오른쪽 회색 알약 [+ 올리기](design.md §7-7).
  const uploadAction = canUpload ? (
    <button
      type="button"
      aria-label="문서 올리기"
      onClick={() => setIsUploadOpen(true)}
      className="flex min-h-11 items-center gap-1 rounded-full bg-surface px-3.5 text-label font-semibold text-ink"
    >
      <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
      올리기
    </button>
  ) : null;
  const backBar = { title: '문서함', onBack: goBack, action: uploadAction };

  if (!propertyId) {
    return (
      <AppTabShell backBar={{ title: '문서함', onBack: goBack }}>
        <section className={`${CARD_CLASS} flex flex-col items-center gap-3 px-5 py-10 text-center`}>
          <p className="text-body text-ink-2">문서함은 부동산마다 있어요. 내 자산에서 부동산을 골라 [문서] 탭으로 들어와 주세요.</p>
          <Button size="h44" onClick={() => goTo('buildingList')}>
            내 자산으로
          </Button>
        </section>
      </AppTabShell>
    );
  }

  if (!data) {
    return (
      <AppTabShell backBar={backBar}>
        {box.error ? <NoticeBox>{box.error.message}</NoticeBox> : <PageSkeleton variant="list" rows={4} className={`${CARD_CLASS} px-4 py-3`} />}
      </AppTabShell>
    );
  }

  const documents = flattenDocuments(data);
  const counts = countByCategory(documents);
  const keyword = query.trim();
  const selectedCategory = category && category !== ALL_CATEGORY ? category : ALL_CATEGORY;
  const listed = filterDocuments(documents, { category: selectedCategory === ALL_CATEGORY ? null : selectedCategory, query: keyword });
  const listTitle = keyword ? '검색 결과' : selectedCategory === ALL_CATEGORY ? '전체 문서' : findCategory(selectedCategory).label;
  const emptyText = keyword ? '찾는 문서가 없어요' : documents.length === 0 ? '아직 올린 문서가 없어요' : '이 종류의 문서가 없어요';
  const { unitLabel, complexName } = splitPropertyName(data.property);
  const ownerIndex = owners.findIndex((property) => property.id === propertyId);
  const artIndex = ownerIndex >= 0 ? ownerIndex : owners.length + Math.max(0, formers.findIndex((property) => property.id === propertyId));
  const contractStatus = splitContracts(data.contracts).current.length > 0 ? '계약 중' : null;

  const openCategory = (key) => goTo('documents', { propertyId, type: key }, { replace: true });
  const handleOpen = async (document) => {
    setOpenError(null);
    // 사진은 크게 보기, 동영상은 뷰어에서 재생. 그 밖(PDF 등)은 새 탭.
    if (isImageDocument(document) || isVideoDocument(document)) {
      setViewing(document);
      return;
    }
    const isOpened = await urls.open(document);
    if (!isOpened) setOpenError('문서를 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
  };
  const handleUploaded = (count) => {
    setNotice(`문서 ${count}개를 올렸어요.`);
    box.refetch();
  };

  return (
    <AppTabShell backBar={backBar}>
      <div className="flex flex-col gap-3">
        <section aria-label="지금 호실" className={`${CARD_CLASS} flex items-center gap-2.5 px-4 py-3`}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-ground">
            <BuildingArt index={artIndex} size={34} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-card font-semibold text-ink">{unitLabel}</span>
            <span className="block truncate font-num text-m-sub tabular-nums text-ink-3">{[complexName, `문서 ${documents.length}`, contractStatus].filter(Boolean).join(' · ')}</span>
          </span>
          {owners.length + formers.length > 1 && (
            <button type="button" onClick={() => setIsPropertySheetOpen(true)} className="flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-m-label font-semibold text-ink-2">
              바꾸기
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          )}
        </section>

        {notice && (
          <p role="status" className="rounded-btn bg-accent-soft px-4 py-3 text-body font-medium text-accent-strong">
            {notice}
          </p>
        )}
        {box.error && <NoticeBox>{box.error.message}</NoticeBox>}
        {openError && <NoticeBox>{openError}</NoticeBox>}

        <div role="group" aria-label="문서 종류" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <FilterChip onGround selected={selectedCategory === ALL_CATEGORY} onClick={() => openCategory(ALL_CATEGORY)}>
            전체 <b className="font-num font-bold tabular-nums">{documents.length}</b>
          </FilterChip>
          {DOCUMENT_CATEGORIES.map((item) => (
            <FilterChip key={item.key} onGround selected={selectedCategory === item.key} onClick={() => openCategory(item.key)}>
              {item.label} <b className="font-num font-bold tabular-nums">{counts[item.key]}</b>
            </FilterChip>
          ))}
        </div>

        <DocumentList documents={listed} label={listTitle} emptyText={emptyText} query={query} onQueryChange={setQuery} onOpen={handleOpen} />

        <p className="px-1 text-m-label text-ink-3">하우스 로그·수리 요청에 붙인 사진은 각 기록에서 봐요. 문서 삭제는 웹 문서함에서 할 수 있어요.</p>
      </div>

      {isPropertySheetOpen && (
        <PropertySheet
          owners={owners}
          formers={formers}
          propertyId={propertyId}
          onClose={() => setIsPropertySheetOpen(false)}
          onSelect={(id) => {
            setIsPropertySheetOpen(false);
            goTo('documents', { propertyId: id }, { replace: true });
          }}
        />
      )}
      {isUploadOpen && (
        <DocumentUploadSheet box={data} onClose={() => setIsUploadOpen(false)} onUploaded={handleUploaded} onUnauthorized={onUnauthorized} />
      )}
      {viewing && <DocumentViewer documents={[viewing]} urls={urls} onClose={() => setViewing(null)} />}
    </AppTabShell>
  );
};
