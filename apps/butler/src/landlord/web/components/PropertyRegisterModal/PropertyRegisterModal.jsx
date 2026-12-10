import { Building2, Search, ShieldCheck } from 'lucide-react';
import { Button, RequiredMark, TextField } from '@butler/ui';
import { ChoiceChips } from '../../../../shared/ChoiceChips';
import { AddressSearchPanel } from '../AddressSearchDialog/AddressSearchDialog';
import { chipClass } from '../CheckChips/CheckChips';
import { Modal } from '../../../../shared/Modal/Modal';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { DONG_CUSTOM, DONG_NONE, usePropertyRegisterForm } from '../../hooks/usePropertyRegisterForm';
import { toAreaInput } from '../../utils/formValidation';
import { normalizeBuildingNo } from '../../utils/unitAddress';
import { EQUIPMENT_OPTIONS, MAX_EQUIPMENT_ETC_LENGTH, UNIT_TYPE_OPTIONS } from '../../utils/unitListing';

const SELECT_CLASS = 'h-12 w-full rounded-input border border-dash bg-surface px-3 text-card text-ink outline-none focus:border-accent disabled:bg-surface-2';
const UNIT_TYPE_CHOICES = [{ value: '', label: '선택 안 함' }, ...UNIT_TYPE_OPTIONS];

const FieldLabel = ({ children, htmlFor, required = false }) => (
  <label htmlFor={htmlFor} className="text-label font-semibold text-ink">
    {children}
    {required && <RequiredMark />}
  </label>
);

const Section = ({ title, hint, children }) => (
  <section className="flex flex-col gap-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
    <h3 className="flex items-baseline gap-2 text-card-sm font-bold text-ink">
      {title}
      {hint && <small className="text-label font-normal text-ink-3">{hint}</small>}
    </h3>
    {children}
  </section>
);

// 고른 주소 회색 상자 + [다시 검색]. 고르기 전에는 누르면 검색 화면으로 바뀌는 칸.
const AddressField = ({ complex, onOpen, error, disabled }) => (
  <div className="flex flex-col gap-1.5">
    {complex ? (
      <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 rounded-btn bg-surface-2 px-3 py-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface text-ink-2">
          <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-card-sm font-semibold text-ink">{complex.name ?? complex.roadAddress ?? complex.jibunAddress}</p>
          {complex.roadAddress && <p className="truncate text-label text-ink-2">도로명 {complex.roadAddress}</p>}
          <p className="truncate font-num text-label tabular-nums text-ink-3">
            {[complex.jibunAddress && `지번 ${complex.jibunAddress}`, complex.zipCode && `우편번호 ${complex.zipCode}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={onOpen} disabled={disabled}>
          <Search size={14} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
          다시 검색
        </Button>
      </div>
    ) : (
      <button
        type="button"
        onClick={onOpen}
        disabled={disabled}
        className="flex h-12 items-center gap-2 rounded-input border border-dash px-4 text-left text-card text-ink-3 transition-colors hover:border-accent hover:text-ink disabled:opacity-60"
      >
        <Search size={18} className="shrink-0" aria-hidden="true" />
        도로명, 건물명, 지번으로 주소를 검색해 주세요
      </button>
    )}
    {error && <p className="text-chip text-crit-ink">{error}</p>}
  </div>
);

// 부동산 등록 폼 팝업(docs/25 D-03·D-04, 기능은 POST /properties 그대로). 내 부동산 목록 위에 뜬다(주소 /properties/new).
// 주소 검색은 팝업을 겹치지 않고 같은 팝업 안에서 화면을 바꾼다("< 주소 검색"). 고르면 폼으로 돌아오고 입력해 둔 값은 남는다.
// 저장하면 그 호실 상세 위 권리자 인증 팝업으로 간다(onRegistered). 한 번에 한 호실씩 등록한다.
export const PropertyRegisterModal = ({ onClose, onRegistered, onUnauthorized }) => {
  const {
    complex,
    form,
    fieldError,
    serverFieldErrors,
    updateField,
    chooseDong,
    toggleEquipment,
    isDialogOpen,
    openDialog,
    closeDialog,
    handleResolved,
    detailBuildingNames,
    hasDongList,
    dongRange,
    showUnknownDongWarning,
    isReady,
    isSubmitting,
    disabled,
    submitErrorMessage,
    submit,
  } = usePropertyRegisterForm({ onUnauthorized });

  const handleSubmit = async () => {
    const result = await submit();
    if (result) onRegistered(result);
  };

  if (isDialogOpen) {
    return (
      <Modal
        variant="form"
        title="주소 검색"
        subtitle="공동주택이 아닌 주소(상가 등)도 그대로 보여요"
        onClose={onClose}
        onBack={closeDialog}
        footer={
          <>
            <span className="mr-auto text-label text-ink-3">고르지 않고 돌아가도 입력해 둔 값은 남아요</span>
            <Button variant="secondary" size="h48" onClick={closeDialog}>
              폼으로 돌아가기
            </Button>
          </>
        }
      >
        <AddressSearchPanel onResolved={handleResolved} onUnauthorized={onUnauthorized} />
      </Modal>
    );
  }

  return (
    <Modal
      variant="form"
      title="부동산 등록"
      subtitle="주소와 동·호를 입력하면 등록돼요. 같은 단지의 다른 호실도 따로 등록해요."
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto flex items-center gap-1.5 text-label text-ink-3">
            <ShieldCheck size={15} className="text-seal" aria-hidden="true" />
            등록하면 미인증으로 저장돼요
          </span>
          <Button variant="secondary" size="h48" onClick={onClose} disabled={isSubmitting}>
            취소
          </Button>
          <Button size="h48" onClick={handleSubmit} disabled={!isReady || isSubmitting}>
            {isSubmitting ? '등록 중' : '등록'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Section title="주소">
          <AddressField complex={complex} onOpen={openDialog} error={serverFieldErrors.complexId} disabled={isSubmitting} />
        </Section>

        <Section title="동 · 호" hint="호는 꼭 입력해요">
          {/* 동 · 호 · 층 · 전용면적 한 줄 4칸 */}
          <div className="grid grid-cols-4 items-start gap-3">
            <div className="flex flex-col gap-2">
              {hasDongList ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel htmlFor="dong-choice" required>
                      동
                    </FieldLabel>
                    <select id="dong-choice" aria-required="true" value={form.dongChoice} onChange={(event) => chooseDong(event.target.value)} disabled={disabled} className={SELECT_CLASS}>
                      <option value="" disabled>
                        동 선택
                      </option>
                      {detailBuildingNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      <option disabled>──────────</option>
                      <option value={DONG_NONE}>동이 없음</option>
                      <option value={DONG_CUSTOM}>직접 입력</option>
                    </select>
                    {form.dongChoice !== DONG_CUSTOM && fieldError('buildingNo') && <p className="text-chip text-crit-ink">{fieldError('buildingNo')}</p>}
                  </div>
                  {form.dongChoice === DONG_CUSTOM && (
                    <TextField
                      aria-label="동 직접 입력"
                      suffix="동"
                      placeholder={normalizeBuildingNo(detailBuildingNames[0])}
                      value={form.buildingNo}
                      onChange={(event) => updateField('buildingNo', event.target.value)}
                      error={fieldError('buildingNo')}
                      disabled={disabled}
                    />
                  )}
                </>
              ) : (
                <TextField
                  id="building-no"
                  label="동 (선택)"
                  suffix="동"
                  placeholder="101"
                  value={form.noDong ? '' : form.buildingNo}
                  onChange={(event) => updateField('buildingNo', event.target.value)}
                  error={fieldError('buildingNo')}
                  disabled={disabled || form.noDong}
                />
              )}
            </div>
            <TextField
              label="호"
              required
              suffix="호"
              placeholder="1203"
              value={form.unitNo}
              onChange={(event) => updateField('unitNo', event.target.value)}
              error={fieldError('unitNo')}
              disabled={disabled}
            />
            <TextField
              label="층 (선택)"
              placeholder="12, 지하는 B1"
              value={form.floor}
              onChange={(event) => updateField('floor', event.target.value)}
              error={fieldError('floor')}
              disabled={disabled}
            />
            <TextField
              label="전용면적 (선택)"
              suffix="㎡"
              numeric
              placeholder="39.78"
              value={form.exclusiveArea}
              onChange={(event) => updateField('exclusiveArea', toAreaInput(event.target.value))}
              error={fieldError('exclusiveArea')}
              disabled={disabled}
            />
          </div>
          {!hasDongList && (
            <label className={`flex w-fit cursor-pointer items-center gap-2 text-body text-ink-2 ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
              <input type="checkbox" className="h-4 w-4 accent-accent" checked={form.noDong} onChange={(event) => updateField('noDong', event.target.checked)} disabled={disabled} />
              동 없는 건물
            </label>
          )}
          {dongRange && <p className="text-label text-ink-3">{dongRange}</p>}
          {showUnknownDongWarning && (
            <NoticeBox tone="warn">이 주소의 동 목록({dongRange})에 없는 동이에요. 맞는지 확인해 주세요. 그대로 등록할 수도 있어요.</NoticeBox>
          )}
        </Section>

        <Section title="방 구성 · 설비" hint="선택 항목이에요">
          <div className="flex flex-col gap-1.5">
            <span className="text-label font-semibold text-ink">방 구성</span>
            <ChoiceChips label="방 구성" options={UNIT_TYPE_CHOICES} value={form.unitType} onChange={(value) => updateField('unitType', value)} disabled={disabled} />
            {fieldError('unitType') && <p className="text-chip text-crit-ink">{fieldError('unitType')}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-label font-semibold text-ink">
              설비 {form.equipment.length > 0 && <span className="font-num font-normal tabular-nums text-ink-3">{form.equipment.length}개 고름</span>}
            </span>
            <div role="group" aria-label="설비" className="grid grid-cols-5 gap-1.5">
              {EQUIPMENT_OPTIONS.map((option) => {
                const checked = form.equipment.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleEquipment(option.value)}
                    disabled={disabled}
                    className={`${chipClass(checked)} justify-center disabled:opacity-60`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {fieldError('equipment') && <p className="text-chip text-crit-ink">{fieldError('equipment')}</p>}
          </div>
          <TextField
            label="기타 설비 (선택)"
            placeholder="예: 커튼, 블라인드"
            maxLength={MAX_EQUIPMENT_ETC_LENGTH}
            value={form.equipmentEtc}
            onChange={(event) => updateField('equipmentEtc', event.target.value)}
            error={fieldError('equipmentEtc')}
            disabled={disabled}
          />
        </Section>

        {submitErrorMessage && <NoticeBox>{submitErrorMessage}</NoticeBox>}
      </div>
    </Modal>
  );
};
