import { PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { useNotificationPreference } from '../../hooks/useNotificationPreference';
import { isToggleOn, NOTIFICATION_TOGGLES, setToggle } from '../../utils/scheduleView';
import { Switch } from '../Switch/Switch';

// 알림 받기(계약 만기 · 갱신 거절 통지 기한 · 월세 입금일). 임대인 앱 내 정보 화면에 둔다. 켜고 끄면 바로 저장한다.
export const NotificationPreferenceCard = ({ onUnauthorized }) => {
  const { data, error, isLoading, saveError, updateMutedTypes } = useNotificationPreference({ onUnauthorized });
  return (
    <section aria-label="알림 받기" className="flex flex-col rounded-panel bg-surface px-4 py-3">
      <h2 className="pb-1 text-section font-bold text-ink">알림 받기</h2>
      {error && <NoticeBox className="my-2">{error.message}</NoticeBox>}
      {!error && isLoading && <PageSkeleton variant="list" rows={3} className="py-2" />}
      {data && (
        <ul>
          {NOTIFICATION_TOGGLES.map((toggle) => (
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
