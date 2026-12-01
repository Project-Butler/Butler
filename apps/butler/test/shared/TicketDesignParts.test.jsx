// 디자인 개편(#322) 공용 부품: 수리 요청 상태 점 + 글자, 분류 그림 선택, 하나만 고르는 칩.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChoiceChips } from '../../src/shared/ChoiceChips';
import { TicketCategoryPicker } from '../../src/shared/TicketCategoryPicker';
import { TicketStatusText } from '../../src/shared/TicketStatusText';

describe('TicketStatusText', () => {
  it.each([
    ['OPEN', 'LANDLORD', '확인 필요', 'bg-warn'],
    ['OPEN', 'TENANT', '접수됨', 'bg-warn'],
    ['IN_PROGRESS', 'LANDLORD', '처리 중', 'bg-accent'],
    ['DONE', 'LANDLORD', '완료', 'bg-ok'],
    ['CANCELED', 'LANDLORD', '취소', 'bg-slot'],
  ])('%s(%s) → %s, 점 %s', (status, role, label, dot) => {
    render(<TicketStatusText status={status} role={role} />);
    const text = screen.getByText(label);
    expect(text.querySelector('i')).toHaveClass(dot);
  });
});

describe('TicketCategoryPicker', () => {
  it('하나만 고르고, 화살표로 옮긴다', async () => {
    const onChange = vi.fn();
    render(<TicketCategoryPicker value="REPAIR" onChange={onChange} />);
    const repair = screen.getByRole('radio', { name: '수리' });
    expect(repair).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '점검' })).toHaveAttribute('tabindex', '-1');
    await userEvent.click(screen.getByRole('radio', { name: '기타' }));
    expect(onChange).toHaveBeenLastCalledWith('OTHER');
    repair.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('INSPECTION');
  });
});

describe('ChoiceChips', () => {
  it('빈 값도 하나의 선택지(방 없음)', async () => {
    const onChange = vi.fn();
    render(<ChoiceChips label="방" options={[{ value: '', label: '방 없음' }, { value: 'KITCHEN', label: '주방' }]} value="" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: '방 없음' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: '주방' }));
    expect(onChange).toHaveBeenCalledWith('KITCHEN');
  });
});
