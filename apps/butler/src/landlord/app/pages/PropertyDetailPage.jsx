import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, MessageCircle } from 'lucide-react';
import { Badge, Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetComplex } from '../../web/hooks/useGetComplex';
import { useGetContractList } from '../../web/hooks/useGetContractList';
import { useGetLatestOwnershipVerification } from '../../web/hooks/useGetLatestOwnershipVerification';
import { getPreviousOwnerContractMessage, useGetPreviousOwnerContractNotice } from '../../web/hooks/useGetPreviousOwnerContractNotice';
import { useGetManagementLogList } from '../../web/hooks/useGetManagementLogList';
import { useGetOwnershipRenewalNoticeList } from '../../web/hooks/useGetOwnershipRenewalNoticeList';
import { useGetProperty } from '../../web/hooks/useGetProperty';
import { useGetPropertyDocumentBox } from '../../web/hooks/useGetPropertyDocumentBox';
import { useGetPropertyOwnership } from '../../web/hooks/useGetPropertyOwnership';
import { useOpenThread } from '../../web/hooks/useOpenThread';
import { COMMUNITY_PATH } from '../../web/routes';
import { formatContractAmount, formatPeriod, getContractDdayBadge, getContractStatusBadge } from '../../web/utils/contract';
import { formatDateKST } from '../../web/utils/format';
import { getLogTypeLabel } from '../../web/utils/managementLog';
import { getPropertyStatusBadge } from '../../web/utils/unitListing';
import { getVerificationBadge } from '../../web/utils/verificationBadge';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { ListingCard } from '../components/ListingCard/ListingCard';
import { MoreMenu } from '../components/MoreMenu/MoreMenu';
import { OwnershipInfoCard } from '../components/OwnershipInfoCard/OwnershipInfoCard';
import { PropertyInfoCard } from '../components/PropertyInfoCard/PropertyInfoCard';
import { OwnershipEndSheet } from '../components/OwnershipEndSheet/OwnershipEndSheet';
import { TenantInviteCard } from '../components/TenantInviteCard/TenantInviteCard';
import { UnderlineTabs } from '../components/UnderlineTabs/UnderlineTabs';
import { VerificationCard } from '../components/VerificationCard/VerificationCard';
import { describeDocument, flattenDocuments } from '../utils/documentBoxView';
import { formatLogDay } from '../utils/logGroups';
import { useGoBack, useGoTo } from '../utils/navigation';
import { formatPropertySpec, getMoreMenuTargets, toSummaryStats } from '../utils/propertyView';

const CARD_CLASS = 'rounded-card border border-line bg-surface';
const CONTRACT_LIST_SIZE = 20;
const LOG_PREVIEW_SIZE = 5;
const DOCUMENT_PREVIEW_SIZE = 3;

const TAB_OPTIONS = [
  { value: 'info', label: '기본 정보' },
  { value: 'contracts', label: '계약' },
  { value: 'logs', label: '하우스 로그' },
  { value: 'documents', label: '문서' },
];

const Loading = () => (
  <PageSkeleton variant="text" rows={4} className="py-3" />
);

const EmptyText = ({ children }) => <p className="py-6 text-center text-body text-ink-3">{children}</p>;

const Stat = ({ label, value, tone }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-1">
    <span className="text-m-sub text-ink-3">{label}</span>
    <span className={`font-num text-num-lg font-bold tabular-nums ${tone === 'danger' ? 'text-crit-ink' : tone === 'verified' ? 'text-seal-ink' : 'text-ink'}`}>{value}</span>
  </div>
);

const SummaryStats = ({ contract }) => {
  const stats = toSummaryStats(contract);
  return (
    <div className="flex gap-3 border-t border-line pt-3">
      <Stat label="보증금" value={stats.deposit} />
      <Stat label="월세" value={stats.rent} />
      <Stat
        label={stats.dday.isMoveIn ? '입주까지' : '계약 만기'}
        value={stats.dday.isMoveIn ? stats.dday.shortLabel : stats.dday.label}
        tone={stats.dday.tone}
      />
    </div>
  );
};

// 지금 계약(진행·예정 중 만기가 가장 가까운 것)을 불러와 children(조회 결과)로 넘긴다.
// 지금 소유 중일 때만 그린다. 계약 목록 훅은 조건 없이 부르므로 소유 관계가 없으면 이 컴포넌트를 쓰지 않는다.
const CurrentContractLoader = ({ ownershipId, onUnauthorized, children }) => {
  const current = useGetContractList(
    { ownershipId, status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: 1 },
    { onUnauthorized },
  );
  return children(current);
};

// 지금 계약의 임차인과 대화. 임차인 계정이 연결된 계약만 대화가 열려서(아니면 422) 그때만 그린다.
// 연결되지 않은 계약은 대화 버튼 대신 초대 카드(#169)를 그린다.
const TenantChatButton = ({ contract, isOpening, error, onOpen, onInvite }) => {
  if (!contract?.tenant?.userId) return <TenantInviteCard contract={contract} onInvite={onInvite} />;
  return (
    <>
      <Button variant="secondary" size="h48" disabled={isOpening} onClick={() => onOpen(contract.id)}>
        <MessageCircle size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
        {contract.tenant.name ? `${contract.tenant.name}님과 대화` : '임차인과 대화'}
      </Button>
      {error && <NoticeBox>{error.message}</NoticeBox>}
    </>
  );
};

// [기본 정보] 권리자 인증은 건축물대장의 소유자와 대조한다(등기부는 대조하지 않는다).
// 대조 카드 날짜는 소유 관계의 인증일(verifiedAt)을 쓴다. 인증 시도 없이 인증된 호실(운영자 처리·시드)도 보이게 웹과 맞춘다.
// ownershipCards: 기본 정보 카드 아래에 두는 임대 조건·내 소유 정보 카드(내 소유 관계가 있을 때). 대조 카드는 지금 소유 중일 때만 보인다.
// 호실 정보 카드(면적·층 수정)는 저장하면 onPropertySaved 로 호실을 다시 읽는다.
const InfoTab = ({ property, complex, ownership, ownershipCards, chat, onCommunity, onPropertySaved, onUnauthorized }) => {
  const isVerified = property.myRelation?.verificationStatus === 'VERIFIED';
  const verifiedOn = ownership?.isActive && ownership.verificationStatus === 'VERIFIED' ? formatDateKST(ownership.verifiedAt) : null;
  return (
    <div className="flex flex-col gap-3">
      <PropertyInfoCard property={property} complex={complex} onSaved={onPropertySaved} onUnauthorized={onUnauthorized} />
      {ownershipCards}
      {isVerified && verifiedOn && (
        <section aria-label="건축물대장 대조 완료" className="rounded-card border border-seal bg-seal-box px-4 py-3.5">
          <h3 className="text-m-label font-semibold text-seal-ink">건축물대장 대조 완료</h3>
          <p className="mt-1 font-num text-num-sub tabular-nums text-seal-ink">인증 완료 · {verifiedOn}</p>
        </section>
      )}
      {chat}
      <button
        type="button"
        onClick={onCommunity}
        className="flex items-center justify-between gap-3 rounded-card border border-dashed border-line bg-surface-2 px-4 py-3.5 text-left"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-m-sub text-ink-3">2팀 피처 자리 · 커뮤니티</span>
          <span className="text-body font-medium text-ink-2">{property.complex.name} 단지 커뮤니티 · 실거래가 바로가기</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-ink-3" />
      </button>
    </div>
  );
};

// [계약] 이 소유 관계의 계약 전부(끝난 것 포함), 종료일 늦은 것부터.
// 인증된 소유자면 같은 호실의 인증된 다른 소유자가 등록한 계약(시작 전·진행 중)을 아래에 보기 전용으로 붙인다(#290).
const ContractsTab = ({ ownershipId, propertyId, isVerified, onOpen, onUnauthorized }) => {
  const list = useGetContractList(
    { ownershipId, includeEndedOwnership: 'true', sort: 'endDate:desc', size: CONTRACT_LIST_SIZE },
    { onUnauthorized },
  );
  const coOwnerList = useGetContractList(
    { propertyId, coOwners: 'true', status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: CONTRACT_LIST_SIZE },
    { onUnauthorized, enabled: Boolean(isVerified && propertyId) },
  );
  const coOwnerContracts = isVerified ? (coOwnerList.data?.items ?? []) : [];
  // 집을 판 이전 소유자의 진행 중 계약이 있으면 종료일만 알려 준다(#301).
  const previousOwnerNotice = useGetPreviousOwnerContractNotice(propertyId, { enabled: isVerified, onUnauthorized });
  const previousOwnerMessage = isVerified ? getPreviousOwnerContractMessage(previousOwnerNotice.data) : null;
  if (list.error && !list.data) return <NoticeBox>{list.error.message}</NoticeBox>;
  if (!list.data) return <Loading />;
  const previousOwnerBox = previousOwnerMessage && <NoticeBox tone="warn">{previousOwnerMessage}</NoticeBox>;
  const coOwnerSection = coOwnerContracts.length > 0 && (
    <section aria-label="다른 소유자가 등록한 계약" className="flex flex-col gap-2">
      <p className="text-m-sub text-ink-3">다른 소유자가 등록한 계약이에요. 보기만 할 수 있어요.</p>
      <ContractRows contracts={coOwnerContracts} onOpen={onOpen} withLandlord />
    </section>
  );
  if (list.data.items.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {previousOwnerBox}
        <EmptyText>등록한 계약이 없어요</EmptyText>
        {coOwnerSection}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {previousOwnerBox}
      <ContractRows contracts={list.data.items} onOpen={onOpen} />
      {coOwnerSection}
    </div>
  );
};

// 계약 줄 목록. withLandlord: 임대인(등록한 소유자) 이름을 함께 보여 준다(다른 소유자의 계약).
const ContractRows = ({ contracts, onOpen, withLandlord = false }) => (
  <ul aria-label={withLandlord ? '다른 소유자의 계약 목록' : '계약 목록'} className={`${CARD_CLASS} px-4`}>
    {contracts.map((contract) => {
      const status = getContractStatusBadge(contract);
      const dday = getContractDdayBadge(contract);
      return (
        <li key={contract.id} className="border-b border-line last:border-b-0">
          <button type="button" onClick={() => onOpen(contract.id)} className="flex w-full items-center gap-3 py-3 text-left">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-body font-semibold text-ink">{contract.tenantName}</span>
                <Badge mobile tone={status.tone}>{status.label}</Badge>
                {dday && (
                  <Badge tone={dday.tone} className="rounded-chip font-num tabular-nums">
                    {dday.label}
                  </Badge>
                )}
              </span>
              <span className="font-num text-num-sub tabular-nums text-ink-3">
                {formatPeriod(contract)} · {formatContractAmount(contract)}
              </span>
              {withLandlord && <span className="text-m-sub text-ink-3">등록한 소유자 · {contract.landlord?.name ?? '—'}</span>}
            </span>
            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-ink-3" />
          </button>
        </li>
      );
    })}
  </ul>
);

// [하우스 로그] 최근 기록 몇 건 + 전체 보기(호실 필터).
const LogsTab = ({ propertyId, onOpen, onAll, onUnauthorized }) => {
  const list = useGetManagementLogList({ propertyId, size: LOG_PREVIEW_SIZE }, { onUnauthorized });
  if (list.error && !list.data) return <NoticeBox>{list.error.message}</NoticeBox>;
  if (!list.data) return <Loading />;
  const logs = list.data.items;
  return (
    <div className="flex flex-col gap-3">
      {logs.length === 0 ? (
        <EmptyText>아직 하우스 로그가 없어요</EmptyText>
      ) : (
        <ul aria-label="최근 하우스 로그" className={`${CARD_CLASS} px-4`}>
          {logs.map((log) => (
            <li key={log.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => onOpen(log.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <span className="w-11 shrink-0 font-num text-num-sub tabular-nums text-ink-3">{formatLogDay(log.occurredOn)}</span>
                <span className="min-w-0 flex-1 truncate text-body text-ink">{log.title}</span>
                <Badge mobile>{getLogTypeLabel(log.type)}</Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" size="h44" onClick={onAll}>
        전체 보기
      </Button>
    </div>
  );
};

// [문서] 이 호실 문서함의 문서 수·최근 문서 몇 건 + [문서함 열기](M11).
const DocumentsTab = ({ propertyId, onOpenBox, onUnauthorized }) => {
  const box = useGetPropertyDocumentBox(propertyId, { onUnauthorized });
  if (box.error && !box.data) return <NoticeBox>{box.error.message}</NoticeBox>;
  if (!box.data) return <Loading />;
  const documents = flattenDocuments(box.data);
  return (
    <div className="flex flex-col gap-3">
      {documents.length === 0 ? (
        <EmptyText>아직 올린 문서가 없어요</EmptyText>
      ) : (
        <ul aria-label="최근 문서" className={`${CARD_CLASS} px-4`}>
          {documents.slice(0, DOCUMENT_PREVIEW_SIZE).map((document) => {
            const { typeLabel, date } = describeDocument(document);
            return (
              <li key={document.id} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
                <span className="min-w-0 flex-1 truncate text-body text-ink">{document.fileName}</span>
                <span className="shrink-0 text-m-sub text-ink-3">
                  {typeLabel} · <span className="font-num tabular-nums">{date}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="secondary" size="h44" onClick={onOpenBox}>
        문서함 열기{documents.length > 0 && (
          <>
            {' '}
            <span className="font-num tabular-nums">{documents.length}</span>
          </>
        )}
      </Button>
    </div>
  );
};

// 임대인 앱 부동산 상세 (Figma M06). 웹 호실 상세와 같은 API를 쓴다. 호실 정보(면적·층)·임대 조건·내 소유 정보는
// [기본 정보]의 카드에서 하단 시트로 고친다.
// 권리자 인증 카드(VerificationCard)는 요약 카드 아래에 둔다. 인증을 마치면 onVerified 로 내 정보(커뮤니티 권한)를 다시 읽는다.
// 호실 삭제(소유 종료)는 지금 소유 중일 때 ⋯ 메뉴 맨 아래에서 확인 시트로 하고, 끝나면 웹처럼 이전 화면으로 돌아간다.
export const PropertyDetailPage = ({ propertyId, verifiedLegalDongCodes, onVerified, onUnauthorized }) => {
  const navigate = useNavigate();
  const goTo = useGoTo();
  const goBack = useGoBack('buildingList');
  const [tab, setTab] = useState('info');
  const [isEndSheetOpen, setIsEndSheetOpen] = useState(false);

  const hookOptions = { onUnauthorized };
  const propertyQuery = useGetProperty(propertyId, hookOptions);
  const property = propertyQuery.data;
  const complexQuery = useGetComplex(property?.complex.id, hookOptions);
  const ownershipId = property?.myRelation?.ownershipId;
  const activeOwnershipId = property?.myRelation?.type === 'OWNER' ? ownershipId : undefined;
  // 내 소유 관계는 끝난 것(예전 소유)도 불러온다. 임대 조건·내 소유 정보 카드를 웹처럼 조회만 되게 보여 준다.
  // 권리자 인증 카드·진행 상태·지금 계약·호실 삭제는 지금 소유 중(activeOwnershipId)일 때만이다.
  const ownershipQuery = useGetPropertyOwnership(ownershipId, hookOptions);
  const renewal = useGetOwnershipRenewalNoticeList({ verifiedLegalDongCodes }, hookOptions);
  const { refetch: refetchProperty } = propertyQuery;
  const { refetch: refetchOwnership } = ownershipQuery;
  const { refetch: refetchRenewal } = renewal;

  // 인증 화면을 나가도 인증은 계속되므로 여기서도 진행 상태를 읽고, 끝나면 화면을 맞춘다.
  const handleVerificationFinished = useCallback(
    (attempt) => {
      refetchProperty();
      refetchOwnership();
      if (attempt.status === 'VERIFIED') {
        refetchRenewal();
        onVerified?.();
      }
    },
    [refetchProperty, refetchOwnership, refetchRenewal, onVerified],
  );
  const latestAttempt = useGetLatestOwnershipVerification(activeOwnershipId, {
    onFinished: handleVerificationFinished,
    onUnauthorized,
  });
  const { openThread, isLoading: isOpeningThread, error: threadError } = useOpenThread(hookOptions);

  const handleOpenThread = async (contractId) => {
    const result = await openThread('CONTRACT', contractId);
    if (result.data) goTo('thread', { threadId: result.data.id });
  };

  if (!property) {
    return (
      <AppTabShell backBar={{ title: '부동산 상세', onBack: goBack }}>
        {propertyQuery.error ? <NoticeBox>{propertyQuery.error.message}</NoticeBox> : <Loading />}
      </AppTabShell>
    );
  }

  const verification = getVerificationBadge(property.myRelation?.verificationStatus);
  const status = getPropertyStatusBadge(property.status);
  const spec = formatPropertySpec(property, complexQuery.data);
  const menuItems = getMoreMenuTargets(property).map(({ key, label, target }) => ({
    key,
    label,
    onSelect: () => goTo(target.key, target.params),
  }));
  if (activeOwnershipId) {
    menuItems.push({ key: 'end', label: '호실 삭제', tone: 'danger', onSelect: () => setIsEndSheetOpen(true) });
  }

  // current: 지금 계약 조회 결과(소유 중이 아니면 null). 요약 숫자와 [기본 정보]의 임차인 대화 버튼이 같이 쓴다.
  // 조회 래퍼는 AppTabShell 안쪽에 둔다(바깥에 두면 로딩이 끝날 때 상단 바까지 새로 그려진다).
  const renderContent = (current) => {
    const currentContract = current?.data?.items[0] ?? null;
    return (
      <div className="flex flex-col gap-3.5">
        {complexQuery.error && <NoticeBox>{complexQuery.error.message}</NoticeBox>}

        <section aria-label="요약" className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
          <div className="flex flex-wrap gap-1.5">
            {property.myRelation?.type === 'OWNER' && (
              <Badge mobile tone={verification.tone}>
                {verification.tone === 'verified' ? `✓ ${verification.label}` : verification.label}
              </Badge>
            )}
            <Badge mobile tone={status.tone}>
              {status.label}
            </Badge>
          </div>
          {spec && <p className="text-m-sub text-ink-3">{spec}</p>}
          {current?.error && <NoticeBox>{current.error.message}</NoticeBox>}
          <SummaryStats contract={currentContract} />
        </section>

        {activeOwnershipId && ownershipQuery.data && (
          <VerificationCard
            ownership={ownershipQuery.data}
            attempt={latestAttempt.data}
            isAttemptRunning={latestAttempt.isActive}
            renewalNotice={renewal.notices.find((notice) => notice.id === ownershipQuery.data.id)}
            onVerify={() => goTo('propertyVerify', { propertyId: property.id })}
            onInquiry={() => goTo('supportInquiry')}
          />
        )}

        <UnderlineTabs ariaLabel="부동산 정보" idPrefix="property" options={TAB_OPTIONS} value={tab} onChange={setTab} />

        <div id="property-panel" role="tabpanel" aria-labelledby={`property-tab-${tab}`}>
          {tab === 'info' && (
            <InfoTab
              property={property}
              complex={complexQuery.data}
              ownership={ownershipQuery.data}
              onPropertySaved={refetchProperty}
              onUnauthorized={onUnauthorized}
              ownershipCards={
                ownershipQuery.data && (
                  <>
                    <ListingCard ownership={ownershipQuery.data} onSaved={refetchOwnership} onUnauthorized={onUnauthorized} />
                    <OwnershipInfoCard ownership={ownershipQuery.data} onSaved={refetchOwnership} onUnauthorized={onUnauthorized} />
                  </>
                )
              }
              chat={
                <TenantChatButton
                  contract={currentContract}
                  isOpening={isOpeningThread}
                  error={threadError}
                  onOpen={handleOpenThread}
                  onInvite={(contractId) => goTo('contractInvite', { contractId })}
                />
              }
              onCommunity={() => navigate(COMMUNITY_PATH)}
            />
          )}
          {tab === 'contracts' &&
            (ownershipId ? (
              <ContractsTab
                ownershipId={ownershipId}
                propertyId={property.id}
                isVerified={Boolean(activeOwnershipId) && property.myRelation?.verificationStatus === 'VERIFIED'}
                onOpen={(contractId) => goTo('contractDetail', { contractId })}
                onUnauthorized={onUnauthorized}
              />
            ) : (
              <EmptyText>등록한 계약이 없어요</EmptyText>
            ))}
          {tab === 'logs' && (
            <LogsTab
              propertyId={property.id}
              onOpen={(logId) => goTo('logDetail', { logId })}
              onAll={() => goTo('logs', { propertyId: property.id })}
              onUnauthorized={onUnauthorized}
            />
          )}
          {tab === 'documents' && (
            <DocumentsTab
              propertyId={property.id}
              onOpenBox={() => goTo('documents', { propertyId: property.id })}
              onUnauthorized={onUnauthorized}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <AppTabShell backBar={{ title: property.displayName, onBack: goBack, action: <MoreMenu items={menuItems} /> }}>
      {activeOwnershipId ? (
        <CurrentContractLoader ownershipId={activeOwnershipId} onUnauthorized={onUnauthorized}>
          {renderContent}
        </CurrentContractLoader>
      ) : (
        renderContent(null)
      )}
      {isEndSheetOpen && activeOwnershipId && (
        <OwnershipEndSheet
          ownershipId={activeOwnershipId}
          onEnded={goBack}
          onClose={() => setIsEndSheetOpen(false)}
          onUnauthorized={onUnauthorized}
        />
      )}
    </AppTabShell>
  );
};
