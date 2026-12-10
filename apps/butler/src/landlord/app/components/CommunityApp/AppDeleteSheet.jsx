import { Button } from '@butler/ui';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { BottomSheet, useBottomSheet } from '../BottomSheet/BottomSheet';

// 앱 커뮤니티 글 · 댓글 · 투표 삭제 확인 — 앱의 다른 확인 시트(호실 삭제 · 요청 취소)와 같은 아래 시트, [취소] · [삭제] h52.
// 문구는 웹 상세 패널의 확인 줄과 같다(질문 + "삭제하면 되돌릴 수 없어요.").
// onConfirm: 지우는 함수. true 를 돌려주면(댓글처럼 화면에 남을 때) 시트를 내려 닫는다. 글 · 투표는 지운 뒤 목록으로 가서 화면째 사라진다.
// busy: 지우는 중(버튼 · 바깥 누르기 막음) · error: 실패 문구(시트 안에 보여 준다)
export const AppDeleteSheet = ({ label, question, busy = false, error = '', onConfirm, onClose }) => {
  const sheet = useBottomSheet();
  const handleConfirm = async () => {
    if (await onConfirm()) sheet.close(onClose);
  };
  return (
    <BottomSheet label={label} onClose={onClose} closeDisabled={busy} sheet={sheet}>
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold text-ink">{question}</p>
        <p className="text-m-sub text-ink-2">삭제하면 되돌릴 수 없어요.</p>
      </div>
      {error && <NoticeBox>{error}</NoticeBox>}
      <div className="flex gap-2.5">
        <Button variant="secondary" size="h52" className="flex-1" onClick={() => sheet.close(onClose)} disabled={busy}>
          취소
        </Button>
        <Button size="h52" className="flex-1" onClick={handleConfirm} disabled={busy}>
          {busy ? '삭제 중' : '삭제'}
        </Button>
      </div>
    </BottomSheet>
  );
};
