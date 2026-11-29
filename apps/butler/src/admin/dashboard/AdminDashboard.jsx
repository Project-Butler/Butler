import { Badge, Card, Skeleton, SkeletonStatus, StatCard } from '@butler/ui';
import { StatusMessage } from '../components/StatusMessage/StatusMessage';
import { UserTable, UserTableSkeleton } from '../components/UserTable/UserTable';
import { AUDIT_ACTION_LABEL } from '../constants/labels';
import { useGetAdminAuditLogList } from '../hooks/useGetAdminAuditLogList';
import { useGetAdminDashboard } from '../hooks/useGetAdminDashboard';
import { useGetAdminUserList } from '../hooks/useGetAdminUserList';
import { formatDateTime, formatTodayHeading } from '../utils/formatDate';

const RECENT_SIZE = 5;
const formatCount = (value) => value.toLocaleString('ko-KR');
// 통계 카드 힌트 줄 자리. 힌트("임대인 90 · 임차인 60")는 데이터가 와야 생겨서 비워 두면 카드가 24px쯤 커지고 아래 영역이 전부 밀린다.
// 줄바꿈 없는 공백(NBSP)이라 글자가 없어도 줄 높이를 지킨다.
const HINT_PLACEHOLDER = ' ';

// 불러오는 동안의 뼈대. 실제 항목과 같은 틀(처리 대기 한 칸 = 칩 + 한 줄, 활동 한 줄 = 시각 + 내용)이라 데이터가 와도 아래 영역이 밀리지 않는다.
const PendingSkeleton = () => (
  <SkeletonStatus className="mt-4 space-y-3">
    {Array.from({ length: 3 }, (_, index) => (
      <div key={index} aria-hidden="true" className="rounded-btn border border-line p-3">
        <Skeleton className="h-6 w-16" />
        <Skeleton className="mt-1.5 h-[21px] w-3/4" />
      </div>
    ))}
  </SkeletonStatus>
);

const ActivitySkeleton = ({ rows }) => (
  <SkeletonStatus className="mt-4 space-y-4">
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} aria-hidden="true" className="flex gap-3">
        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-line" />
        <div className="min-w-0 flex-1">
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="flex h-[21px] items-center">
            <Skeleton className="h-3.5 w-3/4" />
          </div>
        </div>
      </div>
    ))}
  </SkeletonStatus>
);

// 처리 대기 항목. 운영자가 손봐야 하는 카운트만 모은다(0건이면 빼고 보여 준다).
// target: 누르면 그 조건으로 거른 목록 화면으로 간다({ key, search }).
const buildPendingItems = (counts) =>
  [
    {
      key: 'unverified',
      tag: '인증 대기',
      tone: 'warning',
      count: counts.ownerships.byVerificationStatus.UNVERIFIED,
      title: '권리자 인증을 받지 않은 소유 관계',
      target: { key: 'ownerships', search: '?verificationStatus=UNVERIFIED' },
    },
    {
      key: 'failedJobs',
      tag: '작업 실패',
      tone: 'danger',
      count: counts.jobs.byStatus.FAILED,
      title: '실패한 작업 — 원인 확인 후 재시도 필요',
      target: { key: 'jobs', search: '?status=FAILED' },
    },
    {
      key: 'openTickets',
      tag: '요청 접수',
      tone: 'warning',
      count: counts.tickets.byStatus.OPEN,
      title: '접수 후 처리되지 않은 수리·점검 요청',
      target: { key: 'tickets', search: '?status=OPEN' },
    },
  ].filter((item) => item.count > 0);

export const AdminDashboard = ({ onNavigate, onUnauthorized, currentUser }) => {
  const dashboard = useGetAdminDashboard({ onUnauthorized });
  const auditLogs = useGetAdminAuditLogList({ size: RECENT_SIZE }, { onUnauthorized });
  const recentUsers = useGetAdminUserList({ size: RECENT_SIZE }, { onUnauthorized });

  const counts = dashboard.data;
  const pendingItems = counts ? buildPendingItems(counts) : [];
  const pendingTotal = pendingItems.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-body text-ink-3">{formatTodayHeading()}</p>
        <h2 className="mt-1 text-h1 font-bold text-ink">안녕하세요, {currentUser?.name ?? '관리자'}님</h2>
        {counts ? (
          <p className="mt-1 text-body text-ink-2">
            {pendingTotal > 0 ? `처리 대기 항목이 ${formatCount(pendingTotal)}건 있습니다.` : '처리 대기 항목이 없습니다.'}
          </p>
        ) : (
          dashboard.isLoading && (
            <div className="mt-1 flex h-[21px] items-center">
              <Skeleton className="h-3.5 w-56" />
            </div>
          )
        )}
      </div>

      {dashboard.error ? (
        <Card className="p-5">
          <StatusMessage tone="error" onRetry={dashboard.refetch}>
            {dashboard.error.message}
          </StatusMessage>
        </Card>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          <StatCard
            label="전체 회원"
            value={counts ? formatCount(counts.users.total) : '-'}
            unit="명"
            hint={counts ? `임대인 ${formatCount(counts.users.byRole.LANDLORD)} · 임차인 ${formatCount(counts.users.byRole.TENANT)}` : HINT_PLACEHOLDER}
          />
          <StatCard
            label="활성 소유 관계"
            value={counts ? formatCount(counts.ownerships.active) : '-'}
            unit="건"
            hint={counts ? `인증 완료 ${formatCount(counts.ownerships.byVerificationStatus.VERIFIED)}` : HINT_PLACEHOLDER}
          />
          <StatCard
            label="진행 중 계약"
            value={counts ? formatCount(counts.contracts.active) : '-'}
            unit="건"
            hint={counts ? `전체 ${formatCount(counts.contracts.total)}건` : HINT_PLACEHOLDER}
          />
          <StatCard
            label="처리 대기"
            value={counts ? formatCount(pendingTotal) : '-'}
            unit="건"
            hint={counts ? pendingItems.map((item) => `${item.tag} ${formatCount(item.count)}`).join(' · ') || undefined : HINT_PLACEHOLDER}
            hintTone={pendingTotal > 0 ? 'crit' : 'neutral'}
          />
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <Card className="col-span-2 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-body font-semibold text-ink">처리 대기</h3>
            <span className="text-chip text-ink-3">{counts ? `${pendingItems.length}종` : '-'}</span>
          </div>
          {counts && pendingItems.length === 0 && <StatusMessage>처리할 항목이 없습니다.</StatusMessage>}
          {dashboard.isLoading && !counts && <PendingSkeleton />}
          <div className="mt-4 space-y-3">
            {pendingItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.target.key, undefined, item.target.search)}
                className="block w-full rounded-btn border border-line p-3 text-left hover:bg-surface-2"
              >
                <Badge tone={item.tone}>{item.tag}</Badge>
                <p className="mt-1.5 text-body font-semibold text-ink">
                  {item.title} <span className="font-num">{formatCount(item.count)}</span>건
                </p>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-body font-semibold text-ink">최근 활동 로그</h3>
          {auditLogs.error && (
            <StatusMessage tone="error" onRetry={auditLogs.refetch}>
              {auditLogs.error.message}
            </StatusMessage>
          )}
          {auditLogs.isLoading && !auditLogs.data && <ActivitySkeleton rows={RECENT_SIZE} />}
          {auditLogs.data?.items.length === 0 && <StatusMessage>아직 기록이 없습니다.</StatusMessage>}
          <div className="mt-4 space-y-4">
            {auditLogs.data?.items.map((log) => (
              <div key={log.id} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-seal" />
                <div className="min-w-0">
                  <p className="font-num text-chip text-ink-3">{formatDateTime(log.createdAt)}</p>
                  <p className="text-body text-ink-2">
                    {AUDIT_ACTION_LABEL[log.action] ?? log.action}
                    {log.summary && <span className="text-ink-3"> · {log.summary}</span>}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between p-5 pb-0">
          <h3 className="text-body font-semibold text-ink">최근 가입 회원</h3>
          <button type="button" onClick={() => onNavigate('users')} className="text-chip font-medium text-accent hover:underline">
            전체 보기
          </button>
        </div>
        {recentUsers.error && (
          <StatusMessage tone="error" onRetry={recentUsers.refetch}>
            {recentUsers.error.message}
          </StatusMessage>
        )}
        {recentUsers.isLoading && !recentUsers.data && (
          <div className="mt-4">
            <UserTableSkeleton rows={RECENT_SIZE} />
          </div>
        )}
        {recentUsers.data && (
          <div className="mt-4">
            <UserTable users={recentUsers.data.items} onSelect={(user) => onNavigate('userDetail', { userId: user.id })} />
          </div>
        )}
      </Card>
    </div>
  );
};
