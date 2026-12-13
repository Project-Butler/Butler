// 관리자 단지 등록(#471). 임대인 웹 등록 화면 틀: 머리(제목·설명·[취소][단지 등록]) + 구역별 폼 카드 + 오른쪽 요약 패널.
// 요약 패널은 입력한 칸에 체크하고, 등록 전 확인과 등록 결과도 이 패널에 둔다(폼 아래로 길어지지 않게).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ postAdminComplex: vi.fn() }));
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { ComplexCreatePage } from '../../src/admin/pages/ComplexCreatePage';

const COMPLEX_ID = '00000000-0000-4000-8000-000000000401';
const created = {
  id: COMPLEX_ID,
  name: '중계테스트아파트',
  region: { fullName: '서울특별시 노원구 중계동' },
  roadAddress: '서울특별시 노원구 테스트로 10',
  jibunAddress: null,
  sourceKey: 'ADMIN-abc123',
};
const apiError = (status, error) => Object.assign(new Error('request failed'), { response: { status, data: { error } } });

const renderPage = () => {
  const onNavigate = vi.fn();
  render(<ComplexCreatePage onNavigate={onNavigate} onUnauthorized={vi.fn()} />);
  return onNavigate;
};
const field = (name) => screen.getByLabelText(new RegExp(`^${name}`));
// 구역 이름(p)은 오른쪽 패널 줄 이름과 겹칠 수 있어(주소) section 안에 있는 것만 고른다.
const section = (title) => screen.getAllByText(title, { selector: 'p' }).map((el) => el.closest('section')).find(Boolean);
const panel = () => screen.getByRole('complementary');
const summaryRow = (label) => within(panel()).getByText(label, { selector: 'p' }).closest('li');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('관리자 단지 등록', () => {
  it('머리에 제목·설명이 있고, 칸은 단지 정보·주소·연결 키 구역으로 나뉜다', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: '단지 등록' })).toBeInTheDocument();
    expect(screen.getByText('주소 검색에 나오지 않는 단지를 직접 만듭니다.', { exact: false })).toBeInTheDocument();

    expect(within(section('단지 정보')).getByLabelText(/^단지명/)).toBeInTheDocument();
    expect(within(section('단지 정보')).getByLabelText(/^법정동코드/)).toBeInTheDocument();
    expect(within(section('주소')).getByLabelText(/^도로명주소/)).toBeInTheDocument();
    expect(within(section('주소')).getByLabelText(/^지번주소/)).toBeInTheDocument();
    expect(within(section('연결 키')).getByLabelText(/^sourceKey/)).toBeInTheDocument();
  });

  it('[취소]는 머리·폼 아래 둘 다 대시보드로 간다', async () => {
    const onNavigate = renderPage();
    const cancels = screen.getAllByRole('button', { name: '취소' });
    expect(cancels).toHaveLength(2);
    for (const cancel of cancels) {
      onNavigate.mockClear();
      await userEvent.click(cancel);
      expect(onNavigate).toHaveBeenCalledWith('dashboard');
    }
  });

  it('오른쪽 패널은 입력한 칸에 체크하고, 주소는 도로명·지번 중 하나만 있어도 체크한다', async () => {
    renderPage();
    for (const label of ['단지명', '법정동코드', '주소', 'sourceKey']) {
      expect(within(summaryRow(label)).getByLabelText('입력 전')).toBeInTheDocument();
    }

    await userEvent.type(field('단지명'), '중계테스트아파트');
    expect(within(summaryRow('단지명')).getByLabelText('입력함')).toBeInTheDocument();
    expect(summaryRow('단지명')).toHaveTextContent('중계테스트아파트');

    await userEvent.type(field('지번주소'), '서울특별시 노원구 중계동 1');
    expect(within(summaryRow('주소')).getByLabelText('입력함')).toBeInTheDocument();
    expect(summaryRow('주소')).toHaveTextContent('서울특별시 노원구 중계동 1');
    expect(within(summaryRow('법정동코드')).getByLabelText('입력 전')).toBeInTheDocument();

    // 공백만 넣은 칸은 보내지 않으므로 입력으로 치지 않는다.
    await userEvent.type(field('sourceKey'), '   ');
    expect(within(summaryRow('sourceKey')).getByLabelText('입력 전')).toBeInTheDocument();
  });

  it('등록 전 확인은 오른쪽 패널 안에 있다', () => {
    renderPage();
    expect(within(panel()).getByRole('heading', { name: '등록 전 확인' })).toBeInTheDocument();
    expect(within(panel()).getByText('도로명주소와 지번주소 중 하나는 꼭 넣습니다.')).toBeInTheDocument();
  });

  it('폼 아래 [단지 등록]은 빈 칸을 빼고 보내고, 결과를 오른쪽 패널에 보여 준 뒤 칸을 비운다', async () => {
    api.postAdminComplex.mockResolvedValue(created);
    renderPage();
    await userEvent.type(field('단지명'), '중계테스트아파트');
    await userEvent.type(field('법정동코드'), '1135010600');
    await userEvent.type(field('도로명주소'), '서울특별시 노원구 테스트로 10');

    const submits = screen.getAllByRole('button', { name: '단지 등록' });
    expect(submits).toHaveLength(2);
    await userEvent.click(submits.at(-1));

    expect(api.postAdminComplex).toHaveBeenCalledTimes(1);
    expect(api.postAdminComplex.mock.calls[0][0]).toEqual({
      name: '중계테스트아파트',
      legalDongCode: '1135010600',
      roadAddress: '서울특별시 노원구 테스트로 10',
    });
    const result = await within(panel()).findByRole('status');
    expect(result).toHaveTextContent('단지를 등록했습니다.');
    expect(panel()).toHaveTextContent('서울특별시 노원구 중계동');
    expect(panel()).toHaveTextContent('ADMIN-abc123');
    expect(panel()).toHaveTextContent(COMPLEX_ID);
    expect(field('단지명')).toHaveValue('');
    expect(field('법정동코드')).toHaveValue('');
  });

  it('머리의 [단지 등록]도 같은 폼을 보낸다', async () => {
    api.postAdminComplex.mockResolvedValue(created);
    renderPage();
    await userEvent.type(field('단지명'), '중계테스트아파트');
    await userEvent.click(screen.getAllByRole('button', { name: '단지 등록' })[0]);
    expect(api.postAdminComplex).toHaveBeenCalledWith({ name: '중계테스트아파트' });
  });

  it('서버 칸 오류는 그 칸 아래에, 칸 없는 오류는 폼 아래 한 줄로 보여 준다', async () => {
    api.postAdminComplex.mockRejectedValueOnce(
      apiError(400, {
        code: 'VALIDATION_ERROR',
        message: '입력값을 확인해 주세요.',
        details: [{ field: 'legalDongCode', reason: '10자리 숫자로 입력해 주세요.' }],
      }),
    );
    renderPage();
    await userEvent.type(field('법정동코드'), '113');
    await userEvent.click(screen.getAllByRole('button', { name: '단지 등록' }).at(-1));

    expect(await screen.findByText('10자리 숫자로 입력해 주세요.')).toBeInTheDocument();
    expect(field('법정동코드')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).toBeNull();

    api.postAdminComplex.mockRejectedValueOnce(apiError(409, { code: 'COMPLEX_DUPLICATE', message: '이미 등록된 단지입니다.', details: [] }));
    await userEvent.click(screen.getAllByRole('button', { name: '단지 등록' }).at(-1));
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 등록된 단지입니다.');
    expect(field('법정동코드')).not.toHaveAttribute('aria-invalid');
  });
});
