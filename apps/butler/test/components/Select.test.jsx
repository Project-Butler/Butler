// 공용 드롭다운(Select)의 동작을 고정한다. 브라우저 기본 <select> 를 이 컴포넌트로 바꾼 화면들이 같은 동작을 믿고 쓴다.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from '@butler/ui';
import { Modal } from '../../src/shared/Modal/Modal';
import { listOptionNames, pickOption } from '../support/select';

const OPTIONS = [
  { value: '', label: '선택 안 함' },
  { value: 'ONE', label: '원룸' },
  { value: 'TWO', label: '투룸' },
  { value: 'OFF', label: '쓸 수 없음', disabled: true },
];

const Controlled = ({ initial = '', onChange, ...props }) => {
  const [value, setValue] = useState(initial);
  return (
    <Select
      aria-label="방 구성"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      options={OPTIONS}
      {...props}
    />
  );
};

describe('Select', () => {
  it('고른 항목의 이름을 칸에 보여 주고, 고르면 값(이벤트가 아니라)을 onChange 로 넘긴다', async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);

    expect(screen.getByRole('button', { name: '방 구성' })).toHaveTextContent('선택 안 함');
    await pickOption('방 구성', '투룸');

    expect(onChange).toHaveBeenCalledWith('TWO');
    expect(screen.getByRole('button', { name: '방 구성' })).toHaveTextContent('투룸');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('값이 목록에 없으면 placeholder 를 보여 주고, 값이 빈 항목도 고를 수 있다', async () => {
    render(<Controlled initial="없는 값" placeholder="방 구성 선택" />);
    expect(screen.getByRole('button', { name: '방 구성' })).toHaveTextContent('방 구성 선택');

    await pickOption('방 구성', '원룸');
    await pickOption('방 구성', '선택 안 함');
    expect(screen.getByRole('button', { name: '방 구성' })).toHaveTextContent('선택 안 함');
  });

  it('고른 항목은 aria-selected 이고, 구분선·묶음 제목은 항목으로 세지 않는다', async () => {
    render(
      <Select
        aria-label="호실"
        value="B"
        onChange={() => {}}
        options={[{ value: 'A', label: '내 호실' }, { divider: true }, { heading: '예전 호실' }, { value: 'B', label: '예전 호실 1' }]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '호실' }));

    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(screen.getByRole('option', { name: '예전 호실 1' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: '내 호실' })).toHaveAttribute('aria-selected', 'false');
  });

  it('비활성 항목은 고를 수 없다', async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: '방 구성' }));
    await userEvent.click(await screen.findByRole('option', { name: '쓸 수 없음' }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('키보드로 연다: 칸에서 ↓ → 항목 이동 → Enter 로 고름, Esc 는 닫기만 한다', async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    screen.getByRole('button', { name: '방 구성' }).focus();

    await userEvent.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    // 열면 지금 고른 항목('선택 안 함')에 불이 들어와 있어서 ↓ 한 번이면 다음 항목이다.
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('ONE');

    await userEvent.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('바깥을 누르면 목록이 닫히고 값은 그대로다', async () => {
    const onChange = vi.fn();
    render(
      <>
        <Controlled onChange={onChange} />
        <p>바깥</p>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: '방 구성' }));
    await screen.findByRole('listbox');
    await userEvent.click(screen.getByText('바깥'));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('비활성이면 열리지 않는다', async () => {
    render(<Controlled disabled />);
    await userEvent.click(screen.getByRole('button', { name: '방 구성' }));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('label 을 주면 라벨이 칸 이름이 되고 필수 표시(*)는 이름에 끼지 않는다', () => {
    render(<Select label="동" required value="none" onChange={() => {}} options={OPTIONS} placeholder="동 선택" />);

    expect(screen.getByRole('button', { name: '동' })).toHaveTextContent('동 선택');
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });

  it('바깥 <label htmlFor> 로도 이름이 붙는다', () => {
    render(
      <>
        <label htmlFor="room">방 구성</label>
        <Select id="room" value="" onChange={() => {}} options={OPTIONS} />
      </>,
    );

    expect(screen.getByLabelText('방 구성')).toBe(document.getElementById('room'));
  });

  it('error 는 칸 아래에 보이고 칸에 연결된다', () => {
    render(<Select aria-label="동" error="동을 골라 주세요" value="" onChange={() => {}} options={OPTIONS} />);

    expect(screen.getByRole('button', { name: '동' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: '동' })).toHaveAccessibleDescription('동을 골라 주세요');
  });

  it('팝업 안에서 목록이 열려 있을 때 Esc 는 목록만 닫고 팝업은 닫지 않는다', async () => {
    const onClose = vi.fn();
    render(
      <Modal variant="form" title="부동산 등록" onClose={onClose}>
        <Controlled />
      </Modal>,
    );
    await userEvent.click(screen.getByRole('button', { name: '방 구성' }));
    await screen.findByRole('listbox');

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('팝업 안에서 고른 값이 반영되고 팝업은 열려 있다', async () => {
    const onClose = vi.fn();
    render(
      <Modal variant="form" title="부동산 등록" onClose={onClose}>
        <Controlled />
      </Modal>,
    );
    await pickOption('방 구성', '원룸');

    expect(screen.getByRole('button', { name: '방 구성' })).toHaveTextContent('원룸');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('listOptionNames 는 열어 본 항목 이름들을 돌려준다(테스트 도우미)', async () => {
    render(<Controlled />);
    expect(await listOptionNames('방 구성')).toEqual(['선택 안 함', '원룸', '투룸', '쓸 수 없음']);
  });
});
