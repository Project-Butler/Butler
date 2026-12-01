import { BuildingArt, Button } from '@butler/ui';
import { ChevronRight } from 'lucide-react';
import { daysBetween, formatContractAmount, formatDday } from '../../utils/contract';
import { formatFloor } from '../../utils/floor';
import { getPropertyStatusBadge, getUnitTypeLabel } from '../../utils/unitListing';
import { getVerificationBadge } from '../../utils/verificationBadge';

// 내 부동산 호실 한 줄(docs/25 시안 W-목록, 호실 한 줄씩 — 단지 묶음 없음).
// 칸: 단지 건물 그림 · 호실(단지 동·호 / ● 상태 · 인증 · 방·층) · 임차인·보증금/월세 · 다음 일정(D-day, 계약 중이면 남은 기간 막대) · 해야 할 행동 버튼 최대 하나 · 꺾쇠.
// 줄 전체가 호실 상세로 가는 링크이고, 버튼은 그 위에서 따로 눌린다(누르면 줄 이동은 하지 않는다).
export const UNIT_ROW_COLUMNS = 'grid-cols-[40px_minmax(0,1fr)_96px_120px_108px_16px]';

const STATUS_DOT = { LEASED: 'bg-accent', CONTRACT_PENDING: 'bg-warn', VACANT: 'bg-warn' };
const SOON_DAYS = 90;
const EVENT_LABEL = { CONTRACT_START: '시작', RENT: '입금일', CONTRACT_END: '종료', VERIFICATION_EXPIRY: '인증 만료' };

// 줄 끝 "해야 할 행동"(utils/unitCard getNeededAction 결과 → 문구·이동). 지금 카드와 같은 행동이다.
const ACTIONS = {
  VERIFY: { label: '권리자 인증하기', variant: 'verifyOutline', key: 'propertyVerify' },
  RENEW: { label: '인증 다시 하기', variant: 'verifyOutline', key: 'propertyVerify' },
  INQUIRY: { label: '문의하기', variant: 'secondary', key: 'supportInquiry' },
  CONTRACT: { label: '계약 등록', variant: 'primary', key: 'contractRegister' },
  RENT_DAY: { label: '입금일 입력', variant: 'secondary', key: 'propertyDetail' },
};

const SubLine = ({ property, verificationStatus }) => {
  const status = getPropertyStatusBadge(property.status);
  const verification = getVerificationBadge(verificationStatus);
  const spec = [getUnitTypeLabel(property.myListing?.unitType), formatFloor(property.floor)].filter(Boolean);
  return (
    <span className="flex min-w-0 items-center gap-1 truncate text-label text-ink-3">
      <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-ink">
        <i aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[property.status] ?? 'bg-warn'}`} />
        {status.label}
      </span>
      <span>·</span>
      <span className={verificationStatus === 'VERIFIED' ? '' : 'font-semibold text-warn-ink'}>
        {verificationStatus === 'VERIFIED' ? verification.label : verificationStatus === 'UNVERIFIED' || !verificationStatus ? '인증 필요' : verification.label}
      </span>
      {spec.length > 0 && <span className="truncate font-num tabular-nums">· {spec.join(' · ')}</span>}
    </span>
  );
};

const ScheduleCell = ({ event, contract, today }) => {
  if (!event) return <span className="text-label text-ink-3">다가오는 일정 없음</span>;
  const days = daysBetween(today, event.date);
  const isSoon = event.kind === 'CONTRACT_END' && days < SOON_DAYS;
  const [, month, day] = event.date.split('-');
  const label = EVENT_LABEL[event.kind] ?? event.label;
  // 계약 중이면 남은 기간 막대(design.md §7-5: 높이 4, 빈 곳 surface-2, 찬 곳 slot, 임박 warn)
  const hasBar = contract && contract.status !== 'UPCOMING' && contract.startDate && contract.endDate;
  const elapsed = hasBar ? Math.min(100, Math.max(0, (daysBetween(contract.startDate, today) / Math.max(1, daysBetween(contract.startDate, contract.endDate))) * 100)) : 0;
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate whitespace-nowrap font-num text-label tabular-nums text-ink-3">
        <b className={`font-semibold ${isSoon ? 'text-warn-ink' : 'text-ink-2'}`}>{formatDday(days)}</b> · {event.kind === 'LOG' ? label : `${Number(month)}.${String(day).padStart(2, '0')} ${label}`}
      </span>
      {hasBar && event.kind === 'CONTRACT_END' && (
        <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-surface-2">
          <span className={`block h-full ${isSoon ? 'bg-warn' : 'bg-slot'}`} style={{ width: `${elapsed}%` }} />
        </span>
      )}
    </span>
  );
};

export const UnitRow = ({ property, contract, ownership, nextEvent, action, artIndex, today, onNavigate }) => {
  const actionDef = action ? ACTIONS[action] : null;
  const verificationStatus = ownership?.verificationStatus ?? property.myRelation?.verificationStatus;
  const openDetail = () => onNavigate('propertyDetail', { propertyId: property.id });
  const runAction = (event) => {
    event.stopPropagation();
    if (actionDef.key === 'contractRegister') onNavigate('contractRegister', { propertyId: property.id });
    else if (actionDef.key === 'supportInquiry') onNavigate('supportInquiry');
    else onNavigate(actionDef.key, { propertyId: property.id });
  };

  return (
    <li className="border-t border-line first:border-t-0">
      <div
        role="link"
        tabIndex={0}
        aria-label={`${property.displayName} 호실 상세`}
        onClick={openDetail}
        onKeyDown={(event) => event.key === 'Enter' && event.target === event.currentTarget && openDetail()}
        className={`-mx-2 grid cursor-pointer ${UNIT_ROW_COLUMNS} items-center gap-3 rounded-btn px-2 py-3 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2">
          <BuildingArt index={artIndex} size={28} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-semibold text-ink">{property.displayName}</span>
          <SubLine property={property} verificationStatus={verificationStatus} />
        </span>
        <span className="min-w-0 text-label">
          {contract ? (
            <>
              <span className="block truncate font-semibold text-ink">{contract.tenantName}</span>
              <span className="block truncate font-num tabular-nums text-ink-3">{formatContractAmount(contract)}</span>
            </>
          ) : (
            <span className="text-ink-3">비어 있는 호실</span>
          )}
        </span>
        <ScheduleCell event={nextEvent} contract={contract} today={today} />
        <span className="flex justify-end">
          {actionDef && (
            <Button variant={actionDef.variant} size="sm" className="whitespace-nowrap" onClick={runAction}>
              {actionDef.label}
            </Button>
          )}
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
      </div>
    </li>
  );
};
