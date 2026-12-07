import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, FilterChip, Pagination, Skeleton } from '@butler/ui';
import { ReasonDialog } from '../components/ReasonDialog/ReasonDialog';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { StatusText } from '../components/StatusText/StatusText';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { END_REASON_LABEL, VERIFICATION_STATUS_DOT, VERIFICATION_STATUS_LABEL } from '../constants/labels';
import { useGetAdminOwnershipList } from '../hooks/useGetAdminOwnershipList';
import { usePostAdminOwnershipAction } from '../hooks/usePostAdminOwnershipAction';
import { formatDate } from '../utils/formatDate';

const PAGE_SIZE = 20;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 소유자 칸이 두 줄(이름 + 이메일)이라 행 높이는 37px.
const COLUMNS = [
  { label: '호실', width: 'w-32' },
  { label: '소유자', width: 'w-24', lines: 2 },
  { label: '권리자 인증', width: 'w-16' },
  { label: '시작일', width: 'w-20' },
  { label: '종료', width: 'w-12' },
  { label: '관리', width: 'w-24', align: 'right' },
];
const STATUS_OPTIONS = [
  { value: '', label: '전체' },
  ...['UNVERIFIED', 'VERIFIED', 'EXPIRED', 'REVOKED'].map((value) => ({
    value,
    label: VERIFICATION_STATUS_LABEL[value],
  })),
];

// 철회·종료 대화상자 문구. 운영자 종료는 계약이 있어도 진행된다(api-contract.md 3장).
const ACTION_COPY = {
  revoke: {
    title: '권리자 인증 취소',
    description: '이 소유 관계의 인증 상태를 인증 취소로 바꿉니다. 소유 관계는 그대로 유지됩니다.',
    confirmLabel: '인증 취소하기',
    done: '인증을 취소했습니다.',
  },
  end: {
    title: '소유 관계 종료',
    description: '운영자 종료는 진행 중인 계약이 있어도 종료됩니다. 계약은 이전 소유자·임차인에게 읽기 전용으로 남습니다.',
    confirmLabel: '종료하기',
    done: '소유 관계를 종료했습니다.',
  },
};

// 소유 관계 관리(docs/34 #412). 인증 상태 칩·쪽 번호는 URL 쿼리에 둔다. 칩은 고르면 바로 건다. 활성 소유 관계만 철회·종료할 수 있다.
export const OwnershipListPage = ({ onNavigate, onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const verificationStatus = searchParams.get('verificationStatus') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  // { action: 'revoke' | 'end', ownership }
  const [pending, setPending] = useState(null);
  const [notice, setNotice] = useState(null);

  const { data, error, isLoading, isPlaceholderData, refetch } = useGetAdminOwnershipList(
    {
      verificationStatus: verificationStatus || undefined,
      page,
      size: PAGE_SIZE,
    },
    { onUnauthorized },
  );
  const ownershipAction = usePostAdminOwnershipAction({ onUnauthorized });
  const resetAction = ownershipAction.reset;

  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries({ page: undefined, ...changes }).forEach(([key, value]) => {
      if (value) next.set(key, String(value));
      else next.delete(key);
    });
    setSearchParams(next);
  };

  const openAction = (action, ownership) => {
    setNotice(null);
    setPending({ action, ownership });
  };

  const closeAction = useCallback(() => {
    setPending(null);
    resetAction();
  }, [resetAction]);

  const handleSubmit = async (reason) => {
    const { data: updated } = await ownershipAction.mutate(pending.action, pending.ownership.id, { reason });
    if (!updated) return;
    setNotice(`${updated.property.displayName}: ${ACTION_COPY[pending.action].done}`);
    closeAction();
    refetch();
  };

  const totalPages = data ? Math.ceil(data.meta.total / data.meta.size) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="권리자 인증 상태" className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((option) => (
            <FilterChip
              key={option.value}
              selected={verificationStatus === option.value}
              onClick={() => updateParams({ verificationStatus: option.value })}
            >
              {option.label}
            </FilterChip>
          ))}
        </div>
        <span className="ml-auto">
          {data ? (
            <span className="font-num text-body text-ink-3">총 {data.meta.total.toLocaleString('ko-KR')}건</span>
          ) : (
            isLoading && <Skeleton className="h-4 w-16" />
          )}
        </span>
      </div>

      {notice && (
        <p role="status" className="rounded-btn bg-ok-soft px-4 py-3 text-body text-ok-ink">
          {notice}
        </p>
      )}

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <TableSkeleton flat columns={COLUMNS} rows={PAGE_SIZE} rowHeight={37} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 소유 관계가 없습니다.</StatusMessage>}
        {data && data.items.length > 0 && (
          <div className={`w-full overflow-x-auto [contain:inline-size] ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <table className="w-full border-separate border-spacing-0 text-body">
              <thead>
                <tr className="text-left">
                  {COLUMNS.map((column, index) => (
                    <th key={column.label} className={flatThClass(index, COLUMNS.length - 1, column.align)}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={FLAT_TBODY_CLASS}>
                {data.items.map((ownership) => (
                  <tr key={ownership.id} className="hover:bg-surface-2">
                    <td className={`${FLAT_TD_CLASS} font-semibold text-ink`}>{ownership.property.displayName}</td>
                    <td className={FLAT_TD_CLASS}>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate('userDetail', {
                            userId: ownership.owner.id,
                          })
                        }
                        className="text-left text-ink hover:underline"
                      >
                        {ownership.owner.name}
                        <span className="block text-chip text-ink-3">{ownership.owner.email}</span>
                      </button>
                    </td>
                    <td className={FLAT_TD_CLASS}>
                      <StatusText dot={VERIFICATION_STATUS_DOT[ownership.verificationStatus]}>
                        {VERIFICATION_STATUS_LABEL[ownership.verificationStatus] ?? ownership.verificationStatus}
                      </StatusText>
                    </td>
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDate(ownership.startedAt)}</td>
                    <td className={`${FLAT_TD_CLASS} text-ink-2`}>
                      {ownership.isActive ? (
                        '활성'
                      ) : (
                        <>
                          <span className="font-num">{formatDate(ownership.endedAt)}</span>
                          <span className="block text-chip text-ink-3">{END_REASON_LABEL[ownership.endReason] ?? ownership.endReason}</span>
                        </>
                      )}
                    </td>
                    <td className={FLAT_TD_CLASS}>
                      {ownership.isActive && (
                        <div className="flex justify-end gap-2">
                          {ownership.verificationStatus !== 'REVOKED' && (
                            <Button variant="secondary" size="sm" onClick={() => openAction('revoke', ownership)}>
                              인증 취소
                            </Button>
                          )}
                          <Button variant="secondary" size="sm" onClick={() => openAction('end', ownership)}>
                            종료
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-label text-ink-3">활성 소유 관계만 인증 취소·종료할 수 있습니다. 누르면 사유를 적는 창이 열립니다.</p>

      <Pagination page={page} totalPages={totalPages} onChange={(next) => updateParams({ page: next })} />

      {pending && (
        <ReasonDialog
          title={`${ACTION_COPY[pending.action].title}: ${pending.ownership.property.displayName}`}
          description={ACTION_COPY[pending.action].description}
          confirmLabel={ACTION_COPY[pending.action].confirmLabel}
          error={ownershipAction.error}
          isLoading={ownershipAction.isLoading}
          onSubmit={handleSubmit}
          onClose={closeAction}
        />
      )}
    </div>
  );
};
