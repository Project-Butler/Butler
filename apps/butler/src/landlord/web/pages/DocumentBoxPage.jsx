import { useCallback, useEffect, useState } from 'react';
import { BuildingArt, Button, PageSkeleton } from '@butler/ui';
import { Building2, ChevronDown, ChevronRight, FileSignature, Lock, Plus, Upload } from 'lucide-react';
import { deleteDocument, postDocumentDownloadUrl } from '@butler/api-client';
import { DocumentBoxTable } from '../components/DocumentBoxTable/DocumentBoxTable';
import { DocumentUploadModal } from '../components/DocumentUploadModal/DocumentUploadModal';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { Modal } from '../../../shared/Modal/Modal';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetAllPropertyList } from '../hooks/useGetAllPropertyList';
import { useGetPropertyDocumentBox } from '../hooks/useGetPropertyDocumentBox';
import { isUnauthorizedError, toApiError } from '../../../shared/apiError';
import { useDocumentUrls } from '../../../shared/documentViewer/useDocumentUrls';
import { DocumentPreviewModal, isPreviewableDocument } from '../../../shared/documentViewer/DocumentPreviewModal';
import {
  describePropertyRow,
  formatContractPeriod,
  getContractGroupBadge,
  getDocumentTypeLabel,
  hasUploadTarget,
  splitContracts,
  splitPropertyName,
  splitOwnerships,
} from '../utils/documentBox';
import { formatDateKST } from '../utils/format';
import { slashDate } from '../../../shared/displayDate';

const Count = ({ children }) => <span className="font-num tabular-nums">{children}</span>;

// 왼쪽 호실 줄: 동·호(자르지 않음) / 단지명 · "문서 n · 계약 중/공실" (미인증 호실은 인증 안내 문구)
// 오른쪽 "내 호실" 회색 카드 안 줄(docs/24 시안): 건물 그림 · 동·호 / 단지명 · 문서 수. 고른 줄은 흰 면.
const PropertyRow = ({ property, artIndex, isFormer = false, isSelected, onSelect }) => {
  const { count, text } = describePropertyRow(property, { isFormer });
  const { unitLabel, complexName } = splitPropertyName(property);
  return (
    <button
      type="button"
      aria-current={isSelected ? 'true' : undefined}
      title={property.displayName}
      onClick={() => onSelect(property.id)}
      className={`-mx-2.5 flex w-[calc(100%+1.25rem)] items-center gap-2.5 rounded-btn px-2.5 py-2 text-left transition-colors ${isSelected ? 'bg-surface' : 'hover:bg-surface'}`}
    >
      <BuildingArt index={artIndex} size={30} className={isFormer ? 'opacity-50' : ''} />
      <span className="min-w-0 flex-1">
        <span className={`block whitespace-nowrap text-card-sm text-ink ${isSelected ? 'font-semibold' : 'font-medium'}`}>{unitLabel}</span>
        {complexName && <span className="block truncate text-label text-ink-3">{complexName}</span>}
        <span className="block text-label text-ink-3">
          {count !== null && (
            <>
              문서 <Count>{count}</Count> ·{' '}
            </>
          )}
          {text}
        </span>
      </span>
    </button>
  );
};

// 접고 펴는 묶음 머리(지난 계약·지난 소유 기간)
const CollapseHeader = ({ isOpen, onToggle, children }) => (
  <button
    type="button"
    aria-expanded={isOpen}
    onClick={onToggle}
    className="flex min-h-11 w-full items-center gap-2 border-t border-line py-2.5 text-left text-body text-ink-2 transition-colors hover:text-ink"
  >
    {isOpen ? <ChevronDown size={16} className="text-ink-3" aria-hidden="true" /> : <ChevronRight size={16} className="text-ink-3" aria-hidden="true" />}
    {children}
  </button>
);

// 작은 회색 알약 [+ 올리기](design.md §7-7).
const UploadButton = ({ onClick }) => (
  <button type="button" onClick={onClick} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-3.5 text-label font-semibold text-ink hover:bg-line">
    <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
    올리기
  </button>
);

// 섹션 머리(카드 없이): 제목 18/700 + 개수 + 설명, 오른쪽 버튼.
const CardHeader = ({ title, count, description, action }) => (
  <div className="flex items-center gap-3 pb-2">
    <h2 className="shrink-0 text-section font-bold text-ink">
      {title} <span className="font-num text-body font-normal tabular-nums text-ink-3">{count}</span>
    </h2>
    <p className="min-w-0 flex-1 truncate text-body text-ink-3">{description}</p>
    {action}
  </div>
);

// 계약 상태 tone → 점 색(목록 머리 안에서는 칩 대신 점 + 글자, design.md §7-4).
const BADGE_DOT = { success: 'bg-accent', warning: 'bg-warn', danger: 'bg-crit', verified: 'bg-accent', pending: 'bg-slot', default: 'bg-slot' };

// 내 소유 문서 카드. 올리기는 서버가 준 ownership.isUploadable을 따른다(2026-11-20부터 내 소유 관계면 항상 true).
const OwnershipCard = ({ box, userId, urlEntries, onOpen, onDelete, onUpload }) => {
  const { primary, past } = splitOwnerships(box.ownerships);
  const [isPastOpen, setIsPastOpen] = useState(false);
  if (!primary) return null;
  const pastDocumentCount = past.reduce((sum, ownership) => sum + ownership.documents.length, 0);
  const tableProps = { userId, urlEntries, onOpen, onDelete };

  return (
    <section aria-label="내 소유 문서">
      <CardHeader
        title="내 소유 문서"
        count={primary.documents.length}
        description="등기부·매매계약서·보험처럼 호실 자체에 대한 문서"
        action={primary.isUploadable && onUpload ? <UploadButton onClick={() => onUpload({ target: 'OWNERSHIP' })} /> : null}
      />
      {!primary.isActive && <p className="mb-2 rounded-btn bg-surface-2 px-4 py-2.5 text-label text-ink-2">소유가 끝난 호실이에요. 문서는 계속 올리고 지울 수 있어요</p>}
      {primary.documents.length > 0 ? (
        <DocumentBoxTable documents={primary.documents} {...tableProps} />
      ) : (
        <p className="border-t border-line py-5 text-body text-ink-3">아직 올린 내 소유 문서가 없어요</p>
      )}
      {past.length > 0 && (
        <>
          <CollapseHeader isOpen={isPastOpen} onToggle={() => setIsPastOpen((prev) => !prev)}>
            <span className="font-semibold">
              지난 소유 기간 <Count>{past.length}</Count>
            </span>
            <span className="text-ink-3">
              · 문서 <Count>{pastDocumentCount}</Count>
            </span>
          </CollapseHeader>
          {isPastOpen &&
            past.map((ownership) => (
              <div key={ownership.id}>
                <p className="py-2 text-label text-ink-2">
                  <span className="font-num tabular-nums">
                    {slashDate(formatDateKST(ownership.startedAt))} ~ {slashDate(formatDateKST(ownership.endedAt))}
                  </span>
                  <span className="ml-2 text-ink-3">
                    문서 <Count>{ownership.documents.length}</Count>
                  </span>
                </p>
                {ownership.documents.length > 0 ? (
                  <DocumentBoxTable documents={ownership.documents} {...tableProps} />
                ) : (
                  <p className="border-t border-line py-4 text-body text-ink-3">올린 문서가 없어요</p>
                )}
              </div>
            ))}
        </>
      )}
    </section>
  );
};

// 계약 하나의 묶음: 머리(임차인 · 기간 · 상태 · 문서 수 · [올리기] · [계약 보기]) + 문서 표
const ContractGroup = ({ contract, userId, urlEntries, onOpen, onDelete, onUpload, onNavigate, showUpload }) => {
  const badge = getContractGroupBadge(contract);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 pb-1.5 pt-3.5 text-body">
        <span className="font-semibold text-ink">{contract.tenantName}</span>
        <span className="font-num tabular-nums text-ink-2">{formatContractPeriod(contract.startDate, contract.endDate)}</span>
        <span className="inline-flex items-center gap-1.5 text-label font-semibold text-ink">
          <i aria-hidden="true" className={`h-2 w-2 rounded-full ${BADGE_DOT[badge.tone] ?? 'bg-slot'}`} />
          {badge.label}
        </span>
        <span className="text-ink-3">
          문서 <Count>{contract.documents.length}</Count>
        </span>
        <span className="ml-auto flex items-center gap-2">
          {showUpload && contract.isUploadable && onUpload && (
            <UploadButton onClick={() => onUpload({ target: 'CONTRACT', contractId: contract.id })} />
          )}
          <button
            type="button"
            onClick={() => onNavigate('contractDetail', { contractId: contract.id })}
            className="inline-flex min-h-9 items-center gap-0.5 font-bold text-accent hover:text-accent-strong"
          >
            계약 보기
            <ChevronRight size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </span>
      </div>
      {contract.documents.length > 0 ? (
        <DocumentBoxTable documents={contract.documents} contract={contract} userId={userId} urlEntries={urlEntries} onOpen={onOpen} onDelete={onDelete} />
      ) : (
        <p className="border-t border-line py-4 text-body text-ink-3">이 계약에 올린 문서가 없어요</p>
      )}
    </div>
  );
};

// 계약 문서 카드. 진행 중 계약 먼저, 지난 계약은 접힘(지난 계약·소유가 끝난 계약도 올리기, 2026-11-20)
const ContractCard = ({ box, propertyId, userId, urlEntries, onOpen, onDelete, onUpload, onNavigate }) => {
  const { current, past } = splitContracts(box.contracts);
  const [isPastOpen, setIsPastOpen] = useState(false);
  const total = box.contracts.reduce((sum, contract) => sum + contract.documents.length, 0);
  const canUploadAny = box.contracts.some((contract) => contract.isUploadable);
  const isOwnershipActive = box.ownerships.some((ownership) => ownership.isActive);
  const groupProps = { userId, urlEntries, onOpen, onDelete, onUpload, onNavigate };

  return (
    <section aria-label="계약 문서">
      <CardHeader
        title="계약 문서"
        count={total}
        description="계약서·특약, 신고필증·확정일자, 영수증, 입주·퇴거 사진"
        action={canUploadAny && onUpload ? <UploadButton onClick={() => onUpload({ target: 'CONTRACT' })} /> : null}
      />
      {box.contracts.length === 0 && (
        <EmptyState
          icon={FileSignature}
          title="등록한 계약이 없어요"
          description="계약을 등록하면 계약서와 신고필증을 이곳에 모아 둘 수 있어요."
          action={
            isOwnershipActive ? (
              <Button variant="secondary" onClick={() => onNavigate('contractRegister', { propertyId })}>
                계약 등록
              </Button>
            ) : null
          }
        />
      )}
      {current.map((contract) => (
        <ContractGroup key={contract.id} contract={contract} {...groupProps} showUpload={false} />
      ))}
      {current.length === 0 && past.length > 0 && <p className="border-t border-line py-4 text-body text-ink-3">진행 중인 계약이 없어요</p>}
      {past.length > 0 && (
        <>
          <CollapseHeader isOpen={isPastOpen} onToggle={() => setIsPastOpen((prev) => !prev)}>
            <span className="font-semibold">
              지난 계약 <Count>{past.length}</Count>건
            </span>
          </CollapseHeader>
          {isPastOpen && past.map((contract) => <ContractGroup key={contract.id} contract={contract} {...groupProps} showUpload />)}
        </>
      )}
    </section>
  );
};

// 지울 문서 확인 팝업. 서버가 거절하면(422·403) 그 message를 그대로 보여 준다(design.md 7-2).
const DeleteDocumentModal = ({ doc, onClose, onDeleted, onUnauthorized }) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await deleteDocument(doc.id);
      onDeleted();
    } catch (caught) {
      if (isUnauthorizedError(caught)) {
        onUnauthorized?.();
        return;
      }
      setError(toApiError(caught));
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      title="문서를 삭제할까요?"
      onClose={isDeleting ? () => {} : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isDeleting}>
            취소
          </Button>
          <Button onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? '삭제 중' : '삭제하기'}
          </Button>
        </>
      }
    >
      {/* 되돌릴 수 없는 행동이라 파일 이름을 굵게, 경고 줄을 Crit 글자로 둔다(버튼 색은 design.md 버튼 표 그대로). */}
      <p className="break-all text-body font-semibold text-ink">{doc.fileName}</p>
      <p className="mt-1 text-body text-crit-ink">삭제하면 되돌릴 수 없어요.</p>
      {error && <NoticeBox className="mt-4">{error.message}</NoticeBox>}
    </Modal>
  );
};

// 문서 종류별 개수(오른쪽 요약 카드). 내 소유·계약 문서를 다 센다.
const countByType = (box) => {
  const documents = [...box.ownerships.flatMap((ownership) => ownership.documents), ...box.contracts.flatMap((contract) => contract.documents)];
  const counts = new Map();
  documents.forEach((doc) => {
    const label = getDocumentTypeLabel(doc.documentType);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  });
  return { total: documents.length, rows: [...counts.entries()] };
};

// 임대인 문서함(/landlord/documents, docs/24 시안 W-목록). 위 호실 선택 → 왼쪽(내 소유 문서 · 계약 문서, 카드 없이 문서 줄) 1.95 :
// 오른쪽 회색 카드(호실 요약 · 내 호실 · 안내) 1.
// propertyId(주소의 ?propertyId)가 없거나 내 호실이 아니면 첫 호실을 골라 주소를 바꾼다. 예전 호실(FORMER_OWNER)도 같은 화면에서 연다.
// 열기: 사진·동영상·PDF는 공용 미리보기 팝업(DocumentPreviewModal), 그 밖은 useDocumentUrls의 open(새 탭).
// 어느 쪽이든 누를 때마다 새 주소를 받아 감사 줄이 사람이 연 횟수만큼 남는다. 화면을 열 때 썸네일 주소는 받지 않는다.
export const DocumentBoxPage = ({ propertyId, userId, onNavigate, onUnauthorized }) => {
  const hookOptions = { onUnauthorized };
  const ownerQuery = useGetAllPropertyList('OWNER', hookOptions);
  const formerQuery = useGetAllPropertyList('FORMER_OWNER', hookOptions);
  const owners = ownerQuery.data;
  const formers = formerQuery.data;
  const isFormerSettled = Boolean(formers || formerQuery.error);
  // 내 호실 목록만 오면 화면을 그린다. 예전 호실 목록은 내 호실이 하나도 없을 때만 기다린다(첫 호실·빈 화면을 정하려고).
  const isListReady = Boolean(owners) && (owners.length > 0 || isFormerSettled);
  const selected = [...(owners ?? []), ...(formers ?? [])].find((property) => property.id === propertyId) ?? null;
  const fallback = owners?.[0] ?? formers?.[0] ?? null;
  const isSelectedFormer = Boolean(selected && formers?.some((property) => property.id === selected.id));

  // 주소에 호실이 있으면 목록을 기다리지 않고 문서함을 함께 부른다. 두 목록이 다 왔는데 내 호실이 아니면 부르지 않는다.
  const isAllListed = Boolean(owners) && isFormerSettled;
  const boxPropertyId = selected?.id ?? (isAllListed ? null : propertyId) ?? null;
  const boxQuery = useGetPropertyDocumentBox(boxPropertyId, hookOptions);
  const { refetch: refetchBox } = boxQuery;
  const { refetch: refetchOwners } = ownerQuery;
  const { refetch: refetchFormers } = formerQuery;
  const urls = useDocumentUrls(postDocumentDownloadUrl);
  const [previewing, setPreviewing] = useState(null);

  const [notice, setNotice] = useState(null);
  const [isFormerOpen, setIsFormerOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  // 문서 올리기 팝업: null이면 닫힘, 아니면 칸의 [올리기]가 미리 고른 값({ target?, contractId? })
  const [uploadRequest, setUploadRequest] = useState(null);

  // 주소의 호실이 없거나 내 호실이 아니면 첫 호실로 바꾼다. 주소에 호실이 있었는데 내 호실이 아니면 안내를 남긴다.
  // 주소의 호실은 예전 호실일 수 있어서, 예전 호실 목록이 올 때까지는 바꾸지 않는다.
  useEffect(() => {
    if (!isListReady || !fallback || selected) return;
    if (propertyId && !isFormerSettled) return;
    if (propertyId) setNotice('찾을 수 없는 호실이라 첫 호실을 열었어요.');
    onNavigate('documents', { propertyId: fallback.id }, { replace: true });
  }, [isListReady, isFormerSettled, fallback, selected, propertyId, onNavigate]);

  const reloadAll = useCallback(() => {
    refetchBox();
    refetchOwners();
    refetchFormers();
  }, [refetchBox, refetchOwners, refetchFormers]);

  const handleSelect = (nextId) => {
    setNotice(null);
    onNavigate('documents', { propertyId: nextId });
  };

  const handleUploaded = (count) => {
    setNotice(`문서 ${count}개를 올렸어요.`);
    reloadAll();
  };

  const handleDeleted = () => {
    setDeleting(null);
    reloadAll();
  };

  if (!isListReady) {
    const error = ownerQuery.error ?? formerQuery.error;
    return (
      <div className="w-full space-y-6">
        {error ? <NoticeBox>{error.message}</NoticeBox> : <PageSkeleton variant="table" />}
      </div>
    );
  }

  if (!fallback) {
    // 안내를 본문 세로 가운데에(#458)
    return (
      <div className="flex min-h-[calc(100vh-7rem)] w-full flex-col">
        <EmptyState
          className="flex-1 justify-center"
          icon={Building2}
          title="등록한 부동산이 없어요"
          description="부동산을 등록하면 호실마다 문서를 보관할 수 있어요."
          action={<Button onClick={() => onNavigate('propertyRegister')}>부동산 등록</Button>}
        />
      </div>
    );
  }

  const box = boxQuery.data;
  const isFormerShown = isFormerOpen || isSelectedFormer;
  const cardProps = {
    box,
    propertyId: selected?.id,
    userId,
    urlEntries: urls.entries,
    // 같은 표의 파일끼리 이전·다음으로 넘겨 본다.
    onOpen: (document, documents) => (isPreviewableDocument(document) ? setPreviewing({ document, documents }) : urls.open(document)),
    onDelete: setDeleting,
    onUpload: setUploadRequest,
    onNavigate,
  };

  // 건물 그림 색은 지금 소유 호실 순서(공용 배정, index % 4). 예전 호실은 그 뒤 순서로 흐리게.
  const artIndexOf = (id) => {
    const ownerIndex = owners.findIndex((property) => property.id === id);
    return ownerIndex >= 0 ? ownerIndex : owners.length + Math.max(0, (formers ?? []).findIndex((property) => property.id === id));
  };
  const summary = box ? countByType(box) : null;
  const { unitLabel, complexName } = selected ? splitPropertyName(selected) : {};

  return (
    <div className="w-full space-y-6 pb-10">
      {/* 화면 이름은 상단 바(§6-2). 위 줄: 호실 선택 · 오른쪽 주요 버튼(셸 상단 바에는 화면별 버튼 자리가 아직 없다). */}
      <div className="flex items-center gap-3">
        <label className="relative flex h-10 w-80 max-w-full items-center gap-2 rounded-input border border-dash bg-surface px-3 focus-within:border-accent">
          {selected ? <BuildingArt index={artIndexOf(selected.id)} size={22} /> : <Building2 size={16} className="shrink-0 text-ink-3" aria-hidden="true" />}
          <select
            aria-label="호실 선택"
            value={selected?.id ?? ''}
            onChange={(event) => handleSelect(event.target.value)}
            className="min-w-0 flex-1 appearance-none truncate bg-transparent pr-6 text-body text-ink outline-none"
          >
            {!selected && <option value="">호실 선택</option>}
            {owners.map((property) => (
              <option key={property.id} value={property.id}>
                {property.displayName}
              </option>
            ))}
            {formers && formers.length > 0 && (
              <optgroup label="예전 호실">
                {formers.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.displayName}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute right-3 text-ink-3" aria-hidden="true" />
        </label>
        {box && hasUploadTarget(box) && (
          <Button size="h44" className="ml-auto" onClick={() => setUploadRequest({})}>
            <Upload size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
            문서 업로드
          </Button>
        )}
      </div>
      {notice && <NoticeBox tone="info">{notice}</NoticeBox>}
      {ownerQuery.error && <NoticeBox>{ownerQuery.error.message}</NoticeBox>}
      {formerQuery.error && <NoticeBox>{formerQuery.error.message}</NoticeBox>}

      <div className="grid grid-cols-home items-start gap-7">
        <div className="min-w-0 space-y-7">
          {/* 아직 내 호실인지 모르는 주소의 호실(예전 호실 목록 대기 중)은 오류를 보이지 않는다 */}
          {selected && boxQuery.error && <NoticeBox>{boxQuery.error.message}</NoticeBox>}
          {((boxQuery.isLoading && !box) || (!selected && !isAllListed)) && <PageSkeleton variant="table" />}
          {box && selected && (
            <>
              <OwnershipCard key={`ownership-${selected.id}`} {...cardProps} />
              <ContractCard key={`contract-${selected.id}`} {...cardProps} />
              <p className="text-label text-ink-3">줄을 누르면 사진·동영상·PDF는 미리보기, 그 밖은 새 탭으로 열려요. 하우스 로그·유지보수 요청에 붙인 사진은 각 기록에서 봐요.</p>
            </>
          )}
        </div>

        <div className="space-y-5">
          {selected && summary && (
            <section aria-label="호실 요약" className="rounded-card bg-surface-2 px-6 py-5">
              {complexName && <p className="text-label text-ink-3">{complexName}</p>}
              <h2 className="text-section font-bold text-ink">{unitLabel}</h2>
              <p className="mt-2 font-num text-kpi font-bold tabular-nums text-accent">
                {summary.total}
                <span className="ml-1 text-card-sm font-medium text-ink-2">개 문서</span>
              </p>
              {summary.rows.length > 0 && (
                <dl className="mt-2 space-y-1.5 text-body">
                  {summary.rows.map(([label, count]) => (
                    <div key={label} className="flex justify-between">
                      <dt className="text-ink-2">{label}</dt>
                      <dd className="font-num font-semibold tabular-nums text-ink">{count}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          )}
          <nav aria-label="호실" className="rounded-card bg-surface-2 px-6 py-5">
            <h2 className="pb-2 text-section font-bold text-ink">내 호실</h2>
            <div className="space-y-0.5">
              {owners.map((property) => (
                <PropertyRow key={property.id} property={property} artIndex={artIndexOf(property.id)} isSelected={property.id === selected?.id} onSelect={handleSelect} />
              ))}
            </div>
            {formers && formers.length > 0 && (
              <div className="mt-2 space-y-0.5">
                <button
                  type="button"
                  aria-expanded={isFormerShown}
                  // 예전 호실을 고른 동안에는 접지 않는다(고른 줄이 사라지지 않게).
                  disabled={isSelectedFormer}
                  onClick={() => setIsFormerOpen((prev) => !prev)}
                  className="flex min-h-11 w-full items-center gap-2 text-left text-body font-semibold text-ink-2 transition-colors hover:text-ink disabled:cursor-default"
                >
                  {isFormerShown ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  <span>
                    예전 호실 <Count>{formers.length}</Count>
                  </span>
                </button>
                {isFormerShown &&
                  formers.map((property) => (
                    <PropertyRow key={property.id} property={property} artIndex={artIndexOf(property.id)} isFormer isSelected={property.id === selected?.id} onSelect={handleSelect} />
                  ))}
              </div>
            )}
          </nav>
          <p className="flex items-start gap-2 px-1 text-label text-ink-3">
            <Lock size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>문서는 나만 봐요. 초대에서 고른 계약 문서만 임차인이 봐요. 호실을 팔아도 다음 소유자에게 넘어가지 않고, 열 때마다 기록이 남아요.</span>
          </p>
        </div>
      </div>

      {uploadRequest && box && (
        <DocumentUploadModal
          box={box}
          propertyName={box.property.displayName}
          initialTarget={uploadRequest.target}
          initialContractId={uploadRequest.contractId}
          onClose={() => setUploadRequest(null)}
          onUploaded={handleUploaded}
          onUnauthorized={onUnauthorized}
        />
      )}
      {previewing && (
        <DocumentPreviewModal
          documents={previewing.documents ?? [previewing.document]}
          startIndex={Math.max(0, (previewing.documents ?? []).findIndex((item) => item.id === previewing.document.id))}
          urls={urls}
          onClose={() => setPreviewing(null)}
        />
      )}
      {deleting && <DeleteDocumentModal doc={deleting} onClose={() => setDeleting(null)} onDeleted={handleDeleted} onUnauthorized={onUnauthorized} />}
    </div>
  );
};
