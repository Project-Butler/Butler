import { useState } from 'react';
import { CircleCheck, ScanText } from 'lucide-react';
import { Button, PageSkeleton, RequiredMark } from '@butler/ui';
import { ContractForm } from '../components/ContractForm/ContractForm';
import { ContractOcrFill } from '../components/ContractOcrFill/ContractOcrFill';
import { Modal } from '../../../shared/Modal/Modal';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetContract } from '../../../shared/useGetContract';
import { useContractRegisterForm } from '../hooks/useContractRegisterForm';
import { CONTRACT_LEGAL_NOTICE, formatContractAmount, formatPeriod, formatPhone } from '../utils/contract';
import { getPropertyStatusBadge } from '../utils/unitListing';

const FORM_ID = 'contract-register-form';

const OCR_FIELD_LABELS = {
  leaseType: '계약 유형',
  deposit: '보증금',
  monthlyRent: '월세',
  rentPaymentDay: '월세 입금일',
  startDate: '시작일',
  endDate: '종료일',
  tenantName: '임차인 이름',
  tenantPhone: '임차인 연락처',
  memo: '메모(특약)',
};

// 계약서로 채운 뒤 폼 맨 위 안내(docs/25 시안): "n칸을 채웠어요" + 확인이 필요한 내용.
const OcrResultNotice = ({ result }) => {
  if (result.filledFields.length === 0) return <NoticeBox tone="warn">계약서에서 채울 값을 찾지 못했어요. 직접 입력해 주세요.</NoticeBox>;
  return (
    <div className="space-y-2">
      <p role="status" className="flex items-center gap-2 rounded-input bg-accent-soft px-4 py-3 text-body font-semibold text-accent-strong">
        <CircleCheck size={18} className="shrink-0" aria-hidden="true" />
        계약서에서 {result.filledFields.length}칸을 채웠어요. 초록 칸을 확인해 주세요.
      </p>
      {result.memoTruncated && result.filledFields.includes('memo') && (
        <NoticeBox tone="warn">특약이 1,000자를 넘어 뒷부분이 잘렸어요. 메모 칸을 확인해 주세요.</NoticeBox>
      )}
      {result.warnings.length > 0 && (
        <NoticeBox tone="warn">
          <p className="font-semibold">확인이 필요해요</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {result.warnings.map((warning) => (
              <li key={`${warning.field ?? 'check'}-${warning.code}`}>
                {warning.field ? `${OCR_FIELD_LABELS[warning.field] ?? warning.field}: ` : ''}
                {warning.message}
              </li>
            ))}
          </ul>
        </NoticeBox>
      )}
    </div>
  );
};

const ContractRegisterForm = ({ title, initialPropertyId, previous, onClose, onNavigate, onUnauthorized }) => {
  // 상태·검증·저장은 앱 계약 등록 화면과 같이 쓴다(useContractRegisterForm).
  const {
    propertyList,
    properties,
    propertyId,
    setPropertyId,
    property,
    ownershipId,
    isPropertyMissing,
    form,
    updateField,
    fillFromContract,
    fieldError,
    isReady,
    isSubmitting,
    submit,
    submitErrorMessage,
  } = useContractRegisterForm({ initialPropertyId, previous, onUnauthorized });
  // 'form' | 'ocr'. 계약서로 채우기는 팝업을 겹치지 않고 같은 팝업 안 화면을 바꾼다(docs/25 D-04).
  const [view, setView] = useState('form');
  // 계약서 화면은 처음 열 때부터 계속 그려 둔다(동의·읽은 결과를 폼으로 돌아갔다 와도 남기려고). 폼일 때는 숨긴다.
  const [hasOpenedOcr, setHasOpenedOcr] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);

  const handleSubmit = async (event) => {
    event?.preventDefault();
    const result = await submit();
    // 등록 화면 기록은 그 호실 상세(계약 영역)로 바꾼다(뒤로 가면 다시 등록 폼이 나오지 않게).
    // 새 계약 id를 넘겨 호실 상세 위에 임차인 초대 팝업(A1)을 바로 띄운다.
    if (result) onNavigate('propertyDetail', { propertyId: result.property.id, inviteContractId: result.contract.id }, { replace: true });
  };

  const openOcr = () => {
    setHasOpenedOcr(true);
    setView('ocr');
  };

  const handleOcrResult = (result) => {
    setOcrResult(result);
    setView('form');
  };

  const propertyField = (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="contract-property" className="text-label font-semibold text-ink">
        호실
        <RequiredMark />
      </label>
      <select
        id="contract-property"
        aria-required="true"
        value={propertyId}
        onChange={(event) => setPropertyId(event.target.value)}
        // 갱신은 이전 계약과 같은 소유 관계여야 해서(D-05) 호실을 바꾸지 않는다.
        disabled={Boolean(previous) || !propertyList.data || isSubmitting}
        className="h-12 rounded-input border border-dash bg-surface px-3 text-card text-ink outline-none focus:border-accent disabled:bg-surface-2"
      >
        <option value="" disabled>
          계약할 호실을 선택해 주세요
        </option>
        {properties.map((item) => (
          <option key={item.id} value={item.id}>
            {item.displayName} · {getPropertyStatusBadge(item.status).label}
          </option>
        ))}
      </select>
      {propertyList.error && <p className="text-chip text-crit-ink">{propertyList.error.message}</p>}
      {isPropertyMissing && <p className="text-chip text-crit-ink">인증 완료된 호실 중에 없어요. 권리자 인증을 먼저 완료해 주세요.</p>}
      {propertyList.data && properties.length === 0 && (
        <p className="text-chip text-ink-3">
          계약할 수 있는 호실이 없어요. 호실을 등록하고 권리자 인증을 완료해 주세요.{' '}
          <button type="button" onClick={() => onNavigate('buildingList')} className="font-medium text-accent hover:text-accent-strong">
            내 부동산으로 가기
          </button>
        </p>
      )}
    </div>
  );

  const ocrPanel = hasOpenedOcr && (
    <div className={view === 'ocr' ? '' : 'hidden'}>
      <ContractOcrFill
        panel
        autoStart
        ownershipId={ownershipId}
        form={form}
        onFill={fillFromContract}
        onResult={handleOcrResult}
        disabled={isSubmitting}
        onUnauthorized={onUnauthorized}
      />
    </div>
  );

  // 한 팝업에서 화면만 바꾼다. 계약서 화면(ocrPanel)은 같은 자리에 두어 화면을 바꿔도 상태가 남는다.
  const isOcr = view === 'ocr';
  const modalProps = isOcr
    ? {
        title: '계약서로 채우기',
        subtitle: `${property?.displayName ?? ''} · 읽은 값은 폼에서 확인해요`,
        onBack: () => setView('form'),
        footer: (
          <>
            <span className="mr-auto text-label text-ink-3">읽은 값은 폼에서 확인하고 고칠 수 있어요</span>
            <Button variant="secondary" size="h48" onClick={() => setView('form')}>
              폼으로 돌아가기
            </Button>
          </>
        ),
      }
    : {
        title,
        subtitle: CONTRACT_LEGAL_NOTICE,
        footer: (
          <>
            <span className="mr-auto text-label text-ink-3">
              <RequiredMark /> 표시는 꼭 입력해요
            </span>
            <Button type="button" variant="secondary" size="h48" onClick={onClose} disabled={isSubmitting}>
              취소
            </Button>
            <Button type="submit" form={FORM_ID} size="h48" disabled={!isReady || isSubmitting}>
              {isSubmitting ? '등록 중' : '계약 등록'}
            </Button>
          </>
        ),
      };

  return (
    <Modal variant="form" onClose={onClose} {...modalProps}>
      {!isOcr && (
      <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="flex items-center gap-3 rounded-input bg-surface-2 px-4 py-3">
          <ScanText size={22} className="shrink-0 text-ink-3" aria-hidden="true" />
          <div className="mr-auto min-w-0">
            <p className="text-label font-semibold text-ink">계약서로 채우기</p>
            <p className="text-label text-ink-3">{ownershipId ? '계약서 PDF나 사진을 올리면 칸을 채워 줘요' : '호실을 먼저 골라 주세요'}</p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={openOcr} disabled={!ownershipId || isSubmitting}>
            계약서로 채우기
          </Button>
        </div>
        {ocrResult && <OcrResultNotice result={ocrResult} />}
        {previous && (
          <div className="space-y-1 rounded-input bg-surface-2 px-4 py-3">
            <p className="text-label font-semibold text-ink">이전 계약 내용을 채워 뒀어요. 금액과 기간만 확인해 주세요.</p>
            <p className="font-num text-label tabular-nums text-ink-3">
              {formatPeriod(previous)} · {formatContractAmount(previous)} · {previous.tenantName} {formatPhone(previous.tenant?.phone)}
            </p>
          </div>
        )}
        <ContractForm
          layout="modal"
          form={form}
          onChange={updateField}
          fieldError={fieldError}
          disabled={isSubmitting}
          propertyField={propertyField}
          filledFields={ocrResult?.filledFields}
        />
        {submitErrorMessage && <NoticeBox>{submitErrorMessage}</NoticeBox>}
      </form>
      )}
      {ocrPanel}
    </Modal>
  );
};

// 계약 등록(S-02, POST /contracts) 폼 팝업(docs/25 D-03). 계약 목록 위에 뜬다(주소 /contracts/new 그대로).
// params.propertyId: 미리 고를 호실(공실 행·호실 화면에서), params.renewFrom: 갱신할 이전 계약 id(D-14).
// 저장하면 그 호실 상세(계약 영역)로 가고, onClose는 취소·닫기.
export const ContractRegisterPage = ({ params, onClose, onNavigate, onUnauthorized }) => {
  const renewQuery = useGetContract(params.renewFrom, { onUnauthorized });
  const previous = renewQuery.data;
  const isWaitingPrevious = Boolean(params.renewFrom) && !previous;
  const title = params.renewFrom ? '갱신 계약 등록' : '계약 등록';

  if (isWaitingPrevious) {
    return (
      <Modal variant="form" title={title} subtitle={CONTRACT_LEGAL_NOTICE} onClose={onClose}>
        {renewQuery.error ? <NoticeBox>{renewQuery.error.message}</NoticeBox> : <PageSkeleton variant="detail" />}
      </Modal>
    );
  }

  return (
    <ContractRegisterForm
      title={title}
      initialPropertyId={params.propertyId}
      previous={previous}
      onClose={onClose}
      onNavigate={onNavigate}
      onUnauthorized={onUnauthorized}
    />
  );
};
