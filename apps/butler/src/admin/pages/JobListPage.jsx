import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Button, FilterChip } from '@butler/ui';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { StatusText } from '../components/StatusText/StatusText';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../components/TableSkeleton/TableSkeleton';
import { JOB_STATUS_DOT, JOB_STATUS_LABEL, JOB_TYPE_LABEL } from '../constants/labels';
import { useGetAdminJobList } from '../hooks/useGetAdminJobList';
import { usePostAdminJobRetry } from '../hooks/usePostAdminJobRetry';
import { usePostAdminJusoRefresh, usePostAdminKaptRefresh } from '../hooks/usePostAdminReferenceRefresh';
import { formatDateTime } from '../utils/formatDate';

const PAGE_SIZE = 30;
// 아래 표와 같은 열(불러오는 동안의 뼈대). 머리글을 바꾸면 여기도 같이 바꾼다. 작업 칸이 두 줄(종류 + ID)이라 행 높이는 37px.
const COLUMNS = [
  { label: '작업', width: 'w-24', lines: 2 },
  { label: '상태', width: 'w-12' },
  { label: '시도', width: 'w-6', align: 'right' },
  { label: '실패 사유', width: 'w-40' },
  { label: '만든 시각', width: 'w-28' },
  { label: '관리', width: 'w-16', align: 'right' },
];
// URL에 status가 없으면 실패 작업부터 보여 준다. 'ALL'이면 전체.
const DEFAULT_STATUS = 'FAILED';
const STATUS_OPTIONS = [
  ...['FAILED', 'PENDING', 'PROCESSING', 'SUCCEEDED'].map((value) => ({
    value,
    label: JOB_STATUS_LABEL[value],
  })),
  { value: 'ALL', label: '전체' },
];

// 실패 사유. job.error({ code, message })가 없으면 즉시 갱신 작업처럼 result 안에 남긴 error를 찾는다.
const getJobErrorText = (job) => {
  if (job.error) return job.error.message ?? job.error.code ?? JSON.stringify(job.error);
  const nested = Object.values(job.result ?? {}).find((value) => value?.error);
  return nested ? String(nested.error) : null;
};

// 즉시 갱신 결과 한 줄. 서버는 갱신이 실패해도 200으로 결과 요약(result.<대상>.error)을 돌려준다.
const toRefreshSummary = (label, key, data) => {
  const failure = data[key]?.error;
  if (failure) return { tone: 'error', text: `${label} 갱신에 실패했습니다: ${failure}` };
  const seconds = data.totalMs ? ` (${(data.totalMs / 1000).toFixed(1)}초)` : '';
  return { tone: 'ok', text: `${label} 갱신을 마쳤습니다${seconds}.` };
};

// 즉시 갱신 버튼. 결과 한 줄은 화면이 거르기 줄 아래에 보여 준다(onResult).
const RefreshButton = ({ label, resultKey, refresh, onResult, onDone }) => {
  const handleClick = async () => {
    onResult(null);
    const { data, error } = await refresh.mutate();
    if (data) onResult(toRefreshSummary(label, resultKey, data));
    if (error) onResult({ tone: 'error', text: error.message });
    if (data || error) onDone();
  };

  return (
    <Button variant="secondary" size="sm" onClick={handleClick} disabled={refresh.isLoading} className="inline-flex items-center gap-1.5">
      <Clock size={16} aria-hidden="true" />
      {refresh.isLoading ? `${label} 갱신 중…` : `${label} 즉시 갱신`}
    </Button>
  );
};

// 작업 관리(docs/34 #412). 실패 작업을 대기(PENDING)로 되돌리고, juso·K-apt 참고 데이터를 지금 갱신한다.
// 상태 칩은 고르면 바로 건다. 즉시 갱신 버튼 둘은 상태 칩 줄 오른쪽에 둔다(#388 "주요 버튼은 거르기 첫 줄 오른쪽").
export const JobListPage = ({ onUnauthorized }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? DEFAULT_STATUS;
  const [retryingId, setRetryingId] = useState(null);
  const [retryError, setRetryError] = useState(null);
  const [refreshSummary, setRefreshSummary] = useState(null);

  const { data, error, isLoading, isLoadingMore, isPlaceholderData, loadMore, refetch, updateItem } = useGetAdminJobList(
    { status: status === 'ALL' ? undefined : status, size: PAGE_SIZE },
    { onUnauthorized },
  );
  const retry = usePostAdminJobRetry({ onUnauthorized });
  const jusoRefresh = usePostAdminJusoRefresh({ onUnauthorized });
  const kaptRefresh = usePostAdminKaptRefresh({ onUnauthorized });

  const handleStatusChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value === DEFAULT_STATUS) next.delete('status');
    else next.set('status', value);
    setSearchParams(next);
  };

  const handleRetry = async (job) => {
    setRetryingId(job.id);
    setRetryError(null);
    const { data: retried, error: failure } = await retry.mutate(job.id);
    setRetryingId(null);
    // 목록을 다시 읽지 않고 그 줄만 대기로 바꿔, 실패 목록에서 어떤 작업을 되돌렸는지 보이게 둔다.
    if (retried) updateItem(job.id, { status: retried.status, error: null });
    if (failure) setRetryError(`${JOB_TYPE_LABEL[job.type] ?? job.type}: ${failure.message}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="작업 상태" className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((option) => (
            <FilterChip key={option.value} selected={status === option.value} onClick={() => handleStatusChange(option.value)}>
              {option.label}
            </FilterChip>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <RefreshButton label="juso" resultKey="juso" refresh={jusoRefresh} onResult={setRefreshSummary} onDone={refetch} />
          <RefreshButton label="K-apt" resultKey="kapt" refresh={kaptRefresh} onResult={setRefreshSummary} onDone={refetch} />
        </div>
      </div>

      {refreshSummary && (
        <p
          role={refreshSummary.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-btn px-4 py-3 text-body ${refreshSummary.tone === 'error' ? 'bg-crit-soft text-crit-ink' : 'bg-ok-soft text-ok-ink'}`}
        >
          {refreshSummary.text}
        </p>
      )}

      {retryError && (
        <p role="alert" className="rounded-btn bg-crit-soft px-4 py-3 text-body text-crit-ink">
          {retryError}
        </p>
      )}

      <div>
        {error && (
          <StatusMessage tone="error" onRetry={refetch}>
            {error.message}
          </StatusMessage>
        )}
        {isLoading && !data && <TableSkeleton flat columns={COLUMNS} rows={PAGE_SIZE} rowHeight={37} />}
        {data && data.items.length === 0 && <StatusMessage>조건에 맞는 작업이 없습니다.</StatusMessage>}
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
                {data.items.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-2">
                    <td className={FLAT_TD_CLASS}>
                      <span className="font-semibold text-ink">{JOB_TYPE_LABEL[job.type] ?? job.type}</span>
                      <span className="block font-num text-chip text-ink-3">{job.id}</span>
                    </td>
                    <td className={FLAT_TD_CLASS}>
                      <StatusText dot={JOB_STATUS_DOT[job.status]}>{JOB_STATUS_LABEL[job.status] ?? job.status}</StatusText>
                    </td>
                    <td className={`${FLAT_TD_CLASS} text-right font-num text-ink-2`}>{job.attempts}</td>
                    <td className={`${FLAT_TD_CLASS.replace('whitespace-nowrap ', '')} max-w-xs text-ink-2`}>
                      <span className="line-clamp-2 break-all">{getJobErrorText(job) ?? '-'}</span>
                    </td>
                    <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDateTime(job.createdAt)}</td>
                    <td className={`${FLAT_TD_CLASS} text-right`}>
                      {job.status === 'FAILED' && (
                        <Button variant="secondary" size="sm" onClick={() => handleRetry(job)} disabled={retryingId !== null}>
                          {retryingId === job.id ? '재시도 중…' : '재시도'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-label text-ink-3">
        즉시 갱신은 정기 갱신(cron)을 기다리지 않고 지금 실행합니다. 몇 분 걸릴 수 있습니다. 재시도하면 작업이 대기 상태로 바뀌고, 실제 실행은 작업
        워커가 도입되면 이어집니다.
      </p>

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
