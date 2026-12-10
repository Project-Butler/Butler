import { Lock } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { ContractForm } from '../components/ContractForm/ContractForm';
import { Modal } from '../../../shared/Modal/Modal';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetContract } from '../../../shared/useGetContract';
import { useContractEditForm } from '../hooks/useContractEditForm';
import { getContractStatusBadge, isContractInProgress } from '../utils/contract';

const FORM_ID = 'contract-edit-form';

const StatusText = ({ contract }) => {
  const status = getContractStatusBadge(contract);
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
      <i aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${contract.status === 'UPCOMING' ? 'bg-slot' : 'bg-accent'}`} />
      {status.label}
    </span>
  );
};

// 입력·검증·저장 로직은 useContractEditForm(앱 계약 수정과 같이 씀). 이 화면은 폼 팝업 모양만 정한다(docs/25 D-03).
// 고칠 수 없는 칸은 회색 면(잠금), 이유는 맨 위 안내 줄 하나 — 그 안에 [갱신 계약 등록 ›] 바로가기.
const ContractEditForm = ({ contract, onClose, onSaved, onNavigate, onUnauthorized }) => {
  const { form, updateField, fieldError, lockedFields, isActive, isReady, isSubmitting, hasChanges, save, submitErrorMessage } =
    useContractEditForm({ contract, onUnauthorized });
  const canRenew = !contract.isReadOnly && isContractInProgress(contract.status);

  const handleSave = async (event) => {
    event?.preventDefault();
    if (await save()) onSaved();
  };

  return (
    <Modal
      variant="form"
      title="계약 수정"
      subtitle={
        <>
          {contract.property.displayName} · {contract.tenantName} · <StatusText contract={contract} />
        </>
      }
      onClose={onClose}
      footer={
        <>
          {!hasChanges && <span className="mr-auto text-label text-ink-3">바꾼 칸이 있어야 저장할 수 있어요</span>}
          <Button type="button" variant="secondary" size="h48" onClick={onClose} disabled={isSubmitting}>
            취소
          </Button>
          <Button type="submit" form={FORM_ID} size="h48" disabled={!isReady || isSubmitting}>
            {isSubmitting ? '저장 중' : '저장'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSave} noValidate className="space-y-5">
        {isActive && (
          <p className="flex items-start gap-2 rounded-input bg-surface-2 px-4 py-3 text-body text-ink-2">
            <Lock size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
            <span>
              진행 중인 계약은 월세 입금일·연락처·메모만 고칠 수 있어요. 조건을 바꾸려면 갱신 계약을 등록하세요.
              {canRenew && (
                <button
                  type="button"
                  onClick={() => onNavigate('contractRegister', { renewFrom: contract.id }, { replace: true })}
                  className="ml-1 font-semibold text-accent hover:text-accent-strong"
                >
                  갱신 계약 등록 ›
                </button>
              )}
            </span>
          </p>
        )}
        <ContractForm
          layout="modal"
          form={form}
          onChange={updateField}
          fieldError={fieldError}
          disabled={isSubmitting}
          lockedFields={lockedFields}
          propertyField={
            <div className="flex flex-col gap-1.5">
              <p className="text-label font-semibold text-ink">호실</p>
              <p className="flex h-12 items-center gap-2 truncate rounded-input bg-surface-2 px-4 text-card text-ink-2">{contract.property.displayName}</p>
              <p className="text-chip text-ink-3">호실은 바꿀 수 없어요. 다른 호실이라면 계약을 새로 등록해 주세요</p>
            </div>
          }
        />
        {submitErrorMessage && <NoticeBox>{submitErrorMessage}</NoticeBox>}
      </form>
    </Modal>
  );
};

// 계약 수정(S-04, PATCH /contracts/:contractId) 폼 팝업. 호실 상세 위에 뜬다(주소 /contracts/:id/edit 그대로).
// 끝난 계약(isReadOnly)은 수정할 수 없다. onClose: 취소·닫기, onSaved: 저장 뒤(기본은 닫기와 같다).
export const ContractEditPage = ({ contractId, onClose, onSaved = onClose, onNavigate, onUnauthorized }) => {
  const contractQuery = useGetContract(contractId, { onUnauthorized });
  const contract = contractQuery.data;

  if (contract && !contract.isReadOnly) {
    return (
      <ContractEditForm key={contract.id} contract={contract} onClose={onClose} onSaved={onSaved} onNavigate={onNavigate} onUnauthorized={onUnauthorized} />
    );
  }

  return (
    <Modal variant="form" title="계약 수정" subtitle={contract?.tenantName} onClose={onClose}>
      {contractQuery.error && <NoticeBox>{contractQuery.error.message}</NoticeBox>}
      {!contract && !contractQuery.error && <PageSkeleton variant="detail" />}
      {contract?.isReadOnly && <NoticeBox tone="warn">끝난 계약이나 소유가 끝난 호실의 계약은 수정할 수 없어요</NoticeBox>}
    </Modal>
  );
};
