import { useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { OwnershipTabs } from '../components/OwnershipTabs/OwnershipTabs';
import { PropertyRegisterModal } from '../components/PropertyRegisterModal/PropertyRegisterModal';
import { UNIT_ROW_COLUMNS, UnitRow } from '../components/UnitRow/UnitRow';
import { UnitSummaryCard } from '../components/UnitSummaryCard/UnitSummaryCard';
import { useGetContractList } from '../hooks/useGetContractList';
import { useGetManagementLogList } from '../hooks/useGetManagementLogList';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import { useGetPropertyOwnershipList } from '../hooks/useGetPropertyOwnershipList';
import { getTodayKST } from '../utils/contract';
import { getNeededAction, getNextEvent, groupByProperty, pickCardContract } from '../utils/unitCard';

const UNIT_PAGE_SIZE = 20;
// 줄에 붙일 계약·소유 관계·하우스 로그는 한 번에 받는다(목록 API 최대 크기). 임대인 호실은 평균 2~3, 많아야 5개다.
const JOIN_SIZE = 100;

export const RegisterButton = ({ onClick }) => (
  <Button size="h44" onClick={onClick}>
    <Plus size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
    부동산 등록
  </Button>
);

// 단지 건물 그림 색: 단지 목록 순서(처음 나온 순)로 정한다(design.md §7-10, 홈과 같은 규칙).
const toComplexIndex = (properties) => {
  const order = new Map();
  properties.forEach((property) => {
    if (!order.has(property.complex.id)) order.set(property.complex.id, order.size);
  });
  return order;
};

// 내 부동산(현재 소유, docs/25 시안 W-목록): 호실 한 줄씩(#41 — 단지 아래 묶지 않음, D-02). 줄을 누르면 호실 상세.
// 소유 칩 줄 오른쪽 끝 [부동산 등록](docs/30 #388) → 왼쪽 호실 줄 1.95 : 오른쪽 요약 회색 카드 1.
// params.notice: 등록 직후 안내. isRegisterOpen: /properties/new(부동산 등록 팝업, D-03).
export const BuildingListPage = ({ params = {}, isRegisterOpen = false, onOpenRegister, onCloseRegister, onRegistered, onNavigate, onUnauthorized }) => {
  const hookOptions = { onUnauthorized };
  const [page, setPage] = useState(1);
  const units = useGetPropertyList({ relation: 'OWNER', page, size: UNIT_PAGE_SIZE }, hookOptions);
  const formerCount = useGetPropertyList({ relation: 'FORMER_OWNER', size: 1 }, hookOptions);
  const contracts = useGetContractList(
    { status: 'UPCOMING,ACTIVE,EXPIRING_SOON', sort: 'endDate:asc', size: JOIN_SIZE, activeOwnership: 'true' },
    hookOptions,
  );
  const ownerships = useGetPropertyOwnershipList({ active: 'true', size: JOIN_SIZE }, hookOptions);
  const logs = useGetManagementLogList({ size: JOIN_SIZE }, hookOptions);

  const today = getTodayKST();
  const unitItems = units.data?.items ?? [];
  const contractsByProperty = groupByProperty(contracts.data?.items ?? [], (contract) => contract.property.id);
  const ownershipByProperty = new Map((ownerships.data?.items ?? []).map((ownership) => [ownership.property.id, ownership]));
  const logsByProperty = groupByProperty(logs.data?.items ?? [], (log) => log.property.id);
  const complexIndex = toComplexIndex(unitItems);
  const isReady = Boolean(units.data);
  const goRegister = onOpenRegister ?? (() => onNavigate('propertyRegister'));
  const counts = { OWNER: units.data?.meta.total, FORMER_OWNER: formerCount.data?.meta.total };

  // 요약 카드: 진행 중 계약(시작 전 제외)이 있는 호실 · 그 보증금 합 · 인증 완료 호실
  const rows = unitItems.map((property) => {
    const contract = pickCardContract(contractsByProperty.get(property.id) ?? []);
    const ownership = ownershipByProperty.get(property.id) ?? null;
    return { property, contract, ownership };
  });
  const activeRows = rows.filter(({ contract }) => contract && contract.status !== 'UPCOMING');
  const summary = {
    total: units.data?.meta.total ?? 0,
    leased: activeRows.length,
    depositSum: activeRows.reduce((sum, { contract }) => sum + (contract.deposit ?? 0), 0),
    verified: rows.filter(({ property, ownership }) => (ownership?.verificationStatus ?? property.myRelation?.verificationStatus) === 'VERIFIED').length,
  };

  // 부동산이 없으면 안내를 본문 세로 가운데에(#458): 묶음을 본문 높이로 늘리고 빈 상태가 남은 칸을 채운다.
  const isEmpty = isReady && unitItems.length === 0;

  return (
    <div className={`buildings-page w-full space-y-5 ${isEmpty ? 'flex min-h-[calc(100vh-7rem)] flex-col' : 'pb-10'}`}>
      <div className="flex items-center justify-between gap-3">
        <OwnershipTabs active="OWNER" counts={counts} onNavigate={onNavigate} />
        <RegisterButton onClick={goRegister} />
      </div>

      {params.notice && <NoticeBox tone="info">{params.notice}</NoticeBox>}
      {units.error && !isReady && <NoticeBox>{units.error.message}</NoticeBox>}
      {!units.error && !isReady && <PageSkeleton variant="list" rows={5} />}

      {isEmpty && (
        <EmptyState
          className="flex-1 justify-center"
          icon={Building2}
          title="등록한 부동산이 없습니다"
          description="주소와 동·호를 입력해 첫 부동산을 등록해 보세요."
          action={<RegisterButton onClick={goRegister} />}
        />
      )}

      {isReady && unitItems.length > 0 && (
        <div className="grid grid-cols-home items-start gap-7">
          <section aria-label="호실">
            <div className={`grid ${UNIT_ROW_COLUMNS} gap-3 pb-2 text-label text-ink-3`} aria-hidden="true">
              <span />
              <span>호실</span>
              <span>임차인</span>
              <span>다음 일정</span>
            </div>
            <ul>
              {rows.map(({ property, contract, ownership }) => (
                <UnitRow
                  key={property.id}
                  property={property}
                  contract={contract}
                  ownership={ownership}
                  nextEvent={getNextEvent({ contract, ownership, logs: logsByProperty.get(property.id) ?? [], today })}
                  action={ownership ? getNeededAction({ property, contract, ownership }) : null}
                  artIndex={complexIndex.get(property.complex.id)}
                  today={today}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
            {units.data.meta.hasNext && (
              // 다음 페이지 로드가 실패했으면 page는 이미 N이므로 N+1로 건너뛰지 않고 같은 페이지를 다시 불러온다.
              <div className="border-t border-line pt-4 text-center">
                <Button variant="secondary" size="h44" disabled={units.isLoading} onClick={() => (units.error ? units.refetch() : setPage((prev) => prev + 1))}>
                  {units.error ? '다시 시도' : '더 보기'}
                </Button>
              </div>
            )}
          </section>
          <aside className="flex flex-col gap-3">
            <UnitSummaryCard {...summary} />
            <p className="px-1 text-label text-ink-3">호실마다 해야 할 일이 있으면 줄 오른쪽에 버튼 하나만 보여요.</p>
          </aside>
        </div>
      )}

      {[contracts.error, ownerships.error, logs.error].filter(Boolean).slice(0, 1).map((error) => (
        <NoticeBox key="join-error">{error.message}</NoticeBox>
      ))}

      {isRegisterOpen && (
        <PropertyRegisterModal onClose={onCloseRegister ?? (() => onNavigate('buildingList', {}, { replace: true }))} onRegistered={onRegistered} onUnauthorized={onUnauthorized} />
      )}
    </div>
  );
};
