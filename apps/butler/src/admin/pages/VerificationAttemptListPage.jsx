import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { Button, FilterChip } from '@butler/ui';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { LEDGER_KIND_LABEL, VERIFICATION_ATTEMPT_STATUS_LABEL, VERIFICATION_REASON_LABEL } from '../constants/labels';
import { useGetAdminOwnershipVerificationAttemptList } from '../hooks/useGetAdminOwnershipVerificationAttemptList';
import { formatDateTime } from '../utils/formatDate';

const PAGE_SIZE = 30;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 요청자 칸이 두 줄(이름 + 이메일)이라 행 높이는 37px.
// 사유·대장 칸은 글자가 길어(예: 대장 이름) 줄을 바꿀 수 있다. 표를 감싼 칸은 inline-size 격리로 내용 폭이 화면 틀을 넓히지 않게 하고,
// 그래도 좁으면 그 칸 안에서만 가로로 밀린다.
const COLUMNS = [
  { label: '요청 시각', width: 'w-28' },
  { label: '호실', width: 'w-24' },
  { label: '요청자', width: 'w-20', lines: 2 },
  { label: '상태', width: 'w-12' },
  { label: '사유', width: 'w-24' },
  { label: '대장', width: 'w-14' },
  { label: '읽은 소유자', width: 'w-8', align: 'right' },
  { label: '종료 시각', width: 'w-28' },
];
// 줄을 바꿀 수 있는 칸(사유·대장). 낱말 중간에서는 끊지 않는다.
const WRAP_TD_CLASS = `${FLAT_TD_CLASS.replace('whitespace-nowrap ', '')} break-keep`;
const FILTER_KEYS = ['status', 'reasonCode', 'ownershipId'];
const STATUS_OPTIONS = [{ value: '', label: '전체' }, ...Object.entries(VERIFICATION_ATTEMPT_STATUS_LABEL).map(([value, label]) => ({ value, label }))];

// 상태를 점 + 글자로(design.md §7-4). 발급 대기·대기 회색 · 진행 중 초록 · 인증 ok · 실패 빨강 글자.
const STATUS_DOT = { QUEUED: 'bg-slot', PENDING: 'bg-slot', RUNNING: 'bg-accent', VERIFIED: 'bg-ok', FAILED: 'bg-crit' };
const AttemptStatusText = ({ status }) => (
  <span
    className={`inline-flex items-center gap-2 whitespace-nowrap text-label font-semibold ${
      status === 'FAILED' ? 'text-crit-ink' : status === 'QUEUED' || status === 'PENDING' ? 'text-ink-3' : 'text-ink'
    }`}
  >
    <i aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[status] ?? 'bg-slot'}`} />
    {VERIFICATION_ATTEMPT_STATUS_LABEL[status] ?? status}
  </span>
);

const fieldClass = 'flex h-10 items-center rounded-input border border-dash bg-surface text-body text-ink focus-within:border-accent';

// 권리자 인증 시도와 실패 사유. 최근 순 커서 방식이다(docs/33 #409).
// 거르기는 URL 쿼리에 둔다. 상태 칩·실패 사유는 고르면 바로, 소유 관계 ID는 [찾기]·Enter로 건다.
// 따로 된 초기화는 없다 — 상태는 '전체' 칩, 사유는 '전체', ID는 칸 안 [×]로 각자 푼다.
// 사유는 관리자에게만 보인다. 이름·생년월일·대장 내용은 서버가 내려주지 않는다.
export const VerificationAttemptListPage = ({ onNavigate, onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? '']));
  const [ownershipInput, setOwnershipInput] = useState(applied.ownershipId);

  const { data, error, isLoading, isLoadingMore, isPlaceholderData, loadMore, refetch } = useGetAdminOwnershipVerificationAttemptList(
    {
      status: applied.status || undefined,
      reasonCode: applied.reasonCode || undefined,
      ownershipId: applied.ownershipId || undefined,
      size: PAGE_SIZE,
    },
    { onUnauthorized },
  );

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    const trimmed = value.trim();
    if (trimmed) next.set(key, trimmed);
    else next.delete(key);
    setSearchParams(next);
  };

  const handleOwnershipSubmit = (event) => {
    event.preventDefault();
    updateFilter('ownershipId', ownershipInput);
  };

  const clearOwnership = () => {
    setOwnershipInput('');
    updateFilter('ownershipId', '');
  };

  const lastColumn = COLUMNS.length - 1;

  return (
    <div className="space-y-4">
      <div role="group" aria-label="상태" className="flex flex-wrap items-center gap-2">
        {STATUS_OPTIONS.map((option) => (
          <FilterChip key={option.value} selected={applied.status === option.value} onClick={() => updateFilter('status', option.value)}>
            {option.label}
          </FilterChip>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className={`${fieldClass} w-60 px-3`}>
          <span className="sr-only">실패 사유</span>
          <select
            value={applied.reasonCode}
            onChange={(event) => updateFilter('reasonCode', event.target.value)}
            className="h-full w-full bg-transparent outline-none"
          >
            <option value="">실패 사유 · 전체</option>
            {Object.entries(VERIFICATION_REASON_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <form onSubmit={handleOwnershipSubmit} role="search" className="flex items-center gap-2">
          <label className={`${fieldClass} w-80 gap-2 pl-3 pr-1`}>
            <Search size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
            <span className="sr-only">소유 관계 ID</span>
            <input
              value={ownershipInput}
              onChange={(event) => setOwnershipInput(event.target.value)}
              placeholder="소유 관계 ID (UUID)"
              className="h-full min-w-0 flex-1 bg-transparent font-num outline-none placeholder:font-sans placeholder:text-ink-3"
            />
            {ownershipInput && (
              <button
                type="button"
                aria-label="소유 관계 ID 지우기"
                onClick={clearOwnership}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </label>
          <Button type="submit" variant="secondary">
            찾기
          </Button>
        </form>
      </div>

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <TableSkeleton flat columns={COLUMNS} rows={PAGE_SIZE} rowHeight={37} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 시도가 없습니다.</StatusMessage>}
        {data && data.items.length > 0 && (
          <div className={`w-full overflow-x-auto [contain:inline-size] ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <table className="w-full border-separate border-spacing-0 text-body">
              <thead>
                <tr className="text-left">
                  {COLUMNS.map((column, index) => (
                    <th key={column.label} className={flatThClass(index, lastColumn, column.align)}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={FLAT_TBODY_CLASS}>
                {data.items.map((attempt) => (
                  <tr key={attempt.id} className="hover:bg-surface-2">
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(attempt.createdAt)}</td>
                    <td className={`${FLAT_TD_CLASS} font-semibold text-ink`}>{attempt.displayName}</td>
                    <td className={FLAT_TD_CLASS}>
                      {attempt.requester ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('userDetail', { userId: attempt.requester.id })}
                          className="text-left text-ink hover:underline"
                        >
                          {attempt.requester.name}
                          <span className="block text-chip text-ink-3">{attempt.requester.email}</span>
                        </button>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className={FLAT_TD_CLASS}>
                      <AttemptStatusText status={attempt.status} />
                    </td>
                    <td className={`${WRAP_TD_CLASS} text-ink-2`}>
                      {attempt.reasonCode ? (VERIFICATION_REASON_LABEL[attempt.reasonCode] ?? attempt.reasonCode) : '-'}
                    </td>
                    <td className={`${WRAP_TD_CLASS} text-ink-2`}>
                      {attempt.ledgerKind ? (LEDGER_KIND_LABEL[attempt.ledgerKind] ?? attempt.ledgerKind) : '-'}
                    </td>
                    <td className={`${FLAT_TD_CLASS} text-right font-num text-ink-2`}>{attempt.ownerCount ?? '-'}</td>
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(attempt.finishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-label text-ink-3">인증 시도의 결과와 실패 사유입니다. 임대인에게는 사유가 보이지 않습니다.</p>

      {data?.meta.hasNext && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={loadMore} disabled={isLoadingMore}>
            더 보기
          </Button>
        </div>
      )}
    </div>
  );
};
