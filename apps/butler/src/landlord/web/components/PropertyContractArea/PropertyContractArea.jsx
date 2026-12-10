import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { queryKey } from '@butler/api-client';
import { Badge, Button, PageSkeleton } from '@butler/ui';
import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  History,
  Info,
  KeyRound,
  Link2,
  Phone,
  Plus,
  Send,
  ShieldAlert,
  StickyNote,
  User,
  Wallet,
} from 'lucide-react';
import { ContractTermination } from '../ContractTermination/ContractTermination';
import { IconTile } from '../../../../shared/IconTile/IconTile';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { TenantInviteModal } from '../TenantInviteModal/TenantInviteModal';
import { daysBetween, formatDday, getTodayKST } from '../../../../shared/contractFormat';
import { slashDate } from '../../../../shared/displayDate';
import { useGetContract } from '../../../../shared/useGetContract';
import { useGetContractList } from '../../hooks/useGetContractList';
import { getPreviousOwnerContractMessage, useGetPreviousOwnerContractNotice } from '../../hooks/useGetPreviousOwnerContractNotice';
import { useGetTenantInvitationList } from '../../hooks/useGetTenantInvitationList';
import {
  CONTRACT_LEGAL_NOTICE,
  formatContractAmount,
  formatPeriod,
  formatPhone,
  formatRentPaymentDay,
  formatWon,
  getContractDdayBadge,
  getContractStatusBadge,
  getPastContractDisplay,
  getEndedOwnershipNotice,
  getLeaseTypeLabel,
  isContractInProgress,
} from '../../utils/contract';
import { getInvitationChip, hasVerifyFailureAlert, isAccountNameDifferent } from '../../utils/tenantInvite';

const PAST_SIZE = 10;

// 계약 정보 한 칸(docs/25 시안: 테두리 칸 → 카드 없는 숫자). icon 은 받지만 그리지 않는다(글자만).
const Cell = ({ label, children }) => (
  <div>
    <p className="text-label text-ink-3">{label}</p>
    <div className="mt-0.5 flex items-center gap-2 font-num text-card-sm font-semibold tabular-nums text-ink">{children}</div>
  </div>
);

// 계약 남은 기간 막대(design.md §7-5 웹: 높이 10, 빈 곳 dash, 찬 곳 accent, 손잡이 22). 시작 전이면 그리지 않는다.
const PeriodBar = ({ contract }) => {
  const today = getTodayKST();
  const total = Math.max(1, daysBetween(contract.startDate, contract.endDate));
  const elapsed = Math.min(100, Math.max(0, (daysBetween(contract.startDate, today) / total) * 100));
  return (
    <div className="mt-4" aria-hidden="true">
      <div className="relative h-2.5 rounded-full bg-dash">
        <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${elapsed}%` }} />
        <span className="absolute top-1/2 h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[5px] border-accent bg-surface" style={{ left: `${elapsed}%` }} />
      </div>
      <div className="relative mt-2 flex justify-between font-num text-chip tabular-nums text-ink-3">
        <span>{slashDate(contract.startDate)} 시작</span>
        <span className="absolute -translate-x-1/2 font-bold text-accent" style={{ left: `${elapsed}%` }}>
          오늘
        </span>
        <span>{slashDate(contract.endDate)} 종료</span>
      </div>
    </div>
  );
};

const CHIP_ICON = { PENDING: Clock, ACCEPTED: Link2 };
const ACTION_LABEL = { reissue: '링크 다시 만들기', renew: '새 링크 만들기', invite: '임차인 초대' };

// 임차인 앱 연결 상태(A4): 초대 대기 · 링크 만료 · 앱 연결됨 칩과 [링크 다시 만들기]·[새 링크 만들기]·[임차인 초대].
// 대기 칩의 만료일과 본인 확인 실패 안내는 최신 초대(A-07)로 읽는다. 읽기 전용 계약은 버튼 없이 칩만 보여 준다.
const TenantInviteStatus = ({ contract, invitationsReloadKey, onInvite, onUnauthorized }) => {
  const invitationStatus = contract.tenant?.invitationStatus ?? null;
  const needsLatest = !contract.isReadOnly && invitationStatus === 'PENDING';
  const invitations = useGetTenantInvitationList(needsLatest ? contract.id : undefined, { onUnauthorized });
  const { refetch } = invitations;
  useEffect(() => {
    if (invitationsReloadKey > 0) refetch();
  }, [invitationsReloadKey, refetch]);

  const latest = invitations.data?.[0];
  const chip = getInvitationChip(invitationStatus, latest);
  const action = contract.isReadOnly ? null : chip.action;
  const ChipIcon = CHIP_ICON[chip.kind];
  const accountName = contract.tenant?.accountName;
  const showFailureAlert = hasVerifyFailureAlert(invitationStatus, latest);

  // 읽기 전용인데 초대한 적도 없으면 이 줄을 그리지 않는다.
  if (!chip.label && !action) return null;

  return (
    <div className="space-y-2 py-3">
      <div className="flex items-center gap-3">
        <p className="text-sub font-semibold text-ink-2">임차인 앱</p>
        {chip.label ? (
          <Badge tone={chip.tone} className="inline-flex items-center gap-1 font-num tabular-nums">
            {ChipIcon && <ChipIcon size={12} aria-hidden="true" />}
            {chip.label}
          </Badge>
        ) : (
          <span className="text-sub text-ink-3">아직 초대하지 않았어요. 링크를 보내면 임차인이 앱에서 계약서를 보고 수리 요청을 보내요.</span>
        )}
        <span className="flex-1" />
        {action && (
          <Button variant={action === 'reissue' ? 'secondary' : 'primary'} size="h44" onClick={onInvite} className="inline-flex shrink-0 items-center gap-1.5">
            {action === 'invite' && <Send size={15} aria-hidden="true" />}
            {ACTION_LABEL[action]}
          </Button>
        )}
      </div>
      {chip.kind === 'ACCEPTED' && accountName && (
        <p className="text-sub text-ink-3">
          앱 계정: <span className="text-ink-2">{accountName}</span> · 수리 요청을 앱으로 받아요
        </p>
      )}
      {chip.kind === 'ACCEPTED' && isAccountNameDifferent(accountName, contract.tenantName) && (
        <p className="flex items-center gap-1.5 text-sub text-warn-ink">
          <Info size={14} className="shrink-0" aria-hidden="true" />
          앱 계정 이름이 계약의 이름과 달라요
        </p>
      )}
      {showFailureAlert && (
        <p className="flex items-start gap-1.5 rounded-input bg-warn-soft px-3 py-2.5 text-sub text-warn-ink">
          <ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          본인 확인이 여러 번 실패했어요. 링크가 다른 사람에게 갔다면 새 링크를 만들어 보세요.
        </p>
      )}
      {invitations.error && <p className="text-sub text-crit-ink">{invitations.error.message}</p>}
    </div>
  );
};

// 다음 계약 종류: 지금 계약에서 이어 등록했으면 갱신, 아니면 새 임차인(시안 docs/22).
const getNextContractKind = (contract) => (contract.previousContractId ? { tone: 'success', label: '갱신' } : { tone: 'default', label: '새 임차인' });

// 다음 계약 한 줄(#295): 지금 계약 아래에 시작 전 계약을 보여 준다. [계약 보기]는 그 자리에서 펼친다
// (/contracts/:id 는 이 화면 자신이라 이동하지 않는다). 펼치면 연락처·금액·입금일·메모·초대 상태·[수정].
const NextContractRow = ({ contract, current, defaultOpen, invitationsReloadKey, onInvite, onEdit, onUnauthorized }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  useEffect(() => {
    if (defaultOpen) setIsOpen(true);
  }, [defaultOpen]);
  const detail = useGetContract(isOpen ? contract.id : undefined, { onUnauthorized });
  const full = detail.data;
  const kind = getNextContractKind(contract);
  const startsIn = daysBetween(getTodayKST(), contract.startDate);
  const handover = contract.previousContractId
    ? formatContractAmount(contract)
    : current && `퇴거 ${slashDate(current.terminatedOn ?? current.endDate)} → 입주 ${slashDate(contract.startDate)}`;

  return (
    <section className="mt-4 border-t border-dashed border-dash pt-3" aria-labelledby="next-contract-title">
      <p id="next-contract-title" className="mb-2 flex items-center gap-2 text-label font-semibold text-ink">
        <CalendarPlus size={15} className="text-ink-3" aria-hidden="true" />
        다음 계약
      </p>
      <div>
        <div className="flex items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
            <Badge tone={kind.tone}>{kind.label}</Badge>
            <span className="text-body font-semibold text-ink">{contract.tenantName}</span>
            <span className="font-num text-sub tabular-nums text-ink-2">{formatPeriod(contract)}</span>
            {/* 시작 전 계약 칩과 같은 말(입주 D-n, QA G4) */}
            <Badge tone="verified" className="font-num tabular-nums">입주 {formatDday(startsIn)}</Badge>
            {handover && <span className="font-num text-sub tabular-nums text-ink-3">{handover}</span>}
          </div>
          <Button
            variant="secondary"
            size="h44"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1"
          >
            계약 보기
            {isOpen ? <ChevronDown size={16} className="text-ink-3" aria-hidden="true" /> : <ChevronRight size={16} className="text-ink-3" aria-hidden="true" />}
          </Button>
        </div>
        {isOpen && (
          <div className="mt-3 rounded-input bg-surface-2">
            {detail.error && <NoticeBox className="m-4">{detail.error.message}</NoticeBox>}
            {!full && !detail.error && <PageSkeleton variant="text" rows={2} className="p-4" />}
            {full && (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 px-4 py-3 text-sub">
                  <dt className="text-ink-3">연락처</dt>
                  <dd className="font-num tabular-nums text-ink">{full.tenant?.phone ? formatPhone(full.tenant.phone) : '-'}</dd>
                  <dt className="text-ink-3">보증금 · 월세</dt>
                  <dd className="font-num tabular-nums text-ink">{formatContractAmount(full)}</dd>
                  <dt className="text-ink-3">월세 입금일</dt>
                  <dd className="text-ink">{full.rentPaymentDay != null ? formatRentPaymentDay(full.rentPaymentDay) : '-'}</dd>
                  <dt className="text-ink-3">메모</dt>
                  <dd className="whitespace-pre-wrap text-ink-2">{full.memo || '-'}</dd>
                </dl>
                <div className="border-t border-line">
                  <TenantInviteStatus contract={full} invitationsReloadKey={invitationsReloadKey} onInvite={() => onInvite(full)} onUnauthorized={onUnauthorized} />
                </div>
                {!full.isReadOnly && (
                  <div className="flex justify-end px-4 py-3">
                    <Button variant="secondary" size="h44" onClick={() => onEdit(full.id)}>
                      수정
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

// 지난 계약의 기간 칸. 중도 해지는 해지일을 강조하고 원래 종료일에 취소선, 시작 전 취소는 시작 예정일·취소일로 쓴다(#307).
const PastPeriod = ({ contract, kind }) => {
  if (kind === 'TERMINATED') {
    return (
      <span className="text-right font-num tabular-nums text-ink-3">
        {slashDate(contract.startDate)} ~ <span className="font-semibold text-crit">{slashDate(contract.terminatedOn)} 해지</span>
        <span className="block text-chip line-through">{slashDate(contract.endDate)}</span>
      </span>
    );
  }
  if (kind === 'CANCELLED') {
    return <span className="font-num tabular-nums text-ink-3">시작 예정 {slashDate(contract.startDate)} · {slashDate(contract.terminatedOn)} 취소</span>;
  }
  return <span className="font-num tabular-nums text-ink-3">{formatPeriod(contract)}</span>;
};

// 지난 계약 한 줄: 누르면 펼쳐서 연락처·메모·해지 내용을 본다(계약 상세 페이지를 대신한다).
const PastContractRow = ({ contract, defaultOpen, onUnauthorized }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const detail = useGetContract(isOpen ? contract.id : undefined, { onUnauthorized });
  const full = detail.data;
  const display = getPastContractDisplay(contract);
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center gap-3 py-2.5 text-left text-body hover:bg-surface-2"
      >
        {isOpen ? <ChevronDown size={16} className="text-ink-3" aria-hidden="true" /> : <ChevronRight size={16} className="text-ink-3" aria-hidden="true" />}
        <span className="w-16 shrink-0 text-label font-semibold text-ink-3">{display.badge.label}</span>
        <span className="w-24 truncate text-ink">{contract.tenantName}</span>
        <span className="flex-1 font-num tabular-nums text-ink-2">{formatContractAmount(contract)}</span>
        <PastPeriod contract={contract} kind={display.kind} />
      </button>
      {isOpen && (
        <dl className="mb-3 ml-7 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-input bg-surface-2 p-4 text-sub">
          {detail.error && <NoticeBox className="col-span-2">{detail.error.message}</NoticeBox>}
          {!full && !detail.error && <PageSkeleton variant="text" rows={2} className="col-span-2" />}
          {full && (
            <>
              <dt className="text-ink-3">연락처</dt>
              <dd className="font-num tabular-nums text-ink">{full.tenant?.phone ? formatPhone(full.tenant.phone) : '-'}</dd>
              <dt className="text-ink-3">월세 입금일</dt>
              <dd className="text-ink">{full.rentPaymentDay != null ? formatRentPaymentDay(full.rentPaymentDay) : '-'}</dd>
              {full.terminatedOn && (
                <>
                  <dt className="text-ink-3">해지일 · 사유</dt>
                  <dd className="text-ink">
                    <span className="font-num tabular-nums">{slashDate(full.terminatedOn)}</span> · {full.terminationReason || '-'}
                  </dd>
                </>
              )}
              <dt className="text-ink-3">메모</dt>
              <dd className="whitespace-pre-wrap text-ink-2">{full.memo || '-'}</dd>
            </>
          )}
        </dl>
      )}
    </li>
  );
};

// #290 같은 호실의 인증된 다른 소유자가 등록한 지금 계약(보기 전용). 계약은 한 사람만 등록하므로 이게 있으면 [계약 등록]을 숨긴다.
const CoOwnerContract = ({ contract }) => {
  const status = getContractStatusBadge(contract);
  return (
    <div className="flex items-center gap-4 rounded-input bg-surface-2 p-5">
      <IconTile icon={User} tone="mute" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-body font-semibold text-ink">
          {contract.tenantName}
          <Badge tone={status.tone}>{status.label}</Badge>
        </p>
        <p className="font-num text-sub tabular-nums text-ink-2">
          {formatContractAmount(contract)} · {formatPeriod(contract)}
        </p>
        <p className="mt-1 text-sub text-ink-3">다른 소유자({contract.landlord?.name ?? '-'})가 등록한 계약이에요. 보기만 할 수 있어요.</p>
      </div>
    </div>
  );
};

// 호실 상세의 계약 영역(계약 상세 페이지를 흡수). 지금 계약(진행 중 → 시작 전) 하나를 크게, 지난 계약은 펼쳐 보는 목록.
// 버튼은 이 영역 안에만: [해지](펼침)·[수정]·[갱신 계약 등록], 계약이 없으면 [계약 등록](인증 완료 호실만).
// focusContractId: /contracts/:id 로 들어온 계약. 지난 계약이면 펼쳐 둔다.
// autoInviteContractId: 계약 등록 직후 넘어온 새 계약 id. 그 계약을 불러와 초대 팝업을 A1부터 한 번 띄우고 onAutoInviteHandled로 알린다.
export const PropertyContractArea = ({
  propertyId,
  ownershipId,
  canRegister,
  focusContractId,
  autoInviteContractId,
  onAutoInviteHandled,
  sideSlot,
  onNavigate,
  onUnauthorized,
}) => {
  const hookOptions = { onUnauthorized };
  const queryClient = useQueryClient();
  // 지금 계약(첫째)과 다음 계약(둘째가 시작 전이면, #295). 같은 소유 관계 안에서는 기간이 겹치지 않아 종료일 순이 곧 시작 순이다.
  const currentList = useGetContractList({ ownershipId, status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: 2 }, hookOptions);
  const pastList = useGetContractList(
    { ownershipId, status: 'EXPIRED,TERMINATED', includeEndedOwnership: 'true', sort: 'startDate:desc', size: PAST_SIZE },
    hookOptions,
  );
  const currentItems = currentList.data?.items ?? [];
  const currentId = currentItems[0]?.id;
  const listedNext = currentItems[1]?.status === 'UPCOMING' ? currentItems[1] : undefined;
  // /contracts/:id 로 들어온 계약이 위 두 목록에 없으면(시작 전 계약이 여럿이거나 지난 계약이 PAST_SIZE 밖) 따로 불러온다.
  // 내 소유 관계의 계약만 보여 준다 — 공동 소유자·예전 소유 관계의 계약은 펼치지 않는다.
  const listedIds = [...currentItems, ...(pastList.data?.items ?? [])].map((item) => item.id);
  const needsFocusLookup = Boolean(focusContractId && currentList.data && pastList.data && !listedIds.includes(focusContractId));
  const focusLookup = useGetContract(needsFocusLookup ? focusContractId : undefined, hookOptions);
  const focusExtra = needsFocusLookup && focusLookup.data?.ownershipId === ownershipId ? focusLookup.data : undefined;
  const nextContract = focusExtra?.status === 'UPCOMING' ? focusExtra : listedNext;
  const extraPast = focusExtra?.status === 'EXPIRED' || focusExtra?.status === 'TERMINATED' ? focusExtra : undefined;
  const currentQuery = useGetContract(currentId, hookOptions);
  const contract = currentQuery.data;
  // 내 계약이 없을 때만 다른 소유자의 지금 계약을 본다(인증된 소유자만, #290).
  const coOwnerList = useGetContractList(
    { propertyId, coOwners: 'true', status: 'ACTIVE,EXPIRING_SOON,UPCOMING', sort: 'endDate:asc', size: 1 },
    { onUnauthorized, enabled: Boolean(canRegister && propertyId && currentList.data && !currentId) },
  );
  const coOwnerContract = !currentId ? coOwnerList.data?.items[0] : undefined;
  const coOwnerChecked = !canRegister || Boolean(coOwnerList.data) || Boolean(coOwnerList.error);
  // 내 계약이 없을 때, 집을 판 이전 소유자의 진행 중 계약이 있으면 종료일만 알려 준다(#301).
  const previousOwnerNotice = useGetPreviousOwnerContractNotice(propertyId, {
    enabled: Boolean(canRegister && currentList.data && !currentId),
    onUnauthorized,
  });
  const previousOwnerMessage = !currentId ? getPreviousOwnerContractMessage(previousOwnerNotice.data) : null;
  const [isTerminating, setIsTerminating] = useState(false);
  const pastContracts = extraPast ? [extraPast, ...(pastList.data?.items ?? [])] : (pastList.data?.items ?? []);
  const [inviteModal, setInviteModal] = useState(null); // { contract, startStep } | null
  const [invitationsReloadKey, setInvitationsReloadKey] = useState(0);

  // 등록 직후 팝업: 갱신 계약(시작 전)은 지금 계약 자리에 안 보일 수 있어 그 계약을 따로 불러온다. 한 번만 띄운다.
  const [pendingAutoInviteId, setPendingAutoInviteId] = useState(autoInviteContractId);
  const autoInviteQuery = useGetContract(pendingAutoInviteId, hookOptions);
  useEffect(() => {
    if (!pendingAutoInviteId || (!autoInviteQuery.data && !autoInviteQuery.error)) return;
    if (autoInviteQuery.data && !autoInviteQuery.data.isReadOnly) setInviteModal({ contract: autoInviteQuery.data, startStep: 'intro' });
    setPendingAutoInviteId(undefined);
    onAutoInviteHandled?.();
  }, [pendingAutoInviteId, autoInviteQuery.data, autoInviteQuery.error, onAutoInviteHandled]);

  // 초대한 계약(지금 계약·다음 계약·등록 직후 시작 전 계약)의 상세와 계약 목록을 새로 받고, 초대 목록도 다시 읽는다(#295).
  const handleInvited = () => {
    const invitedId = inviteModal?.contract.id;
    if (invitedId) queryClient.invalidateQueries({ queryKey: [queryKey.CONTRACT_DETAIL, invitedId] });
    queryClient.invalidateQueries({ queryKey: [queryKey.CONTRACTS] });
    setInvitationsReloadKey((prev) => prev + 1);
  };

  const refresh = () => {
    setIsTerminating(false);
    currentList.refetch();
    pastList.refetch();
  };

  const canEdit = contract && !contract.isReadOnly;
  const canRenew = canEdit && isContractInProgress(contract.status);
  const status = contract && getContractStatusBadge(contract);
  const dday = contract && getContractDdayBadge(contract);
  const endedOwnershipNotice = contract && getEndedOwnershipNotice(contract.endReason);
  const isMonthly = contract?.leaseType === 'MONTHLY';
  const goEdit = () => onNavigate('contractEdit', { contractId: contract.id });

  // 계약 행동(docs/25 시안: 오른쪽 회색 "계약" 카드). 지금 계약이 있으면 D-day + [갱신 계약 등록](주요) · [계약 수정](보조) · 계약 해지(글자),
  // 없으면 [계약 등록](인증 완료 호실만). 버튼 조건은 지금과 같다. sideSlot 이 없으면(다른 화면) 섹션 머리에 둔다.
  const canRegisterHere = !contract && canRegister && currentList.data && coOwnerChecked && !coOwnerContract;
  const sideCard = (contract || canRegisterHere) && (
    <section aria-label="계약 행동" className="rounded-card bg-surface-2 px-6 py-5">
      <div className="flex items-center gap-2">
        <h2 className="text-section font-bold text-ink">계약</h2>
        {status && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-label font-semibold text-ink">
            <i aria-hidden="true" className={`h-2 w-2 rounded-full ${contract.status === 'UPCOMING' ? 'bg-slot' : dday?.tone === 'danger' || dday?.tone === 'warning' ? 'bg-warn' : 'bg-accent'}`} />
            {status.label}
          </span>
        )}
      </div>
      {contract ? (
        <p className="mt-1.5 font-num text-kpi font-bold tabular-nums text-accent">
          {dday ? (dday.isMoveIn ? dday.shortLabel : dday.label) : '-'}
          <span className="ml-1.5 text-body font-medium text-ink-3">{slashDate(contract.endDate)} 종료</span>
        </p>
      ) : (
        <p className="mt-1.5 text-body text-ink-3">비어 있는 호실이에요. 계약을 등록하면 금액·기간·입금일을 여기서 관리해요.</p>
      )}
      <div className="mt-4 grid gap-2">
        {contract && canEdit && canRenew && (
          <Button size="h44" className="w-full" onClick={() => onNavigate('contractRegister', { renewFrom: contract.id })}>
            <Plus size={16} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
            갱신 계약 등록
          </Button>
        )}
        {contract && canEdit && (
          <Button variant="secondary" size="h44" className="w-full" onClick={goEdit}>
            계약 수정
          </Button>
        )}
        {contract && canEdit && !isTerminating && (
          <button type="button" onClick={() => setIsTerminating(true)} className="min-h-10 justify-self-center px-3 text-body font-semibold text-crit-ink">
            계약 해지
          </button>
        )}
        {canRegisterHere && (
          <Button size="h44" className="w-full" onClick={() => onNavigate('contractRegister', { propertyId })}>
            <Plus size={16} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
            계약 등록
          </Button>
        )}
      </div>
    </section>
  );

  const isLoading = (currentList.isLoading && !currentList.data) || (currentId && !contract && !currentQuery.error);

  return (
    <section className="property-detail-page__contract-area" aria-labelledby="contract-area-title">
      {sideSlot ? createPortal(sideCard, sideSlot) : sideCard && <div className="mb-4">{sideCard}</div>}
      <div className="flex items-baseline gap-2 pb-2">
        <h2 id="contract-area-title" className="text-section font-bold text-ink">
          지금 계약
        </h2>
        {contract && (
          <span className="text-body text-ink-3">
            {getLeaseTypeLabel(contract.leaseType)} · {CONTRACT_LEGAL_NOTICE}
          </span>
        )}
      </div>
      {currentList.error && <NoticeBox className="mb-4">{currentList.error.message}</NoticeBox>}
      {currentQuery.error && <NoticeBox className="mb-4">{currentQuery.error.message}</NoticeBox>}
      {isLoading && <PageSkeleton variant="text" rows={3} />}

      {!isLoading && !contract && previousOwnerMessage && (
        <NoticeBox tone="warn" className="mb-4">
          {previousOwnerMessage}
        </NoticeBox>
      )}
      {!isLoading && !contract && coOwnerContract && <CoOwnerContract contract={coOwnerContract} />}
      {coOwnerList.error && <NoticeBox className="mb-4">{coOwnerList.error.message}</NoticeBox>}
      {!isLoading && !contract && currentList.data && coOwnerChecked && !coOwnerContract && (
        <div className="flex items-center gap-4 rounded-input bg-surface-2 p-5">
          <IconTile icon={KeyRound} tone="mute" />
          <div>
            <p className="text-body font-semibold text-ink">비어 있는 호실이에요</p>
            <p className="text-sub text-ink-3">
              {canRegister ? '계약을 등록하면 금액·기간·입금일을 여기서 관리해요.' : '권리자 인증을 마치면 계약을 등록할 수 있어요.'}
            </p>
          </div>
        </div>
      )}

      {contract && (
        <>
          {endedOwnershipNotice && <NoticeBox tone="warn" className="mb-4">{endedOwnershipNotice}</NoticeBox>}
          <div className="flex items-center gap-3 py-2">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-body font-bold text-ink-2">
              {contract.tenantName?.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-card-sm font-semibold text-ink">
                {contract.tenantName}
                <span className="inline-flex items-center gap-1.5 text-label font-semibold text-ink">
                  <i aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${contract.status === 'UPCOMING' ? 'bg-slot' : 'bg-accent'}`} />
                  {status.label}
                </span>
              </p>
              <p className="inline-flex items-center gap-1.5 font-num text-sub tabular-nums text-ink-2">
                <Phone size={13} className="text-ink-3" aria-hidden="true" />
                {contract.tenant?.phone ? formatPhone(contract.tenant.phone) : '연락처 없음'}
              </p>
            </div>
          </div>
          <TenantInviteStatus
            contract={contract}
            invitationsReloadKey={invitationsReloadKey}
            onInvite={() => setInviteModal({ contract, startStep: 'documents' })}
            onUnauthorized={onUnauthorized}
          />
          <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-4">
            <Cell icon={Coins} label="보증금">{formatWon(contract.deposit)}</Cell>
            <Cell icon={Wallet} label="월세">{isMonthly ? formatWon(contract.monthlyRent) : '-'}</Cell>
            <Cell icon={CalendarDays} label="월세 입금일">
              {!isMonthly ? (
                '-'
              ) : contract.rentPaymentDay != null ? (
                formatRentPaymentDay(contract.rentPaymentDay)
              ) : (
                <span className="text-warn-ink">입력 필요</span>
              )}
              {isMonthly && canEdit && (
                <button type="button" onClick={goEdit} className="font-sans text-sub font-medium text-accent hover:text-accent-strong">
                  {contract.rentPaymentDay != null ? '변경' : '입력'}
                </button>
              )}
            </Cell>
            <Cell icon={CalendarDays} label="시작일">{slashDate(contract.startDate)}</Cell>
            <Cell icon={CalendarClock} label="종료일">{slashDate(contract.endDate)}</Cell>
            <Cell icon={Clock} label={dday?.isMoveIn ? '입주까지' : '남은 기간'}>
              {dday ? (dday.isMoveIn ? dday.shortLabel : dday.label) : '-'}
            </Cell>
          </div>
          {contract.startDate && contract.endDate && contract.status !== 'UPCOMING' && <PeriodBar contract={contract} />}
          {contract.memo && (
            <div className="mt-3 flex items-start gap-2 text-body text-ink-2">
              <StickyNote size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
              <span className="whitespace-pre-wrap">{contract.memo}</span>
            </div>
          )}
          {canEdit && isContractInProgress(contract.status) && !isTerminating && (
            <p className="mt-3 text-label text-ink-3">
              진행 중인 계약은 월세 입금일·연락처·메모만 고칠 수 있어요. 조건을 바꾸려면 갱신 계약을 등록하세요.
            </p>
          )}
          {contract.isReadOnly && <p className="mt-3 text-label text-ink-3">끝난 계약이나 소유가 끝난 호실의 계약은 보기만 할 수 있어요.</p>}
          {isTerminating && (
            <ContractTermination contract={contract} onTerminated={refresh} onCancel={() => setIsTerminating(false)} onUnauthorized={onUnauthorized} />
          )}
        </>
      )}

      {contract && nextContract && (
        <NextContractRow
          key={nextContract.id}
          contract={nextContract}
          current={contract}
          defaultOpen={nextContract.id === focusContractId}
          invitationsReloadKey={invitationsReloadKey}
          onInvite={(target) => setInviteModal({ contract: target, startStep: 'documents' })}
          onEdit={(contractId) => onNavigate('contractEdit', { contractId })}
          onUnauthorized={onUnauthorized}
        />
      )}

      {pastContracts.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-1 flex items-center gap-2 text-label font-semibold text-ink">
            <History size={15} className="text-ink-3" aria-hidden="true" />
            지난 계약
          </p>
          <ul>
            {pastContracts.map((past) => (
              <PastContractRow key={past.id} contract={past} defaultOpen={past.id === focusContractId} onUnauthorized={onUnauthorized} />
            ))}
          </ul>
        </div>
      )}
      {pastList.error && <NoticeBox className="mb-4">{pastList.error.message}</NoticeBox>}
      {inviteModal && (
        <TenantInviteModal
          contract={inviteModal.contract}
          startStep={inviteModal.startStep}
          onClose={() => setInviteModal(null)}
          onInvited={handleInvited}
          onUnauthorized={onUnauthorized}
        />
      )}
    </section>
  );
};
