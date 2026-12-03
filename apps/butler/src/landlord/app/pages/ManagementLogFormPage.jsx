import { useState } from 'react';
import { ChevronDown, Lock, ShieldCheck } from 'lucide-react';
import { Badge, Button, MobileFormLayout, PageSkeleton, RequiredMark, Skeleton, TextField } from '@butler/ui';
import { toFieldErrors } from '../../../shared/apiError';
import { ChoiceChips } from '../../../shared/ChoiceChips';
import { ROOM_OPTIONS } from '../../../shared/room';
import { TicketCategoryPicker } from '../../../shared/TicketCategoryPicker';
import { useAttachmentUploads } from '../../../shared/upload/useAttachmentUploads';
import { AttachmentPicker } from '../../web/components/AttachmentPicker/AttachmentPicker';
import { LogPictogram } from '../../web/components/LogPictogram/LogPictogram';
import { PrivateChip } from '../../web/components/ManagementLogBadges/ManagementLogBadges';
import {
  isAttachmentReady,
  isLogFormComplete,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  toLogFields,
  toLogForm,
  validateLogForm,
} from '../../web/components/ManagementLogForm/ManagementLogForm';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetManagementLog } from '../../web/hooks/useGetManagementLog';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { usePatchManagementLog } from '../../web/hooks/usePatchManagementLog';
import { usePostManagementLog } from '../../web/hooks/usePostManagementLog';
import { getTodayKST } from '../../web/utils/contract';
import { splitPropertyName } from '../../web/utils/documentBox';
import { formatNumber } from '../../web/utils/format';
import {
  getLogScopeBadge,
  getLogTypeLabel,
  HISTORY_NOTICE,
  HISTORY_ONLY_TYPES,
  SCOPE_LABEL,
  SOLD_PRIVATE_NOTICE,
  UNVERIFIED_LOG_WARNING,
  UNVERIFIED_PRIVATE_NOTICE,
  WRITABLE_TYPE_OPTIONS,
} from '../../web/utils/managementLog';
import { LogPropertySheet } from '../components/LogPropertySheet/LogPropertySheet';
import { useGoBack, useGoTo } from '../utils/navigation';

// 호실 고르기는 내 소유 호실 전부(목록 API 최대 크기, 웹 팝업과 같음)
const PROPERTY_PICKER_SIZE = 100;
// 앱 흰 카드(design.md §7-2). 칸 묶음 사이는 1px 선(수리 요청 등록과 같은 A-폼).
const CARD_CLASS = 'flex flex-col divide-y divide-line rounded-panel bg-surface px-4 [&>*]:py-3';
const LOCKED_CLASS = 'flex h-12 items-center gap-2 rounded-input bg-surface-2 px-3.5 text-body text-ink-3';
const ROOM_CHOICES = [{ value: '', label: '선택 안 함' }, ...ROOM_OPTIONS];

const FieldLabel = ({ children, htmlFor, id, required = false }) => (
  <label htmlFor={htmlFor} id={id} className="text-m-label font-semibold text-ink">
    {children}
    {required && <RequiredMark />}
  </label>
);

const OptionalMark = () => <span className="font-medium text-ink-3">선택</span>;

const FieldError = ({ children }) => (children ? <p className="text-m-sub text-crit-ink">{children}</p> : null);

const propertyText = (property) => {
  const { unitLabel, complexName } = splitPropertyName(property);
  return [unitLabel, complexName].filter(Boolean).join(' · ');
};

// 잠긴 칸(호실 상세에서 연 추가·수정의 호실, 수리 요청 완료 기록의 유형): 회색 줄 + 자물쇠.
const LockedRow = ({ children }) => (
  <p className={LOCKED_CLASS}>
    <span className="flex min-w-0 flex-1 items-center gap-2 truncate">{children}</span>
    <Lock size={16} aria-label="바꿀 수 없음" className="shrink-0" />
  </p>
);

// 공개 범위 안내 줄(시안 B: 카드 아래 파란 줄). 메모면 이 안에 [나만 보기] 체크가 들어간다.
const ScopeLine = ({ children }) => (
  <section aria-label="공개 범위" className="flex flex-col gap-1 rounded-panel bg-accent-soft px-4 py-3 text-m-label text-accent-strong">
    {children}
  </section>
);

const UploadStatus = ({ uploads }) => (
  <>
    {uploads.isUploading && <p className="px-1 text-m-sub text-ink-3">사진을 올리는 중이에요. 끝나면 저장할 수 있어요.</p>}
    {uploads.hasFailed && <p className="px-1 text-m-sub text-crit-ink">올리지 못한 사진을 빼고 저장해 주세요.</p>}
  </>
);

// 웹 팝업과 같은 칸 순서: (호실) / 유형 / 제목 / 날짜·비용 — 방 / 내용 / 사진. 공개 범위는 쓰는 쪽이 카드 아래에 둔다.
const LogFields = ({ form, onChange, fieldError, uploads, disabled, propertyField, isTypeLocked, onUnauthorized }) => (
  <>
    <section aria-label="기록 기본" className={CARD_CLASS}>
      {propertyField}
      <div className="flex flex-col gap-1.5">
        <FieldLabel required={!isTypeLocked}>유형</FieldLabel>
        {isTypeLocked ? (
          <LockedRow>
            <LogPictogram type={form.type} size={24} />
            {getLogTypeLabel(form.type)} · 바꿀 수 없어요
          </LockedRow>
        ) : (
          <TicketCategoryPicker
            compact
            label="유형"
            options={WRITABLE_TYPE_OPTIONS}
            renderPicto={(type, size) => <LogPictogram type={type} size={size} />}
            value={form.type}
            disabled={disabled}
            onChange={(value) => onChange('type', value)}
          />
        )}
        <FieldError>{fieldError('type')}</FieldError>
      </div>
      <TextField
        mobile
        required
        label="제목"
        placeholder="예) 욕실 배수구 교체"
        maxLength={MAX_TITLE_LENGTH}
        value={form.title}
        onChange={(event) => onChange('title', event.target.value)}
        error={fieldError('title')}
        disabled={disabled}
      />
      <div className="grid grid-cols-2 items-start gap-3">
        <TextField
          mobile
          required
          label="날짜"
          type="date"
          className="font-num tabular-nums"
          max="9999-12-31"
          value={form.occurredOn}
          onChange={(event) => onChange('occurredOn', event.target.value)}
          error={fieldError('occurredOn')}
          disabled={disabled}
        />
        <TextField
          mobile
          numeric
          label={
            <>
              비용 <OptionalMark />
            </>
          }
          suffix="원"
          placeholder="0"
          value={form.cost === '' ? '' : formatNumber(Number(form.cost))}
          onChange={(event) => onChange('cost', event.target.value.replace(/\D/g, ''))}
          error={fieldError('cost')}
          disabled={disabled}
        />
      </div>
    </section>

    <section aria-label="기록 내용" className={CARD_CLASS}>
      <div className="flex flex-col gap-1.5">
        <FieldLabel>
          방 <OptionalMark />
        </FieldLabel>
        <ChoiceChips label="방" options={ROOM_CHOICES} value={form.room ?? ''} disabled={disabled} onChange={(value) => onChange('room', value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="log-content">
          내용 <OptionalMark />
        </FieldLabel>
        <textarea
          id="log-content"
          rows={4}
          maxLength={MAX_CONTENT_LENGTH}
          placeholder="작업 내용이나 기억해 둘 내용"
          value={form.content}
          onChange={(event) => onChange('content', event.target.value)}
          disabled={disabled}
          className="min-h-28 w-full rounded-input border border-dash bg-surface px-3 py-2.5 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2"
        />
        <FieldError>{fieldError('content')}</FieldError>
      </div>
      <div className="flex flex-col gap-1.5">
        <AttachmentPicker uploads={uploads} disabled={disabled} onUnauthorized={onUnauthorized} />
        <FieldError>{fieldError('attachmentDocumentIds')}</FieldError>
      </div>
    </section>
  </>
);

// 기록 추가(웹 CreateLogModal과 같은 규칙). isPropertyLocked: 호실 상세에서 열어 호실을 바꿀 수 없다.
// 공개 범위는 고르지 않는다 — 서버가 정한다(H-29): 인증 전엔 나만 보기, 인증 뒤 수리·점검은 호실 이력, 메모는 [나만 보기] 체크.
const CreateLogForm = ({ initialPropertyId, isPropertyLocked, onUnauthorized }) => {
  const goTo = useGoTo();
  // 주소로 바로 들어와 이전 화면이 없으면: 호실 상세에서 연 추가는 그 호실 상세, 아니면 하우스 로그 목록으로.
  const goBack = useGoBack(isPropertyLocked ? 'propertyDetail' : 'logs', { propertyId: initialPropertyId });
  const hookOptions = { onUnauthorized };
  const propertyList = useGetPropertyList({ relation: 'OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  // 매도한 호실도 목록에서 지우기 전까지 나만 보기 기록을 남긴다(H-41, 웹과 같음).
  const formerList = useGetPropertyList({ relation: 'FORMER_OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  const create = usePostManagementLog(hookOptions);
  const uploads = useAttachmentUploads([], { ...hookOptions, imagePolicy: 'photo' });
  const ownedItems = propertyList.data?.items ?? [];
  const ownedIds = new Set(ownedItems.map((item) => item.id));
  const formerItems = (formerList.data?.items ?? []).filter((item) => !ownedIds.has(item.id));
  const formerIds = new Set(formerItems.map((item) => item.id));
  const properties = [...ownedItems, ...formerItems];

  const [propertyId, setPropertyId] = useState(initialPropertyId ?? '');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [keepPrivate, setKeepPrivate] = useState(false);
  const [form, setForm] = useState(() => ({ type: 'REPAIR', room: '', title: '', content: '', occurredOn: getTodayKST(), cost: '' }));
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const property = properties.find((item) => item.id === propertyId);
  const isFormer = Boolean(property) && formerIds.has(property.id);
  const isVerified = !isFormer && property?.myRelation?.verificationStatus === 'VERIFIED';
  const isNote = !HISTORY_ONLY_TYPES.includes(form.type);
  const clientErrors = validateLogForm(form);
  const fieldError = (name) => clientErrors[name] ?? serverFieldErrors[name];
  const isSubmitting = create.isLoading;
  const isReady = Boolean(property) && isLogFormComplete(form) && Object.keys(clientErrors).length === 0 && isAttachmentReady(uploads);
  const isListReady = Boolean(propertyList.data && formerList.data);
  const isPropertyMissing = isListReady && propertyId && !property;

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setServerFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isReady || isSubmitting) return;
    const { data, error } = await create.mutate(propertyId, {
      ...toLogFields(form),
      // 나만 보기 체크는 메모에만 있다(수리·점검에 보내면 400).
      ...(isNote && keepPrivate && !isFormer ? { keepPrivate: true } : {}),
      attachmentDocumentIds: uploads.documentIds,
    });
    if (data) {
      goTo('logDetail', { logId: data.id }, { replace: true });
      return;
    }
    if (error?.status === 400) setServerFieldErrors(toFieldErrors(error));
  };

  const propertyField = (
    <div className="flex flex-col gap-1.5">
      <FieldLabel id="log-property-label" required={!isPropertyLocked}>
        호실
      </FieldLabel>
      {isPropertyLocked ? (
        <LockedRow>{property ? propertyText(property) : isListReady ? '' : <Skeleton className="h-4 w-32" />}</LockedRow>
      ) : (
        <button
          type="button"
          aria-labelledby="log-property-label log-property-value"
          aria-haspopup="dialog"
          disabled={!isListReady || isSubmitting}
          onClick={() => setIsSheetOpen(true)}
          className="flex h-12 w-full items-center gap-2 rounded-input border border-dash bg-surface px-3.5 text-left text-body disabled:bg-surface-2"
        >
          <span id="log-property-value" className={`min-w-0 flex-1 truncate ${property ? 'text-ink' : 'text-ink-3'}`}>
            {property ? propertyText(property) : '호실을 골라 주세요'}
          </span>
          <ChevronDown size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
        </button>
      )}
      {propertyList.error && <FieldError>{propertyList.error.message}</FieldError>}
      {isPropertyMissing && <FieldError>내 호실 중에 없어요.</FieldError>}
      {isListReady && properties.length === 0 && <p className="text-m-sub text-ink-3">먼저 호실을 등록해 주세요</p>}
    </div>
  );

  // 웹 팝업과 같은 갈래: 매도 호실 → 나만 보기 안내, 메모 → [나만 보기] 체크, 인증 호실(또는 아직 안 고름) → 집 이력 안내, 인증 전 → 나만 보기 칩.
  let scopeContent;
  if (isFormer) {
    scopeContent = (
      <p className="flex items-center gap-2 text-ink-2">
        <PrivateChip />
        {SOLD_PRIVATE_NOTICE}
      </p>
    );
  } else if (isNote) {
    scopeContent = (
      <label className="flex min-h-9 cursor-pointer items-center gap-2 text-body text-ink">
        <input type="checkbox" className="accent-accent" checked={keepPrivate} onChange={(event) => setKeepPrivate(event.target.checked)} disabled={isSubmitting} />
        {SCOPE_LABEL.PRIVATE}
      </label>
    );
  } else if (isVerified || !property) {
    scopeContent = (
      <p className="flex items-center gap-2">
        <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
        {HISTORY_NOTICE}
      </p>
    );
  } else {
    scopeContent = (
      <p className="flex items-center">
        <PrivateChip />
      </p>
    );
  }

  return (
    <MobileFormLayout
      shell="landlord-app-form"
      topBar={{ title: '기록 추가', onBack: goBack, backLabel: '닫기' }}
      onSubmit={handleSubmit}
      cta={
        <Button type="submit" size="h52" className="flex-1" disabled={!isReady || isSubmitting}>
          {isSubmitting ? '저장 중' : uploads.isUploading ? '사진 올리는 중' : '기록 추가'}
        </Button>
      }
      overlay={
        isSheetOpen && (
          <LogPropertySheet
            properties={properties}
            formerIds={formerIds}
            value={propertyId}
            onSelect={(id) => {
              setPropertyId(id);
              setIsSheetOpen(false);
            }}
            onClose={() => setIsSheetOpen(false)}
          />
        )
      }
    >
      <LogFields
        form={form}
        onChange={updateField}
        fieldError={fieldError}
        uploads={uploads}
        disabled={isSubmitting}
        propertyField={propertyField}
        onUnauthorized={onUnauthorized}
      />
      <ScopeLine>
        {scopeContent}
        {isNote && isVerified && !keepPrivate && <p className="text-m-sub">{HISTORY_NOTICE}</p>}
        <FieldError>{fieldError('scope')}</FieldError>
        <FieldError>{fieldError('keepPrivate')}</FieldError>
      </ScopeLine>
      {property && !isVerified && !isFormer && (
        <NoticeBox tone="warn">
          <p>{UNVERIFIED_PRIVATE_NOTICE}</p>
          <p>{UNVERIFIED_LOG_WARNING}</p>
        </NoticeBox>
      )}
      <UploadStatus uploads={uploads} />
      {create.error && Object.keys(serverFieldErrors).length === 0 && <NoticeBox>{create.error.message}</NoticeBox>}
    </MobileFormLayout>
  );
};

// 바뀐 칸이 있는지(시안 C: 없으면 [저장]을 끈다). 사진은 남은 첨부 목록으로 비교한다.
const isFormChanged = (form, log, documentIds) => {
  const initial = toLogForm(log);
  const fieldsChanged = Object.keys(initial).some((key) => (form[key] ?? '') !== (initial[key] ?? ''));
  const initialIds = log.attachments.map((attachment) => attachment.id);
  return fieldsChanged || documentIds.length !== initialIds.length || documentIds.some((id, index) => id !== initialIds[index]);
};

// 기록 수정(웹 EditLogBody와 같은 규칙): 호실은 잠그고, 수리 요청 완료 기록은 유형도 잠근다(H-47). 공개 범위는 보기만.
const EditLogForm = ({ log, onUnauthorized }) => {
  const goBack = useGoBack('logDetail', { logId: log.id });
  const update = usePatchManagementLog({ onUnauthorized });
  const uploads = useAttachmentUploads(log.attachments, { onUnauthorized, imagePolicy: 'photo' });
  const [form, setForm] = useState(() => toLogForm(log));
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const scope = getLogScopeBadge(log.scope);
  const isTypeLocked = log.type === 'TICKET_SUMMARY';
  const clientErrors = validateLogForm(form);
  const fieldError = (name) => clientErrors[name] ?? serverFieldErrors[name];
  const isSubmitting = update.isLoading;
  const isChanged = isFormChanged(form, log, uploads.documentIds);
  const isReady = isChanged && isLogFormComplete(form) && Object.keys(clientErrors).length === 0 && isAttachmentReady(uploads);

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setServerFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isReady || isSubmitting) return;
    // 첨부는 최종 목록을 보낸다. 수리 요청 완료 기록은 유형을 바꿀 수 없어 보내지 않는다(웹과 같음).
    const { type, ...fields } = toLogFields(form);
    const body = { ...fields, ...(isTypeLocked ? {} : { type }), attachmentDocumentIds: uploads.documentIds };
    const { data, error } = await update.mutate(log.id, body);
    if (data) {
      // 기록 상세로 돌아가면 상세가 새로 읽는다.
      goBack();
      return;
    }
    if (error?.status === 400) setServerFieldErrors(toFieldErrors(error));
  };

  const propertyField = (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>호실</FieldLabel>
      <LockedRow>{propertyText(log.property)}</LockedRow>
    </div>
  );

  return (
    <MobileFormLayout
      shell="landlord-app-form"
      topBar={{ title: '기록 수정', onBack: goBack, backLabel: '닫기' }}
      onSubmit={handleSubmit}
      cta={
        <>
          <Button variant="secondary" size="h52" className="flex-1" onClick={goBack} disabled={isSubmitting}>
            취소
          </Button>
          <Button type="submit" size="h52" className="flex-1" disabled={!isReady || isSubmitting}>
            {isSubmitting ? '저장 중' : uploads.isUploading ? '사진 올리는 중' : '저장'}
          </Button>
        </>
      }
    >
      <LogFields
        form={form}
        onChange={updateField}
        fieldError={fieldError}
        uploads={uploads}
        disabled={isSubmitting}
        propertyField={propertyField}
        isTypeLocked={isTypeLocked}
        onUnauthorized={onUnauthorized}
      />
      <ScopeLine>
        <p className="flex items-center gap-2 text-ink-3">
          <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
          {log.scope === 'PRIVATE' ? <PrivateChip /> : <Badge tone={scope.tone}>{scope.label}</Badge>}
          바꿀 수 없어요
        </p>
      </ScopeLine>
      <UploadStatus uploads={uploads} />
      {update.error && Object.keys(serverFieldErrors).length === 0 && <NoticeBox>{update.error.message}</NoticeBox>}
    </MobileFormLayout>
  );
};

// 읽기 전용 기록은 폼을 열지 않는다(웹과 같음).
const EditLogLoader = ({ logId, onUnauthorized }) => {
  const goBack = useGoBack('logDetail', { logId });
  const { data: log, error } = useGetManagementLog(logId, { onUnauthorized });
  if (log && !log.isReadOnly) return <EditLogForm key={log.id} log={log} onUnauthorized={onUnauthorized} />;
  return (
    <MobileFormLayout shell="landlord-app-form" topBar={{ title: '기록 수정', onBack: goBack, backLabel: '닫기' }}>
      {error && <NoticeBox>{error.status === 404 ? '기록을 찾을 수 없어요.' : error.message}</NoticeBox>}
      {!log && !error && <PageSkeleton variant="text" rows={5} className="rounded-panel bg-surface px-4 py-3" />}
      {log?.isReadOnly && <NoticeBox>이 기록은 수정할 수 없어요.</NoticeBox>}
    </MobileFormLayout>
  );
};

// 임대인 앱 하우스 로그 기록 추가·수정(#378, docs/28 시안 B·C: 하단 탭 없는 A-폼 — 흰 카드 2장 + 공개 범위 줄 + 아래 고정 버튼).
// logId가 있으면 수정, 없으면 추가. 추가는 propertyId를 미리 고르고, isPropertyLocked면(호실 상세에서) 바꿀 수 없다.
// 저장 규칙·보내는 본문은 웹 기록 팝업(LogFormModal)과 같다. 추가하면 그 기록 상세로(주소 바꿈), 수정하면 상세로 돌아간다.
export const ManagementLogFormPage = ({ logId, propertyId, isPropertyLocked = false, onUnauthorized }) =>
  logId ? (
    <EditLogLoader logId={logId} onUnauthorized={onUnauthorized} />
  ) : (
    <CreateLogForm initialPropertyId={propertyId} isPropertyLocked={isPropertyLocked} onUnauthorized={onUnauthorized} />
  );
