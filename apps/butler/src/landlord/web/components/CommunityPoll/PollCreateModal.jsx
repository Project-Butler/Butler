import { useId } from 'react';
import { Modal } from '../../../../shared/Modal/Modal';
import { WriteGuide, WriteModalFooter } from '../CommunityLayout/WriteModalParts';
import { PollFormFields, usePollForm } from './PollForm';

// 투표 목록 위 투표 만들기 팝업(웹). 위에서부터 "등록 전 확인" → 범위 * · 제목 · 설명 · 선택지 · 마감일, 아래 [취소] [등록].
// 입력 중에 닫아도 묻지 않는다(하우스 로그 · 유지보수 팝업과 같다).
// onClose: 취소 · X · Esc · 바깥 · onSaved(만든 투표): 등록 뒤
export const PollCreateModal = ({ frame, building, onClose, onSaved }) => {
  const formId = useId();
  const form = usePollForm({ frame, building, onSaved });
  // 닉네임 대화상자가 위에 떠 있으면 Esc 는 그 대화상자만 닫는다(팝업은 그대로 — 쓰던 내용이 남게)
  const close = () => {
    if (frame.nickname?.dialog) return;
    onClose();
  };

  return (
    <Modal
      variant="form"
      title="투표 만들기"
      onClose={close}
      footer={<WriteModalFooter formId={formId} submitLabel="등록" isReady={form.isReady} isPending={form.isBusy} onCancel={onClose} />}
    >
      <form id={formId} onSubmit={form.submit} noValidate className="space-y-6">
        <WriteGuide items={form.guide} />
        <PollFormFields form={form} building={building} />
      </form>
    </Modal>
  );
};
