import { Button, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../shared/NoticeBox';
import { Switch } from '../components/Switch/Switch';
import { useNotificationPreference } from '../hooks/useNotificationPreference';
import { getInitial, isToggleOn, setToggle, TENANT_NOTIFICATION_TOGGLES } from '../utils/myInfo';

const CARD_CLASS = 'flex flex-col rounded-panel bg-surface px-4 py-3';
const CARD_TITLE = 'pb-1 text-section font-bold text-ink';

const ProfileCard = ({ user }) => (
  <section aria-label="계정" className="rounded-panel bg-surface px-4 py-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-2 text-section font-bold text-ink-2">
        {getInitial(user.name)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-card font-semibold text-ink">{user.name}</p>
        <p className="flex min-w-0 text-m-label text-ink-3">
          <span className="shrink-0">임차인</span>
          <span aria-hidden="true" className="shrink-0 px-1">
            ·
          </span>
          <span className="truncate">{user.email}</span>
        </p>
      </div>
    </div>
  </section>
);

// 켜고 끄면 바로 저장한다. 저장에 실패하면 스위치를 되돌리고 서버 문구를 보여 준다.
const NotificationSection = ({ onUnauthorized }) => {
  const { data, error, isLoading, saveError, updateMutedTypes } = useNotificationPreference({ onUnauthorized });
  return (
    <section aria-label="알림 받기" className={CARD_CLASS}>
      <h2 className={CARD_TITLE}>알림 받기</h2>
      {error && <NoticeBox className="my-2">{error.message}</NoticeBox>}
      {!error && isLoading && <PageSkeleton variant="list" rows={1} className="py-2" />}
      {data && (
        <ul>
          {TENANT_NOTIFICATION_TOGGLES.map((toggle) => (
            <li key={toggle.key} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
              <span className="min-w-0">
                <span className="block text-card-sm font-medium text-ink">{toggle.label}</span>
                <span className="block text-m-label text-ink-3">{toggle.description}</span>
              </span>
              <Switch
                label={`${toggle.label} 알림`}
                checked={isToggleOn(data.mutedTypes, toggle.types)}
                onChange={(on) => updateMutedTypes(setToggle(data.mutedTypes, toggle.types, on))}
              />
            </li>
          ))}
        </ul>
      )}
      {saveError && <NoticeBox className="my-2">{saveError.message}</NoticeBox>}
    </section>
  );
};

// 임차인 앱 내 정보(#428, 하단 탭 '내 정보' · 위 막대 '내 계정'). 임대인 앱 내 정보(#259, #347)와 같은 모양으로
// 계정 · 알림 받기 · 로그아웃을 둔다. 권리자 인증·내 권한은 임대인에게만 해당해서 두지 않는다.
// 화면 제목은 위 막대가 있어 읽기 전용(sr-only)으로만 둔다.
export const MyInfoPage = ({ user, onLogout, onUnauthorized }) => (
  <div className="flex flex-col gap-3">
    <h1 className="sr-only">내 정보</h1>
    <ProfileCard user={user} />
    <NotificationSection onUnauthorized={onUnauthorized} />
    <Button type="button" variant="secondary" size="h48" className="w-full" onClick={onLogout}>
      로그아웃
    </Button>
  </div>
);
