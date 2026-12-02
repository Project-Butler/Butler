import { Badge, Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetPropertyOwnershipList } from '../../web/hooks/useGetPropertyOwnershipList';
import { NotificationPreferenceCard } from '../components/NotificationPreferenceCard/NotificationPreferenceCard';
import { getInitial, toPermissionRows, toVerificationRows, toVerificationSummary } from '../utils/myInfoView';
import { useGoTo } from '../utils/navigation';

// 홈·내 자산과 같은 크기(목록 API 최대 100건)로 한 번에 받는다.
const LIST_SIZE = 100;
const CARD_CLASS = 'flex flex-col rounded-panel bg-surface px-4 py-3';
const CARD_TITLE = 'pb-1 text-section font-bold text-ink';

// 흰 요약 카드(A-탭 첫 화면): 계정 + 권리자 인증 N / M곳(인증이 필요한 호실이 있으면 주황 칩).
const ProfileCard = ({ user, summary }) => (
  <section aria-label="계정" className="rounded-panel bg-surface px-4 py-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-2 text-section font-bold text-ink-2">
        {getInitial(user.name)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-card font-semibold text-ink">{user.name}</p>
        <p className="flex min-w-0 text-m-label text-ink-3">
          <span className="shrink-0">임대인</span>
          <span aria-hidden="true" className="shrink-0 px-1">
            ·
          </span>
          <span className="truncate">{user.email}</span>
        </p>
      </div>
    </div>
    {summary && summary.total > 0 && (
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3">
        <p className="flex flex-col">
          <span className="text-m-label text-ink-3">권리자 인증</span>
          <span className="mt-0.5 flex items-baseline gap-1">
            <b className="font-num text-kpi font-extrabold tabular-nums text-accent">{summary.verified}</b>
            <span className="font-num text-card-sm font-medium tabular-nums text-ink-2">/ {summary.total}곳</span>
          </span>
        </p>
        {(summary.needed > 0 || summary.renew > 0) && (
          <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {summary.needed > 0 && (
              <Badge mobile tone="warning">
                인증 필요 {summary.needed}
              </Badge>
            )}
            {summary.renew > 0 && (
              <Badge mobile tone="warning">
                재인증 필요 {summary.renew}
              </Badge>
            )}
          </span>
        )}
      </div>
    )}
  </section>
);

const VerificationRow = ({ row, onVerify }) => (
  <li className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
    <span className="min-w-0">
      <span className="block truncate text-card-sm font-medium text-ink">{row.title}</span>
      <span className="block font-num text-m-label tabular-nums text-ink-3">{row.description}</span>
    </span>
    {row.verifyLabel ? (
      <Button type="button" variant="verifyOutline" size="h44" className="shrink-0" onClick={onVerify}>
        {row.verifyLabel}
      </Button>
    ) : (
      <Badge mobile tone={row.badge.tone} className="shrink-0">
        {row.badge.tone === 'verified' ? `✓ ${row.badge.label}` : row.badge.label}
      </Badge>
    )}
  </li>
);

const VerificationSection = ({ ownerships, rows, onVerify, onRegister }) => (
  <section aria-label="권리자 인증" className={CARD_CLASS}>
    <h2 className={CARD_TITLE}>권리자 인증</h2>
    {ownerships.error && <NoticeBox className="my-2">{ownerships.error.message}</NoticeBox>}
    {!ownerships.error && ownerships.isLoading && <PageSkeleton variant="text" rows={2} className="py-2" />}
    {ownerships.data && rows.length === 0 && (
      <div className="flex flex-col gap-3 pb-1 pt-2">
        <p className="text-body text-ink-3">등록한 부동산이 없어요.</p>
        <Button type="button" variant="secondary" size="h44" onClick={onRegister}>
          부동산 등록하기
        </Button>
      </div>
    )}
    {rows.length > 0 && (
      <ul>
        {rows.map((row) => (
          <VerificationRow key={row.id} row={row} onVerify={() => onVerify(row.propertyId)} />
        ))}
      </ul>
    )}
  </section>
);

const PermissionSection = ({ verifiedLegalDongCodes }) => (
  <section aria-label="내 권한" className={CARD_CLASS}>
    <h2 className={CARD_TITLE}>내 권한</h2>
    <dl>
      {toPermissionRows(verifiedLegalDongCodes).map((row) => (
        <div key={row.key} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
          <dt className="text-body text-ink-2">{row.label}</dt>
          <dd className="text-body font-semibold text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  </section>
);

// 임대인 앱 내 정보(하단 탭 '내 정보', A-탭 첫 화면). 요약(계정 · 권리자 인증 수) · 권리자 인증(활성 소유 호실별) · 내 권한 · 알림 받기 · 로그아웃.
// 인증하기는 그 호실의 권리자 인증 화면으로 간다. 화면 제목은 위 막대가 로고라 읽기 전용(sr-only)으로만 둔다.
export const MyInfoPage = ({ user, verifiedLegalDongCodes, onLogout, onUnauthorized }) => {
  const goTo = useGoTo();
  const ownerships = useGetPropertyOwnershipList({ active: 'true', size: LIST_SIZE }, { onUnauthorized });
  const rows = ownerships.data ? toVerificationRows(ownerships.data.items) : [];

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">내 정보</h1>
      <ProfileCard user={user} summary={ownerships.data ? toVerificationSummary(rows) : null} />
      <VerificationSection
        ownerships={ownerships}
        rows={rows}
        onVerify={(propertyId) => goTo('propertyVerify', { propertyId })}
        onRegister={() => goTo('propertyRegister')}
      />
      <PermissionSection verifiedLegalDongCodes={verifiedLegalDongCodes} />
      <NotificationPreferenceCard onUnauthorized={onUnauthorized} />
      <Button type="button" variant="secondary" size="h48" className="w-full" onClick={onLogout}>
        로그아웃
      </Button>
    </div>
  );
};
