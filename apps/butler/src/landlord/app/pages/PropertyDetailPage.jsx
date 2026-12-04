// Created: 2026-12-02 17:10
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus, ShieldCheck } from 'lucide-react';
import { Badge, Button, PageSkeleton } from '@butler/ui';
import { IconTile } from '../../web/components/IconTile/IconTile';
import { LogPictogram } from '../../web/components/LogPictogram/LogPictogram';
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
import { saveCurrentComplexId } from '../../web/utils/communityCurrentBuilding';
import { formatContractAmount, formatPeriod, formatWon, getContractDdayBadge, getContractStatusBadge, getTodayKST } from '../../web/utils/contract';
import { formatDateKST } from '../../web/utils/format';
import { getLogTypeLabel } from '../../web/utils/managementLog';
import { RENEWAL_WINDOW_DAYS, getDaysUntilExpiry } from '../../web/utils/ownershipVerification';
import { getPropertyStatusBadge } from '../../web/utils/unitListing';
import { getVerificationBadge } from '../../web/utils/verificationBadge';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { ListingCard } from '../components/ListingCard/ListingCard';
import { MoreMenu } from '../components/MoreMenu/MoreMenu';
import { OwnershipEndSheet } from '../components/OwnershipEndSheet/OwnershipEndSheet';
import { OwnershipInfoCard } from '../components/OwnershipInfoCard/OwnershipInfoCard';
import { PropertyInfoCard } from '../components/PropertyInfoCard/PropertyInfoCard';
import { RemainBar } from '../components/RemainBar/RemainBar';
import { VerificationCard } from '../components/VerificationCard/VerificationCard';
import { getContractRemain } from '../utils/assets';
import { describeDocument, flattenDocuments } from '../utils/documentBoxView';
import { formatLogDay } from '../utils/logGroups';
import { useGoBack, useGoTo } from '../utils/navigation';
import { formatPropertySpec, getMoreMenuTargets, toSummaryStats } from '../utils/propertyView';
import { getTenantInviteEntry } from '../utils/tenantInviteView';

const CARD_CLASS = 'rounded-panel bg-surface px-4 py-3.5';
const CONTRACT_LIST_SIZE = 20;
const LOG_PREVIEW_SIZE = 3;
const DOCUMENT_PREVIEW_SIZE = 3;

const Loading = () => <PageSkeleton variant="text" rows={3} className="py-2" />;

const EmptyText = ({ children }) => <p className="py-3 text-body text-ink-3">{children}</p>;

// 카드 머리: 제목 18/700 왼쪽, 오른쪽 보조 버튼(글 + 꺾쇠, ink-3). aside 가 없으면 제목만.
const CardHead = ({ id, title, aside, onAside }) => (
  <div className="flex items-center justify-between gap-2 pb-1">
    <h2 id={id} className="text-section font-bold text-ink">
      {title}
    </h2>
    {aside && (
      <button type="button" onClick={onAside} className="flex min-h-11 items-center font-num text-body tabular-nums text-ink-3">
        {aside}
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    )}
  </div>
);

const Stat = ({ label, value }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
    <span className="text-m-sub text-ink-3">{label}</span>
    <span className="truncate font-num text-section font-bold tabular-nums text-ink">{value}</span>
  </div>
);

// 요약: 인증·상태 칩 → 방 구성·면적·준공 → 임차인·보증금·월세 → 계약 남은 기간 막대(내 자산 호실 줄과 같은 모양).
// 시작 전 계약은 막대 대신 입주까지 D-n.
const SummaryCard = ({ property, spec, contract, error, today }) => {
  const verification = getVerificationBadge(property.myRelation?.verificationStatus);
  const status = getPropertyStatusBadge(property.status);
  const stats = toSummaryStats(contract);
  const remain = getContractRemain(contract, today);
  return (
    <section aria-label="요약" className={`${CARD_CLASS} flex flex-col gap-2`}>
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
      {spec && <p className="text-m-label text-ink-3">{spec}</p>}
      {error && <NoticeBox>{error.message}</NoticeBox>}
      <div className="mt-1 flex gap-3 border-t border-line pt-3">
        <Stat label="임차인" value={contract?.tenantName ?? '-'} />
        <Stat label="보증금" value={stats.deposit} />
        <Stat label="월세" value={stats.rent} />
      </div>
      {remain && !remain.upcoming && <RemainBar remain={remain} left={`${contract.startDate} 시작 · ${contract.endDate} 종료`} />}
      {remain?.upcoming && (
        <p className="font-num text-tab tabular-nums text-ink-3">
          <b className="font-bold text-ink-2">입주까지 {stats.dday.shortLabel}</b> · {contract.startDate} 시작
        </p>
      )}
    </section>
  );
};

// 계약 줄 목록. withLandlord: 임대인(등록한 소유자) 이름을 함께 보여 준다(다른 소유자의 계약).
// 줄 안 상태는 글자로, 남은 날만 작은 D-day 칩으로 둔다.
const ContractRows = ({ contracts, onOpen, withLandlord = false }) => (
  <ul aria-label={withLandlord ? '다른 소유자의 계약 목록' : '계약 목록'}>
    {contracts.map((contract) => {
      const status = getContractStatusBadge(contract);
      const dday = getContractDdayBadge(contract);
      return (
        <li key={contract.id} className="border-t border-line first:border-t-0">
          <button type="button" onClick={() => onOpen(contract.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-card-sm font-medium text-ink">
                {contract.tenantName} <span className="text-m-label font-normal text-ink-3">· {status.label}</span>
              </span>
              <span className="truncate font-num text-m-label tabular-nums text-ink-3">
                {formatPeriod(contract)} · {formatContractAmount(contract)}
              </span>
              {withLandlord && <span className="text-m-sub text-ink-3">등록한 소유자 · {contract.landlord?.name ?? '-'}</span>}
            </span>
            {dday && (
              <Badge tone={dday.tone} className="shrink-0 rounded-chip font-num tabular-nums">
                {dday.label}
              </Badge>
            )}
          </button>
        </li>
      );
    })}
  </ul>
);

// 임차인이 아직 앱에 연결되지 않은 지금 계약이면 계약 카드 안에 안내 한 줄(버튼은 하단 고정 [임차인 초대]).
const InviteNote = ({ contract }) => {
  const entry = getTenantInviteEntry(contract);
  if (!entry) return null;
  return (
    <div className="mt-1 flex items-start justify-between gap-2 rounded-input bg-surface-2 px-3 py-2.5">
      <p className="min-w-0 text-m-label text-ink-2">
        {contract.tenantName}님이 아직 앱에 연결되지 않았어요. 초대 링크를 보내면 계약 조회·수리 요청·대화를 할 수 있어요.
      </p>
      {entry.chip && (
        <Badge mobile tone={entry.chip.tone} className="shrink-0">
          {entry.chip.label}
        </Badge>
      )}
    </div>
  );
};

// 계약 카드: 이 소유 관계의 계약 전부(끝난 것 포함), 종료일 늦은 것부터.
// 인증된 소유자면 같은 호실의 인증된 다른 소유자가 등록한 계약(시작 전·진행 중)을 아래에 보기 전용으로 붙인다(#290).
// 집을 판 이전 소유자의 진행 중 계약이 있으면 종료일만 알려 준다(#301).
// isExpired: 인증 만료면 서버가 이 호실 계약을 내주지 않아(#296, 다시 인증하면 다시 보인다) 목록이 비어 온다.
// 이때는 "계약이 없어요" 대신 다시 인증하면 보인다고 알린다(계약이 지워진 것처럼 보이지 않게).
const ContractsCard = ({ ownershipId, propertyId, isVerified, isExpired, currentContract, onOpen, onUnauthorized }) => {
  const list = useGetContractList(
    { ownershipId, includeEndedOwnership: 'true', sort: 'endDate:desc', size: CONTRACT_LIST_SIZE },
    { onUnauthorized, enabled: Boolean(ownershipId) },
  );
  const coOwnerList = useGetContractList(
    { propertyId, coOwners: 'true', status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: CONTRACT_LIST_SIZE },
    { onUnauthorized, enabled: Boolean(isVerified && propertyId) },
  );
  const coOwnerContracts = isVerified ? (coOwnerList.data?.items ?? []) : [];
  const previousOwnerNotice = useGetPreviousOwnerContractNotice(propertyId, { enabled: isVerified, onUnauthorized });
  const previousOwnerMessage = isVerified ? getPreviousOwnerContractMessage(previousOwnerNotice.data) : null;

  let body;
  if (!ownershipId) body = <EmptyText>등록한 계약이 없어요</EmptyText>;
  else if (list.error && !list.data) body = <NoticeBox>{list.error.message}</NoticeBox>;
  else if (!list.data) body = <Loading />;
  else if (list.data.items.length === 0)
    body = <EmptyText>{isExpired ? '권리자 인증을 다시 하면 이 호실의 계약이 다시 보여요' : '등록한 계약이 없어요'}</EmptyText>;
  else body = <ContractRows contracts={list.data.items} onOpen={onOpen} />;

  return (
    <section aria-labelledby="property-contracts-title" className={CARD_CLASS}>
      <CardHead id="property-contracts-title" title="계약" />
      {previousOwnerMessage && (
        <NoticeBox tone="warn" className="mb-2">
          {previousOwnerMessage}
        </NoticeBox>
      )}
      {body}
      <InviteNote contract={currentContract} />
      {coOwnerContracts.length > 0 && (
        <section aria-label="다른 소유자가 등록한 계약" className="mt-2 flex flex-col gap-1 border-t border-line pt-3">
          <p className="text-m-sub text-ink-3">다른 소유자가 등록한 계약이에요. 보기만 할 수 있어요.</p>
          <ContractRows contracts={coOwnerContracts} onOpen={onOpen} withLandlord />
        </section>
      )}
    </section>
  );
};

// 하우스 로그 카드: 최근 기록 몇 건(그림 · 제목 · 종류·날짜 · 금액) + [전체 보기 >](호실 필터).
// onAdd: 지금 소유 중일 때만 카드 아래 [기록 추가](이 호실로 잠근 기록 추가 화면, #378). 예전 소유면 주지 않는다.
const LogsCard = ({ propertyId, onOpen, onAll, onAdd, onUnauthorized }) => {
  const list = useGetManagementLogList({ propertyId, size: LOG_PREVIEW_SIZE }, { onUnauthorized });
  const logs = list.data?.items ?? [];
  return (
    <section aria-labelledby="property-logs-title" className={CARD_CLASS}>
      <CardHead id="property-logs-title" title="하우스 로그" aside="전체 보기" onAside={onAll} />
      {list.error && !list.data && <NoticeBox>{list.error.message}</NoticeBox>}
      {!list.data && !list.error && <Loading />}
      {list.data && logs.length === 0 && <EmptyText>아직 하우스 로그가 없어요</EmptyText>}
      {logs.length > 0 && (
        <ul aria-label="최근 하우스 로그">
          {logs.map((log) => (
            <li key={log.id}>
              <button type="button" onClick={() => onOpen(log.id)} className="grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 py-1.5 text-left">
                <LogPictogram type={log.type} />
                <span className="min-w-0">
                  <span className="block truncate text-card-sm font-medium text-ink">{log.title}</span>
                  <span className="block truncate font-num text-m-label tabular-nums text-ink-3">
                    {getLogTypeLabel(log.type)} · {formatLogDay(log.occurredOn)}
                  </span>
                </span>
                <span className="font-num text-body font-semibold tabular-nums text-ink">{formatWon(log.cost) ?? ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-input bg-surface-2 text-body font-semibold text-ink-2"
        >
          <Plus size={16} aria-hidden="true" />
          기록 추가
        </button>
      )}
    </section>
  );
};

// 문서 카드: 이 호실 문서함의 최근 문서 몇 건 + [문서함 n >](M11).
const DocumentsCard = ({ propertyId, onOpenBox, onUnauthorized }) => {
  const box = useGetPropertyDocumentBox(propertyId, { onUnauthorized });
  const documents = box.data ? flattenDocuments(box.data) : [];
  return (
    <section aria-labelledby="property-documents-title" className={CARD_CLASS}>
      <CardHead
        id="property-documents-title"
        title="문서"
        aside={box.data ? `문서함 열기 ${documents.length > 0 ? documents.length : ''}`.trim() : '문서함 열기'}
        onAside={onOpenBox}
      />
      {box.error && !box.data && <NoticeBox>{box.error.message}</NoticeBox>}
      {!box.data && !box.error && <Loading />}
      {box.data && documents.length === 0 && <EmptyText>아직 올린 문서가 없어요</EmptyText>}
      {documents.length > 0 && (
        <ul aria-label="최근 문서">
          {documents.slice(0, DOCUMENT_PREVIEW_SIZE).map((document) => {
            const { typeLabel, date } = describeDocument(document);
            return (
              <li key={document.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                <span className="min-w-0 flex-1 truncate text-body text-ink">{document.fileName}</span>
                <span className="shrink-0 text-m-sub text-ink-3">
                  {typeLabel} · <span className="font-num tabular-nums">{date}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

// 하단 고정 주요 버튼(앱 상세 틀): 상황마다 하나만.
// 지금 소유 중이고 지금 계약이 있으면 임차인 계정 연결 여부로 [OOO님과 대화] / [임차인 초대], 인증된 공실이면 [계약 등록].
// 미인증(인증 카드의 버튼을 쓴다)·예전 소유·할 일 없음이면 null.
const getBottomAction = ({ property, isActiveOwner, currentContract }) => {
  if (!isActiveOwner) return null;
  if (currentContract?.tenant?.userId) {
    return { kind: 'chat', label: currentContract.tenant.name ? `${currentContract.tenant.name}님과 대화` : '임차인과 대화' };
  }
  const invite = getTenantInviteEntry(currentContract);
  if (invite) return { kind: 'invite', label: invite.actionLabel };
  if (!currentContract && property.status === 'VACANT' && property.myRelation?.verificationStatus === 'VERIFIED') {
    return { kind: 'contract', label: '계약 등록' };
  }
  return null;
};

// 임대인 앱 부동산 상세 (앱 C안 상세 틀: 주제별 흰 카드를 위에서 아래로 + 하단 고정 주요 버튼). 웹 호실 상세와 같은 API를 쓴다.
// 순서: 요약 → 권리자 인증(할 일이 있을 때만) → 계약 → 하우스 로그 → 문서 → 호실 정보 → 임대 조건 → 내 소유 정보 → 건축물대장 대조 → 이 건물 커뮤니티 바로가기.
// 호실 정보(면적·층)·임대 조건·내 소유 정보는 카드의 [수정]에서 하단 시트로 고친다. 인증을 마치면 onVerified 로 내 정보(커뮤니티 권한)를 다시 읽는다.
// 권리자 인증은 건축물대장의 소유자와 대조한다(등기부는 대조하지 않는다). 대조 카드 날짜는 소유 관계의 인증일(verifiedAt)을 쓴다.
// 호실 삭제(소유 종료)는 지금 소유 중일 때 ⋯ 메뉴 맨 아래에서 확인 시트로 하고, 끝나면 이전 화면으로 돌아간다.
export const PropertyDetailPage = ({ propertyId, verifiedLegalDongCodes, onVerified, onUnauthorized }) => {
  const navigate = useNavigate();
  const goTo = useGoTo();
  const goBack = useGoBack('buildingList');
  const [isEndSheetOpen, setIsEndSheetOpen] = useState(false);

  const hookOptions = { onUnauthorized };
  const propertyQuery = useGetProperty(propertyId, hookOptions);
  const property = propertyQuery.data;
  const complexQuery = useGetComplex(property?.complex.id, hookOptions);
  const ownershipId = property?.myRelation?.ownershipId;
  const activeOwnershipId = property?.myRelation?.type === 'OWNER' ? ownershipId : undefined;
  // 내 소유 관계는 끝난 것(예전 소유)도 불러온다. 임대 조건·내 소유 정보 카드를 웹처럼 조회만 되게 보여 준다.
  // 권리자 인증 카드·진행 상태·지금 계약·호실 삭제·하단 버튼은 지금 소유 중(activeOwnershipId)일 때만이다.
  const ownershipQuery = useGetPropertyOwnership(ownershipId, hookOptions);
  const renewal = useGetOwnershipRenewalNoticeList({ verifiedLegalDongCodes }, hookOptions);
  // 지금 계약: 진행·예정 중 만기가 가장 가까운 것. 요약·초대 안내·하단 버튼이 같이 쓴다.
  const current = useGetContractList(
    { ownershipId: activeOwnershipId, status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: 1 },
    { onUnauthorized, enabled: Boolean(activeOwnershipId) },
  );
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
  // 커뮤니티는 마지막에 고른 건물로 열린다. 이 건물을 "지금 건물"로 저장하고 가면 이 건물이 골라진 채로 열린다
  // (커뮤니티 건물 목록에 없으면 커뮤니티가 목록의 첫 건물을 쓴다).
  const goToCommunity = () => {
    saveCurrentComplexId(property.complex.id);
    navigate(COMMUNITY_PATH);
  };
  const latestAttempt = useGetLatestOwnershipVerification(activeOwnershipId, {
    onFinished: handleVerificationFinished,
    onUnauthorized,
  });
  const { openThread, isLoading: isOpeningThread, error: threadError } = useOpenThread(hookOptions);

  if (!property) {
    return (
      <AppTabShell backBar={{ title: '부동산 상세', onBack: goBack }}>
        {propertyQuery.error ? <NoticeBox>{propertyQuery.error.message}</NoticeBox> : <Loading />}
      </AppTabShell>
    );
  }

  const today = getTodayKST();
  const currentContract = activeOwnershipId ? (current.data?.items[0] ?? null) : null;
  const isVerified = property.myRelation?.verificationStatus === 'VERIFIED';
  const isExpired = property.myRelation?.verificationStatus === 'EXPIRED';
  const ownership = ownershipQuery.data;
  const verifiedOn = ownership?.isActive && ownership.verificationStatus === 'VERIFIED' ? formatDateKST(ownership.verifiedAt) : null;
  // 대조 카드 오른쪽 "만료까지 N일"(한국 날짜 기준). 날짜는 내 소유 정보 카드에 있으니 여기서는 남은 날만 보여 준다.
  const daysUntilExpiry = verifiedOn ? getDaysUntilExpiry(ownership.verificationExpiresAt) : null;
  const menuItems = getMoreMenuTargets(property).map(({ key, label, target }) => ({
    key,
    label,
    onSelect: () => goTo(target.key, target.params),
  }));
  if (activeOwnershipId) {
    menuItems.push({ key: 'end', label: '호실 삭제', tone: 'danger', onSelect: () => setIsEndSheetOpen(true) });
  }

  const action = current.isLoading ? null : getBottomAction({ property, isActiveOwner: Boolean(activeOwnershipId), currentContract });
  const runAction = async () => {
    if (action.kind === 'chat') {
      const result = await openThread('CONTRACT', currentContract.id);
      if (result.data) goTo('thread', { threadId: result.data.id });
    } else if (action.kind === 'invite') {
      goTo('contractInvite', { contractId: currentContract.id });
    } else {
      goTo('contractRegister', { propertyId: property.id });
    }
  };
  const bottomAction = action && (
    <Button size="h52" className="w-full" disabled={action.kind === 'chat' && isOpeningThread} onClick={runAction}>
      {action.label}
    </Button>
  );

  return (
    <AppTabShell backBar={{ title: property.displayName, onBack: goBack, action: <MoreMenu items={menuItems} /> }} bottomAction={bottomAction}>
      <div className="flex flex-col gap-3">
        {complexQuery.error && <NoticeBox>{complexQuery.error.message}</NoticeBox>}
        {threadError && <NoticeBox>{threadError.message}</NoticeBox>}

        <SummaryCard property={property} spec={formatPropertySpec(property, complexQuery.data)} contract={currentContract} error={current.error} today={today} />

        {activeOwnershipId && ownership && (
          <VerificationCard
            ownership={ownership}
            attempt={latestAttempt.data}
            isAttemptRunning={latestAttempt.isActive}
            renewalNotice={renewal.notices.find((notice) => notice.id === ownership.id)}
            onVerify={() => goTo('propertyVerify', { propertyId: property.id })}
          />
        )}

        <ContractsCard
          ownershipId={ownershipId}
          propertyId={property.id}
          isVerified={Boolean(activeOwnershipId) && isVerified}
          isExpired={Boolean(activeOwnershipId) && isExpired}
          currentContract={currentContract}
          onOpen={(contractId) => goTo('contractDetail', { contractId })}
          onUnauthorized={onUnauthorized}
        />

        <LogsCard
          propertyId={property.id}
          onOpen={(logId) => goTo('logDetail', { logId })}
          onAll={() => goTo('logs', { propertyId: property.id })}
          onAdd={activeOwnershipId ? () => goTo('propertyLogRegister', { propertyId: property.id }) : undefined}
          onUnauthorized={onUnauthorized}
        />

        <DocumentsCard propertyId={property.id} onOpenBox={() => goTo('documents', { propertyId: property.id })} onUnauthorized={onUnauthorized} />

        <PropertyInfoCard property={property} complex={complexQuery.data} onSaved={refetchProperty} onUnauthorized={onUnauthorized} />
        {ownership && (
          <>
            <ListingCard ownership={ownership} onSaved={refetchOwnership} onUnauthorized={onUnauthorized} />
            <OwnershipInfoCard ownership={ownership} onSaved={refetchOwnership} onUnauthorized={onUnauthorized} />
          </>
        )}

        {isVerified && verifiedOn && (
          <section aria-label="건축물대장 대조 완료" className={`${CARD_CLASS} flex items-center gap-3`}>
            <IconTile icon={ShieldCheck} tone="seal" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="text-m-label font-semibold text-ink">건축물대장 대조 완료</h3>
              <p className="font-num text-m-sub tabular-nums text-ink-3">대장의 소유자와 일치 · {verifiedOn}</p>
            </div>
            {daysUntilExpiry !== null && daysUntilExpiry >= 0 && (
              <p className="ml-auto flex shrink-0 flex-col items-end text-m-sub text-ink-3">
                만료까지
                {/* 갱신 기간(위 갱신 카드가 뜨는 30일 이하)에는 숫자를 주황으로 */}
                <b className={`font-num text-section font-bold tabular-nums ${daysUntilExpiry <= RENEWAL_WINDOW_DAYS ? 'text-warn-ink' : 'text-seal-ink'}`}>
                  {daysUntilExpiry}일
                </b>
              </p>
            )}
          </section>
        )}

        {/* 만료(서버가 EXPIRED로 내려 줌): 지난 대조를 회색으로만 남긴다. 할 일(인증 다시 하기)은 위 권리자 인증 카드에만 둔다. */}
        {isExpired && verifiedOn && (
          <section aria-label="지난 건축물대장 대조" className={`${CARD_CLASS} flex items-center gap-3`}>
            <IconTile icon={ShieldCheck} tone="mute" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="text-m-label font-semibold text-ink-2">지난 건축물대장 대조</h3>
              <p className="font-num text-m-sub tabular-nums text-ink-3">{verifiedOn} 대조 · 만료됨</p>
            </div>
          </section>
        )}

        <button type="button" onClick={goToCommunity} className={`${CARD_CLASS} flex items-center justify-between gap-3 text-left`}>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-m-label font-semibold text-ink">{property.complex.name} 커뮤니티</span>
            <span className="text-m-sub text-ink-3">게시판 · 투표 · 실거래가</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-ink-3" />
        </button>
      </div>

      {isEndSheetOpen && activeOwnershipId && (
        <OwnershipEndSheet ownershipId={activeOwnershipId} onEnded={goBack} onClose={() => setIsEndSheetOpen(false)} onUnauthorized={onUnauthorized} />
      )}
    </AppTabShell>
  );
};
