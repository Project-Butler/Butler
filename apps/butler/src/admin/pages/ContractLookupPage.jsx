import { useState } from 'react';
import { Button } from '@butler/ui';
import { SearchField } from '../components/SearchField/SearchField';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { AUDIT_ACTION_LABEL } from '../constants/labels';
import { useGetAdminAuditLogList } from '../hooks/useGetAdminAuditLogList';
import { formatDateTime } from '../utils/formatDate';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECENT_SIZE = 5;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 마지막 칸은 [열기] 버튼(32px)이 가장 크다.
const COLUMNS = [
  { label: '시각', width: 'w-28' },
  { label: '기록', width: 'w-20' },
  { label: '계약 ID', width: 'w-64' },
  { label: '수행자', width: 'w-20' },
  { label: '관리', width: 'w-12', align: 'right' },
];

const shortId = (id) => (id ? `${id.slice(0, 8)}…` : '-');

// 계약 메뉴(docs/34 #412 A안). 운영자는 계약을 건별로만 보므로 전체 목록 대신 계약 ID로 찾아 들어간다.
// 아래에는 최근 계약 기록(감사 로그의 대상 종류 '계약', 최근 5건)을 보여 주고, [열기]로 그 계약 상세에 간다.
// 계약 목록 API는 없다 — 감사 로그 API(GET /admin/audit-logs?resourceType=CONTRACT)만 쓴다.
export const ContractLookupPage = ({ onNavigate, onUnauthorized }) => {
  const [contractId, setContractId] = useState('');
  const [inputError, setInputError] = useState(null);
  const recent = useGetAdminAuditLogList({ resourceType: 'CONTRACT', size: RECENT_SIZE }, { onUnauthorized });

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = contractId.trim();
    if (!UUID_PATTERN.test(trimmed)) {
      setInputError('계약 ID(UUID) 형식이 아닙니다.');
      return;
    }
    onNavigate('contractDetail', { contractId: trimmed });
  };

  const changeContractId = (value) => {
    setContractId(value);
    setInputError(null);
  };

  const logs = recent.data?.items ?? [];
  const lastColumn = COLUMNS.length - 1;

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} noValidate role="search" className="space-y-1.5">
        <div className="flex items-center gap-2">
          <SearchField
            label="계약 ID"
            placeholder="계약 ID (UUID)"
            value={contractId}
            onChange={changeContractId}
            onClear={() => changeContractId('')}
            className="w-[26rem]"
            invalid={Boolean(inputError)}
            mono
          />
          <Button type="submit" variant="secondary">
            찾기
          </Button>
        </div>
        {inputError && (
          <p role="alert" className="text-chip text-crit-ink">
            {inputError}
          </p>
        )}
      </form>

      <section aria-labelledby="recent-contract-logs" className="space-y-3 pt-2">
        <div className="flex items-baseline justify-between">
          <h3 id="recent-contract-logs" className="text-body font-semibold text-ink">
            최근 계약 기록
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('auditLogs', undefined, '?resourceType=CONTRACT')}
            className="text-chip font-medium text-ink-3 hover:text-ink hover:underline"
          >
            감사 로그에서 모두 보기 →
          </button>
        </div>

        {recent.error && (
          <StatusMessage tone="error" onRetry={recent.refetch}>
            {recent.error.message}
          </StatusMessage>
        )}
        {recent.isLoading && !recent.data && <TableSkeleton flat columns={COLUMNS} rows={RECENT_SIZE} rowHeight={32} />}
        {recent.data && logs.length === 0 && <StatusMessage>아직 계약 기록이 없습니다.</StatusMessage>}
        {logs.length > 0 && (
          <div className="w-full overflow-x-auto [contain:inline-size]">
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
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-2">
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(log.createdAt)}</td>
                    <td className={`${FLAT_TD_CLASS} font-semibold text-ink`}>{AUDIT_ACTION_LABEL[log.action] ?? log.action}</td>
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-2`}>{log.resourceId ?? '-'}</td>
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-2`}>{log.actorType === 'SYSTEM' ? '시스템' : shortId(log.actorId)}</td>
                    <td className={`${FLAT_TD_CLASS} text-right`}>
                      {log.resourceId && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            onNavigate('contractDetail', {
                              contractId: log.resourceId,
                            })
                          }
                        >
                          열기
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-label text-ink-3">계약은 목록 없이 건별로 봅니다. 위에 계약 ID를 넣거나 최근 기록에서 [열기]를 누르세요.</p>
      </section>
    </div>
  );
};
