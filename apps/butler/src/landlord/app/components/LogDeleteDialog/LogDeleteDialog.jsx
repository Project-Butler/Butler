import { useEffect, useId } from 'react';
import { Button } from '@butler/ui';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { useDeleteManagementLog } from '../../../web/hooks/useDeleteManagementLog';

// 기록 삭제 확인(docs/28 시안 C): 가운데 팝업, [취소]·[삭제](빨강 없음, 웹 LogInspector와 같은 문구).
// 매도 뒤 넘어간 기록(isHideOnly)은 내 화면에서만 지운다. 지우면 onDeleted, 서버 오류는 팝업 안에 보여 준다.
export const LogDeleteDialog = ({ log, onClose, onDeleted, onUnauthorized }) => {
  const titleId = useId();
  const bodyId = useId();
  const remove = useDeleteManagementLog({ onUnauthorized });

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !remove.isLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, remove.isLoading]);

  const handleDelete = async () => {
    const { data } = await remove.mutate(log.id);
    if (data) onDeleted();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 px-8"
      onClick={(event) => {
        if (event.target === event.currentTarget && !remove.isLoading) onClose();
      }}
    >
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} className="w-full max-w-[320px] rounded-panel bg-surface px-5 pb-5 pt-6">
        <h2 id={titleId} className="text-m-card font-semibold text-ink">
          이 기록을 삭제할까요?
        </h2>
        <p id={bodyId} className="mt-1.5 text-body text-ink-2">
          {log.isHideOnly ? '내 화면에서만 지워요. 새 임대인에게는 그대로 보여요.' : '삭제하면 되돌릴 수 없어요.'}
        </p>
        {remove.error && <NoticeBox className="mt-3">{remove.error.message}</NoticeBox>}
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" size="h48" className="flex-1" onClick={onClose} disabled={remove.isLoading}>
            취소
          </Button>
          <Button size="h48" className="flex-1" onClick={handleDelete} disabled={remove.isLoading}>
            {remove.isLoading ? '삭제 중' : '삭제'}
          </Button>
        </div>
      </div>
    </div>
  );
};
