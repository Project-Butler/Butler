import { useState } from 'react';
import { Button, MobileFormLayout, RequiredMark, TextField } from '@butler/ui';
import { toFieldErrors } from '../../../shared/apiError';
import { ChoiceChips } from '../../../shared/ChoiceChips';
import { ROOM_NONE_LABEL, ROOM_OPTIONS } from '../../../shared/room';
import { TicketCategoryPicker } from '../../../shared/TicketCategoryPicker';
import { AttachmentPicker } from '../../web/components/AttachmentPicker/AttachmentPicker';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { todayDateInputValue } from '../../../shared/ticketDates';
import { useAttachmentUploads } from '../../../shared/upload/useAttachmentUploads';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { usePostTicket } from '../../web/hooks/usePostTicket';
import { useGoBack, useGoTo } from '../utils/navigation';

const PROPERTY_PICKER_SIZE = 100;
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 3000;
const SELECT_CLASS =
  'h-12 w-full rounded-input border border-dash bg-surface px-3.5 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2 disabled:text-ink-3';
// 방: '방 없음'(빈 값) + 방 목록(웹 등록 팝업과 같은 칸).
const ROOM_CHOICES = [{ value: '', label: ROOM_NONE_LABEL }, ...ROOM_OPTIONS];
// 앱 흰 카드(design.md §7-2). 칸 묶음 사이는 1px 선.
const CARD_CLASS = 'flex flex-col divide-y divide-line rounded-panel bg-surface px-4 [&>*]:py-3';
const TEXTAREA_CLASS =
  'min-h-32 w-full rounded-input border border-dash bg-surface px-3 py-2.5 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2';

const FieldLabel = ({ children, htmlFor, required = false }) => (
  <label htmlFor={htmlFor} className="text-m-label font-semibold text-ink">
    {children}
    {required && <RequiredMark />}
  </label>
);

const FieldError = ({ children }) => (children ? <p className="text-m-sub text-crit-ink">{children}</p> : null);

// 임대인 앱 수리·점검 요청 등록(docs/24 2차 시안 A-폼: 흰 카드 두 장 + 하단 고정 버튼, 분류는 그림 선택 칸·방은 칩).
// 임대인이 직접 챙길 점검·수리를 남긴다(임차인 요청과 같은 목록에 쌓인다).
// 임대인이 만든 요청에는 대화가 열리지 않는다(계약 6장 THREAD_CONTEXT_NOT_SUPPORTED).
export const TicketRegisterPage = ({ propertyId: initialPropertyId, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('tickets');
  const owned = useGetPropertyList({ relation: 'OWNER', size: PROPERTY_PICKER_SIZE }, { onUnauthorized });
  // 수리 요청은 사진·PDF와 함께 동영상(MP4·MOV)도 받는다(업로드 규칙의 TICKET).
  const uploads = useAttachmentUploads([], { onUnauthorized, resourceType: 'TICKET', imagePolicy: 'photo' });
  const { createTicket, isLoading: isSubmitting, error } = usePostTicket({ onUnauthorized });
  const [form, setForm] = useState({ propertyId: initialPropertyId ?? '', category: 'REPAIR', room: '', occurredOn: todayDateInputValue(), title: '', description: '' });

  const properties = owned.data?.items ?? [];
  const serverErrors = toFieldErrors(error);
  const isReady =
    form.propertyId && form.category && form.title.trim() && form.description.trim() && !uploads.isUploading && !uploads.hasFailed;

  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isReady || isSubmitting) return;
    const result = await createTicket({
      propertyId: form.propertyId,
      category: form.category,
      ...(form.room ? { room: form.room } : {}),
      ...(form.occurredOn ? { occurredOn: form.occurredOn } : {}),
      title: form.title.trim(),
      description: form.description.trim(),
      attachmentDocumentIds: uploads.documentIds,
    });
    if (result.data) goTo('ticketDetail', { ticketId: result.data.id }, { replace: true });
  };

  return (
    <MobileFormLayout
      shell="landlord-app-form"
      topBar={{ title: '요청 등록', onBack: goBack }}
      onSubmit={handleSubmit}
      cta={
        <Button type="submit" size="h52" className="flex-1" disabled={!isReady || isSubmitting}>
          {isSubmitting ? '등록 중' : uploads.isUploading ? '사진 올리는 중' : '요청 등록'}
        </Button>
      }
    >
      {owned.error && <NoticeBox>{owned.error.message}</NoticeBox>}
      {owned.data && properties.length === 0 && <NoticeBox tone="info">소유 중인 호실이 없어요. 부동산을 먼저 등록해 주세요.</NoticeBox>}
      <p className="px-1 text-m-label text-ink-3">내가 챙길 수리·점검을 남겨요. 임차인에게는 보이지 않아요.</p>

      <section aria-label="요청 기본" className={CARD_CLASS}>
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="ticket-property" required>
            호실
          </FieldLabel>
          <select
            id="ticket-property"
            aria-required="true"
            value={form.propertyId}
            disabled={isSubmitting || !owned.data}
            onChange={(event) => updateField('propertyId', event.target.value)}
            className={SELECT_CLASS}
          >
            <option value="" disabled>
              호실 선택
            </option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.displayName}
              </option>
            ))}
          </select>
          <FieldError>{serverErrors.propertyId}</FieldError>
        </div>

        <div className="flex flex-col gap-1.5">
          <FieldLabel required>분류</FieldLabel>
          <TicketCategoryPicker compact value={form.category} disabled={isSubmitting} onChange={(value) => updateField('category', value)} />
          <FieldError>{serverErrors.category}</FieldError>
        </div>

        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="ticket-occurred-on">생긴 날</FieldLabel>
          <input
            id="ticket-occurred-on"
            type="date"
            value={form.occurredOn}
            disabled={isSubmitting}
            onChange={(event) => updateField('occurredOn', event.target.value)}
            className={`${SELECT_CLASS} font-num tabular-nums`}
          />
          <FieldError>{serverErrors.occurredOn}</FieldError>
        </div>

        <TextField
          mobile
          required
          label="제목"
          value={form.title}
          maxLength={MAX_TITLE_LENGTH}
          disabled={isSubmitting}
          placeholder="예) 욕실 누수 점검"
          error={serverErrors.title}
          onChange={(event) => updateField('title', event.target.value)}
        />
      </section>

      <section aria-label="요청 내용" className={CARD_CLASS}>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>
            방 <span className="font-medium text-ink-3">선택</span>
          </FieldLabel>
          <ChoiceChips label="방" options={ROOM_CHOICES} value={form.room} disabled={isSubmitting} onChange={(value) => updateField('room', value)} />
          <FieldError>{serverErrors.room}</FieldError>
        </div>

        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="ticket-description" required>
            내용
          </FieldLabel>
          <textarea
            id="ticket-description"
            aria-required="true"
            value={form.description}
            maxLength={MAX_DESCRIPTION_LENGTH}
            disabled={isSubmitting}
            placeholder="증상·위치·희망 일정 등을 적어 주세요"
            onChange={(event) => updateField('description', event.target.value)}
            className={TEXTAREA_CLASS}
          />
          <FieldError>{serverErrors.description}</FieldError>
        </div>

        <AttachmentPicker uploads={uploads} disabled={isSubmitting} onUnauthorized={onUnauthorized} />
      </section>

      {error && !Object.keys(serverErrors).length && <NoticeBox>{error.message}</NoticeBox>}
    </MobileFormLayout>
  );
};
