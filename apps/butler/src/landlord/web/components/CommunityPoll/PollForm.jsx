import { useState } from 'react';
import { X } from 'lucide-react';
import { Button, RequiredMark, TextField } from '@butler/ui';
import { toApiError, toFieldErrors } from '../../../../shared/apiError';
import { useGetCommunityPollList } from '../../hooks/useGetCommunityPollList';
import { usePostCommunityPoll } from '../../hooks/usePostCommunityPoll';
import { toKstDateKey } from '../../utils/communityFormat';
import { ChipGroup } from '../CommunityBoard/ChipGroup';
import { APP_TEXTAREA_CLASS, WEB_TEXTAREA_CLASS } from '../CommunityBoard/PostForm';
import { useCommunitySurface } from '../CommunityLayout/CommunitySurface';
import { NoticeBox } from '../NoticeBox/NoticeBox';
import { PollDisclaimerText } from './PollDisclaimer';

const MAX_TITLE_LENGTH = 100; // CommunityPoll.title VarChar(100)
const MAX_DESCRIPTION_LENGTH = 1000; // 서버 검증과 같은 값
const MAX_OPTION_LENGTH = 80; // CommunityPollOption.label VarChar(80)
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 10;
const MAX_POLL_DAYS = 90;

const kstDateAfter = (days) => toKstDateKey(new Date(Date.now() + days * 86400000).toISOString());

// 투표 만들기 폼의 입력값 · 검증 · 등록. 웹 팝업(PollCreateModal)과 앱 투표 만들기 화면(pages/CommunityPollWritePage)이 같이 쓴다.
// 범위는 등록 뒤 바꿀 수 없다(참여 자격이 도중에 바뀌면 이미 던진 표의 자격이 사라진다) — 그래서 기본값 없이 직접 고르게 하고 그 사실을 칸 아래에 적는다.
// guide: "등록 전 확인" 문장 — 이미 있는 규칙만(참여 자격 · 표 수 · 마감 전 결과 · 삭제 조건 · 면책)
// 비어 있으면 안 되는 칸의 오류. [등록]을 누를 때의 검사와 [등록] 버튼 비활성(채우기 전 회색)이 같은 조건을 쓴다.
const getRequiredErrors = (draft) => {
  const errors = {};
  if (!draft.scope) errors.scope = '범위를 골라 주세요.';
  if (!draft.title.trim()) errors.title = '제목을 입력해 주세요.';
  if (draft.options.some((label) => !label.trim())) errors.options = '선택지를 모두 입력해 주세요.';
  if (!draft.closesOn) errors.closesOn = '마감일을 골라 주세요.';
  return errors;
};

export const usePollForm = ({ frame, building, onSaved }) => {
  const create = usePostCommunityPoll();
  // 범위 칩에 쓸 법정동 이름. 목록에서 들어왔으면 캐시에 있다.
  const list = useGetCommunityPollList({ legalDongCode: building.legalDongCode, status: 'OPEN', complexId: building.complexId });
  const dongName = list.data?.pages[0]?.meta.region.dongName ?? '법정동';

  const [draft, setDraft] = useState({ scope: null, title: '', description: '', options: ['', ''], closesOn: kstDateAfter(7) });
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const updateField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  const updateOption = (index, value) =>
    setDraft((current) => ({ ...current, options: current.options.map((label, i) => (i === index ? value : label)) }));
  const removeOption = (index) =>
    setDraft((current) => ({ ...current, options: current.options.filter((_label, i) => i !== index) }));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = getRequiredErrors(draft);
    setFieldErrors(nextErrors);
    setErrorMessage('');
    if (Object.keys(nextErrors).length > 0) return;

    try {
      const saved = await create.mutateAsync({
        legalDongCode: building.legalDongCode,
        complexId: building.complexId,
        scope: draft.scope,
        title: draft.title.trim(),
        description: draft.description.trim() || undefined,
        options: draft.options.map((label) => label.trim()),
        closesOn: draft.closesOn,
      });
      onSaved(saved);
    } catch (error) {
      // 닉네임이 없어 막혔으면 닉네임 대화상자가 열린다 — 쓰던 내용은 그대로, 저장한 뒤 다시 [등록]
      if (frame.nickname.handleWriteError(error)) return;
      const apiError = toApiError(error);
      setFieldErrors(toFieldErrors(apiError));
      setErrorMessage(apiError.message);
    }
  };

  const guide = [
    '고른 범위의 임대인만 참여하고, 인증한 호실 수만큼 표로 반영됩니다.',
    '마감 전에는 결과가 보이지 않습니다.',
    '참여한 사람이 생기면 삭제할 수 없습니다.',
    PollDisclaimerText,
  ];
  // isReady: 필수 칸을 다 채웠는지(웹 팝업 [등록] 버튼 활성)
  const isReady = Object.keys(getRequiredErrors(draft)).length === 0;
  return { draft, dongName, updateField, updateOption, removeOption, fieldErrors, errorMessage, submit, isBusy: create.isPending, isReady, guide };
};

// 투표 폼의 입력 칸: 범위(폼 칩 — 우리 단지 / 법정동, 고르지 않은 채로 시작) · 제목 · 설명 · 선택지(빼기는 신고 창의 닫기(×) 버튼 모양,
// "선택지 추가"는 Button secondary) · 마감일 · 오류(NoticeBox + 칸 아래 빨간 글자).
// 감싸는 요소 없이 그린다 — 앱 화면은 폼 바탕(FormSurface) 안에, 웹 팝업은 form 안에 바로 둔다.
// form: usePollForm 결과 · building: 지금 건물("우리 단지" 안내 문장)
export const PollFormFields = ({ form, building }) => {
  const { isApp } = useCommunitySurface();
  const { draft, dongName, updateField, updateOption, removeOption, fieldErrors, errorMessage, isBusy } = form;
  // 웹: 범위는 처음에 두 칩 모두 꺼져 있어 고장처럼 보이지 않게, 다른 필수 칸처럼 라벨에 * 를 붙이고 고르기 전에는 칸 아래에 "둘 중 하나를 골라 주세요."
  const markRequired = !isApp;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-label font-semibold text-ink">
          범위
          {markRequired && <RequiredMark />}
        </span>
        <ChipGroup
          label="투표 범위"
          options={[
            { value: 'COMPLEX', label: '우리 단지' },
            { value: 'REGION', label: dongName },
          ]}
          value={draft.scope}
          onChange={(value) => updateField('scope', value)}
          disabled={isBusy}
          required={markRequired}
          wrap
        />
        {fieldErrors.scope ? (
          <p className="text-chip text-crit-ink">{fieldErrors.scope}</p>
        ) : (
          <p className="text-chip text-ink-3">
            {markRequired && !draft.scope ? '둘 중 하나를 골라 주세요. ' : ''}
            {draft.scope === 'COMPLEX' ? `${building.name} 임대인만 참여합니다. ` : ''}
            {draft.scope === 'REGION' ? `${dongName} 임대인 모두 참여합니다. ` : ''}
            등록한 뒤에는 범위를 바꿀 수 없습니다.
          </p>
        )}
      </div>

      <TextField
        label="제목"
        required
        maxLength={MAX_TITLE_LENGTH}
        value={draft.title}
        onChange={(event) => updateField('title', event.target.value)}
        error={fieldErrors.title}
        disabled={isBusy}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="community-poll-description" className="text-label font-semibold text-ink">
          설명 (선택)
        </label>
        <textarea
          id="community-poll-description"
          rows={4}
          maxLength={MAX_DESCRIPTION_LENGTH}
          value={draft.description}
          onChange={(event) => updateField('description', event.target.value)}
          disabled={isBusy}
          className={`rounded-input border border-dash px-4 py-3 text-card text-ink outline-none focus:border-accent ${isApp ? APP_TEXTAREA_CLASS : WEB_TEXTAREA_CLASS}`}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-label font-semibold text-ink">선택지</legend>
        {draft.options.map((label, index) => (
          <div key={index} className="flex items-end gap-1">
            <TextField
              className="flex-1"
              aria-label={`선택지 ${index + 1}`}
              placeholder={`선택지 ${index + 1}`}
              maxLength={MAX_OPTION_LENGTH}
              value={label}
              onChange={(event) => updateOption(index, event.target.value)}
              disabled={isBusy}
            />
            {draft.options.length > MIN_OPTIONS && (
              <button
                type="button"
                aria-label={`선택지 ${index + 1} 빼기`}
                onClick={() => removeOption(index)}
                disabled={isBusy}
                className="flex h-12 w-11 flex-none items-center justify-center rounded-input text-ink-2 hover:bg-surface-2 hover:text-ink"
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {fieldErrors.options && <p className="text-chip text-crit-ink">{fieldErrors.options}</p>}
        {draft.options.length < MAX_OPTIONS && (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => updateField('options', [...draft.options, ''])}
            disabled={isBusy}
          >
            선택지 추가
          </Button>
        )}
      </fieldset>

      <TextField
        label="마감일"
        required
        type="date"
        min={kstDateAfter(0)}
        max={kstDateAfter(MAX_POLL_DAYS)}
        value={draft.closesOn}
        onChange={(event) => updateField('closesOn', event.target.value)}
        error={fieldErrors.closesOn}
        hint="그날 23:59에 마감됩니다."
        disabled={isBusy}
      />

      {errorMessage && <NoticeBox>{errorMessage}</NoticeBox>}
    </>
  );
};
