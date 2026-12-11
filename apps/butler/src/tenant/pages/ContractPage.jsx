import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { BuildingArt, Button, Card, MobileFormLayout, PageSkeleton } from '@butler/ui';
import { getDocumentList, postDocumentDownloadUrl } from '@butler/api-client';
import { ContractStatusText } from '../../shared/ContractStatusText';
import { daysBetween, formatSlashDate, formatManwon, formatPeriod, formatRentDay, getLeaseTypeLabel, getTenantEndedNotice, getTodayKST, isEndedByOwnership } from '../../shared/contractFormat';
import { NoticeBox } from '../../shared/NoticeBox';
import { SharedDocuments } from '../../shared/documentViewer/SharedDocuments';
import { useGetContract } from '../../shared/useGetContract';
import { useLoad } from '../hooks/useLoad';
import { HOME_PATH } from '../routes';
import { isEndedContract, toContractTerms } from '../utils/home';

// 공유받은 계약서는 계약당 10개까지라 한 쪽으로 받는다.
const DOCUMENT_PAGE_SIZE = 50;

// 키-값 한 줄(design.md §7-3): 왼쪽 회색 이름, 오른쪽 굵은 값. 첫 줄 말고는 위에 가는 선.
const Row = ({ label, children, first = false, numeric = true }) => (
  <div className={`flex items-center justify-between gap-3 py-2.5 text-card-sm ${first ? '' : 'border-t border-line'}`}>
    <dt className="shrink-0 text-ink-3">{label}</dt>
    <dd className={`text-right font-semibold text-ink ${numeric ? 'font-num tabular-nums' : ''}`}>{children}</dd>
  </div>
);

// 머리 카드: 건물 타일 + 호실 + ● 상태 · 유형.
const ContractHead = ({ contract }) => (
  <Card tone="app">
    <div className="flex items-center gap-3 py-1">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-ground">
        <BuildingArt index={0} size={32} />
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-m-card font-bold text-ink">{contract.property?.displayName}</h2>
        <p className="text-m-label text-ink-3">
          <ContractStatusText contract={contract} className="text-m-label" /> · {getLeaseTypeLabel(contract.leaseType)}
        </p>
      </div>
    </div>
  </Card>
);

// 계약 조건 카드: 보증금 · 월세(입금일) · 기간 · 남은 기간 · 해지일 · 해지 사유 · 끝난 날 · 임대인.
// 전세는 월세 줄이 없고, 끝난 계약은 남은 기간 줄이 없다. 기간은 계약서대로 두고,
// 해지된 계약은 해지일(·사유) 줄을, 매도·집주인 변경 등으로 소유 관계가 끝난 계약은 끝난 날 줄을 더한다.
const ContractConditions = ({ contract }) => {
  const terms = toContractTerms(contract);
  const rentDay = formatRentDay(terms.rentPaymentDay);
  const daysLeft = isEndedContract(contract) ? null : daysBetween(getTodayKST(), terms.endDate);
  const isTerminated = contract.status === 'TERMINATED' && Boolean(contract.terminatedOn);
  const ownershipEndedOn = isEndedByOwnership(contract) ? contract.ownershipEndedOn : null;
  return (
    <section aria-label="계약 조건" className="rounded-panel bg-surface px-4 py-3">
      <h2 className="pb-1 pt-1 text-section font-bold text-ink">계약 조건</h2>
      <dl>
        <Row label="보증금" first>
          {formatManwon(terms.deposit)}
        </Row>
        {terms.leaseType === 'MONTHLY' && (
          <Row label="월세">
            {formatManwon(terms.monthlyRent)}
            {rentDay && ` · ${rentDay}`}
          </Row>
        )}
        <Row label="기간">{formatPeriod(terms.startDate, terms.endDate)}</Row>
        {daysLeft != null && daysLeft >= 0 && <Row label="남은 기간">{daysLeft.toLocaleString('ko-KR')}일</Row>}
        {isTerminated && <Row label="해지일">{formatSlashDate(contract.terminatedOn)}</Row>}
        {isTerminated && contract.terminationReason && (
          <Row label="해지 사유" numeric={false}>
            {contract.terminationReason}
          </Row>
        )}
        {ownershipEndedOn && <Row label="끝난 날">{formatSlashDate(ownershipEndedOn)}</Row>}
        {terms.landlordName && (
          <Row label="임대인" numeric={false}>
            {terms.landlordName}
          </Row>
        )}
      </dl>
    </section>
  );
};

// 임차인 계약서(docs/25 시안 A-상세): 머리 카드 · 계약 조건 카드 · 공유받은 계약서(파일 줄 + 사진 3칸 격자 → 뷰어 B4).
// 임대인 서류함의 다른 서류·메모는 보이지 않는다(서버 정책). 보기만 하고 올리지 않는다(결정 4).
export const ContractPage = ({ onUnauthorized }) => {
  const { contractId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // 홈 카드·계약 목록(#460)·알림 어디서 왔든 온 곳으로 돌아간다. 주소로 바로 들어왔으면(앞 화면 없음) 홈으로.
  const goBack = () => (location.key === 'default' ? navigate(HOME_PATH, { replace: true }) : navigate(-1));
  const contract = useGetContract(contractId, { onUnauthorized });
  const documents = useLoad(
    contractId ? `contract-documents:${contractId}` : null,
    () => getDocumentList({ resourceType: 'CONTRACT', resourceId: contractId, size: DOCUMENT_PAGE_SIZE }).then((body) => body.data ?? []),
    { onUnauthorized },
  );

  return (
    <MobileFormLayout shell="tenant" topBar={{ title: '내 계약', onBack: goBack }}>
      {contract.isLoading && (
        <PageSkeleton variant="detail" />
      )}
      {contract.error && (
        <Card tone="app">
          <p role="alert" className="text-body text-crit-ink">
            {contract.error.status === 404 ? '계약을 찾을 수 없어요.' : contract.error.message}
          </p>
          {contract.error.status !== 404 && (
            <Button variant="secondary" size="h44" className="mt-3 w-full" onClick={contract.refetch}>
              다시 불러오기
            </Button>
          )}
        </Card>
      )}
      {contract.data && (
        <>
          {isEndedByOwnership(contract.data) && <NoticeBox tone="warn">{getTenantEndedNotice(contract.data.endReason)}</NoticeBox>}
          <ContractHead contract={contract.data} />
          <ContractConditions contract={contract.data} />
          {documents.isLoading && (
            <PageSkeleton variant="text" rows={2} />
          )}
          {documents.error && (
            <p role="alert" className="text-m-sub text-crit-ink">
              {documents.error.message}
            </p>
          )}
          {documents.data && <SharedDocuments title="공유받은 계약서" documents={documents.data} fetchUrl={postDocumentDownloadUrl} inlineClassName="rounded-panel bg-surface p-4" />}
        </>
      )}
    </MobileFormLayout>
  );
};
