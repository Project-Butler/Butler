import { useState } from 'react';
import { Building2, KeyRound, MapPin } from 'lucide-react';
import { Button, TextField } from '@butler/ui';
import { FormSection } from '../../shared/FormSection/FormSection';
import { FormSummary } from '../../shared/FormSummary/FormSummary';
import { usePostAdminComplex } from '../hooks/usePostAdminComplex';
import { toFieldErrors } from '../../shared/apiError';

const FORM_ID = 'admin-complex-create-form';

const EMPTY_FORM = {
  name: '',
  legalDongCode: '',
  roadAddress: '',
  jibunAddress: '',
  sourceKey: '',
};

// 구역별 입력 칸. 서버 검증 오류(details)는 해당 칸 아래에 보여 준다.
const SECTIONS = [
  {
    icon: Building2,
    title: '단지 정보',
    description: '단지 이름과 지역(법정동코드)',
    fields: [
      { key: 'name', label: '단지명', placeholder: '예: 중계OO아파트', maxLength: 100, required: true },
      {
        key: 'legalDongCode',
        label: '법정동코드',
        placeholder: '10자리 숫자 (예: 1135010600)',
        maxLength: 10,
        required: true,
        numeric: true,
        inputMode: 'numeric',
      },
    ],
  },
  {
    icon: MapPin,
    title: '주소',
    description: '도로명·지번 중 하나는 꼭 넣습니다',
    fields: [
      { key: 'roadAddress', label: '도로명주소', placeholder: '서울특별시 노원구 OO로 00', maxLength: 200 },
      { key: 'jibunAddress', label: '지번주소', placeholder: '서울특별시 노원구 중계동 00', maxLength: 200 },
    ],
  },
  {
    icon: KeyRound,
    title: '연결 키',
    description: '비우면 자동으로 만듭니다',
    fields: [{ key: 'sourceKey', label: 'sourceKey', optional: true, placeholder: '비우면 자동으로 만듭니다', maxLength: 100 }],
  },
];

const isFilled = (value) => value.trim() !== '';

// 빈 칸은 보내지 않는다(서버가 null로 처리).
const toBody = (form) => Object.fromEntries(Object.entries(form).filter(([, value]) => isFilled(value)));

// 오른쪽 요약 패널 줄. 공백만 넣은 칸은 보내지 않으므로 입력으로 치지 않는다. 주소는 도로명·지번 중 하나면 된다.
const toSummaryRows = (form) => {
  const address = [form.roadAddress, form.jibunAddress].find(isFilled)?.trim();
  return [
    { label: '단지명', value: form.name.trim() || '-', done: isFilled(form.name) },
    { label: '법정동코드', value: form.legalDongCode.trim() || '10자리 숫자', done: isFilled(form.legalDongCode) },
    { label: '주소', value: address ?? '도로명·지번 중 하나', done: Boolean(address) },
    { label: 'sourceKey', value: form.sourceKey.trim() || '비우면 자동으로 만듭니다', done: isFilled(form.sourceKey) },
  ];
};

// 등록 전 확인(오른쪽 패널 아래). 칸 검사 규칙은 서버와 같다.
const CHECKLIST = [
  '주소 검색에 나오지 않는 단지만 직접 등록합니다.',
  '도로명주소와 지번주소 중 하나는 꼭 넣습니다.',
  '법정동코드는 10자리 숫자입니다.',
  '등록 기록은 감사 로그에 남습니다.',
];

const CreatedComplex = ({ complex }) => (
  <div className="space-y-2 rounded-card bg-ok-soft p-5">
    <p role="status" className="text-body font-semibold text-ok-ink">
      단지를 등록했습니다.
    </p>
    <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-label">
      <dt className="text-ink-3">단지명</dt>
      <dd className="text-ink">{complex.name}</dd>
      <dt className="text-ink-3">지역</dt>
      <dd className="text-ink">{complex.region.fullName}</dd>
      <dt className="text-ink-3">주소</dt>
      <dd className="text-ink">{complex.roadAddress ?? complex.jibunAddress}</dd>
      <dt className="text-ink-3">sourceKey</dt>
      <dd className="break-all text-ink">{complex.sourceKey}</dd>
      <dt className="text-ink-3">단지 ID</dt>
      <dd className="break-all font-num text-ink">{complex.id}</dd>
    </dl>
  </div>
);

// 단지 직접 등록(docs/34 #412 B안). 주소 검색(juso)에 나오지 않는 단지만 여기서 만든다(api-contract.md 8장).
// 임대인 웹 등록 화면 틀(#471): 머리(제목·설명·[취소][단지 등록]) + 왼쪽 구역별 폼 카드 + 오른쪽 요약 패널(입력 현황·등록 전 확인·등록 결과).
// 주 버튼은 머리와 폼 아래 두 곳에 둔다. 머리 버튼은 form 속성으로 같은 폼을 보낸다.
// 패널과 나란히 두는 것은 1536px(2xl)부터다. 그보다 좁으면 입력칸이 200px 아래로 줄어 안내 글이 잘리므로 패널을 폼 아래로 내린다.
export const ComplexCreatePage = ({ onNavigate, onUnauthorized }) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [created, setCreated] = useState(null);
  const create = usePostAdminComplex({ onUnauthorized });
  const fieldErrors = toFieldErrors(create.error);

  const setValue = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setCreated(null);
    const { data } = await create.mutate(toBody(form));
    if (data) {
      setCreated(data);
      setForm(EMPTY_FORM);
    }
  };

  // 칸별 오류가 없는 오류(409·404 등)만 폼 아래에 한 줄로 보여 준다.
  const formError = create.error && Object.keys(fieldErrors).length === 0 ? create.error.message : null;

  const actions = (
    <>
      <Button type="button" variant="secondary" onClick={() => onNavigate('dashboard')}>
        취소
      </Button>
      <Button type="submit" form={FORM_ID} variant="primary" disabled={create.isLoading}>
        {create.isLoading ? '등록 중…' : '단지 등록'}
      </Button>
    </>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-h1 font-bold text-ink">단지 등록</h2>
          <p className="mt-1 text-body text-ink-2">주소 검색에 나오지 않는 단지를 직접 만듭니다.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </div>

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_20rem]">
        <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="rounded-card border border-line bg-surface">
          <div className="p-6">
            {SECTIONS.map((section) => (
              <FormSection key={section.title} icon={section.icon} title={section.title} description={section.description}>
                <div className="grid grid-cols-2 items-start gap-4">
                  {section.fields.map((field) => (
                    <TextField
                      key={field.key}
                      label={
                        field.optional ? (
                          <>
                            {field.label}
                            <span className="ml-1 text-chip font-medium text-ink-3">선택</span>
                          </>
                        ) : (
                          field.label
                        )
                      }
                      required={field.required}
                      numeric={field.numeric}
                      value={form[field.key]}
                      onChange={setValue(field.key)}
                      placeholder={field.placeholder}
                      maxLength={field.maxLength}
                      inputMode={field.inputMode}
                      error={fieldErrors[field.key]}
                    />
                  ))}
                </div>
              </FormSection>
            ))}

            {formError && (
              <p role="alert" className="mt-6 rounded-btn bg-crit-soft px-4 py-3 text-body text-crit-ink">
                {formError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
            <span className="mr-auto text-sub text-ink-3">
              <span className="text-crit">*</span> 표시는 꼭 입력합니다
            </span>
            {actions}
          </div>
        </form>

        <aside className="space-y-4 2xl:sticky 2xl:top-6">
          {created && <CreatedComplex complex={created} />}
          <FormSummary icon={Building2} title="등록할 단지" rows={toSummaryRows(form)}>
            <div className="border-t border-line pt-4">
              <h3 className="text-body font-semibold text-ink">등록 전 확인</h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-label text-ink-2">
                {CHECKLIST.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </FormSummary>
        </aside>
      </div>
    </div>
  );
};
