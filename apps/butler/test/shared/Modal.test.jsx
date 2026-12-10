import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Shield } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '../../src/shared/Modal/Modal';

const renderModal = (onClose = vi.fn()) => {
  render(
    <Modal title="권리자 인증" subtitle="도봉힐하우스 바동 102호" icon={Shield} onClose={onClose} footer={<button type="button">인증 시작</button>}>
      <p>본문</p>
    </Modal>,
  );
  return onClose;
};

describe('Modal (가운데 팝업)', () => {
  it('제목으로 이름 붙은 dialog를 열고 패널에 포커스를 옮긴다', () => {
    renderModal();
    const dialog = screen.getByRole('dialog', { name: '권리자 인증' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    expect(screen.getByText('도봉힐하우스 바동 102호')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '인증 시작' })).toBeInTheDocument();
  });

  it('Esc·닫기 버튼으로 onClose를 부른다', async () => {
    const onClose = renderModal();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('바깥(어두운 바탕)을 누르면 닫히고, 패널 안을 누르면 닫히지 않는다', async () => {
    const onClose = renderModal();
    await userEvent.click(screen.getByText('본문'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('dialog').parentElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(['default', 'form'])('%s 모양도 화면 틀(space-y) 안이 아니라 body 에 바로 그려 덮개에 위 여백이 붙지 않는다', (variant) => {
    const { container } = render(
      <div className="space-y-5">
        <p>목록</p>
        <Modal title="부동산 등록" variant={variant} onClose={vi.fn()}>
          <p>본문</p>
        </Modal>
      </div>,
    );
    const overlay = screen.getByRole('dialog').parentElement;
    expect(overlay.parentElement).toBe(document.body);
    expect(container.contains(overlay)).toBe(false);
  });

  it('열려 있는 동안 뒤 화면 스크롤을 잠그고, 겹친 팝업을 모두 닫으면 원래대로 돌린다', () => {
    const root = document.documentElement;
    const { rerender, unmount } = render(
      <Modal title="첫 팝업" onClose={vi.fn()}>
        <p>본문</p>
      </Modal>,
    );
    expect(root.style.overflow).toBe('hidden');
    rerender(
      <>
        <Modal title="첫 팝업" onClose={vi.fn()}>
          <p>본문</p>
        </Modal>
        <Modal title="둘째 팝업" onClose={vi.fn()}>
          <p>본문</p>
        </Modal>
      </>,
    );
    rerender(
      <Modal title="첫 팝업" onClose={vi.fn()}>
        <p>본문</p>
      </Modal>,
    );
    expect(root.style.overflow).toBe('hidden');
    unmount();
    expect(root.style.overflow).toBe('');
  });

  it('겹친 팝업에서 Esc 는 맨 위 팝업만 닫는다', async () => {
    const closeBottom = vi.fn();
    const closeTop = vi.fn();
    render(
      <>
        <Modal title="아래 팝업" onClose={closeBottom}>
          <p>아래</p>
        </Modal>
        <Modal title="위 팝업" variant="form" onClose={closeTop}>
          <p>위</p>
        </Modal>
      </>,
    );
    await userEvent.keyboard('{Escape}');
    expect(closeTop).toHaveBeenCalledTimes(1);
    expect(closeBottom).not.toHaveBeenCalled();
  });

  it('패널 안에서 누르고 바깥(덮개)에서 떼면 닫히지 않는다', async () => {
    const onClose = renderModal();
    const overlay = screen.getByRole('dialog').parentElement;
    await userEvent.pointer([{ keys: '[MouseLeft>]', target: screen.getByText('본문') }, { keys: '[/MouseLeft]', target: overlay }]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Tab 은 패널 안에서만 돌고, 닫으면 열기 전 포커스로 돌아간다', async () => {
    const Harness = ({ open }) => (
      <>
        <button type="button">여는 버튼</button>
        {open && (
          <Modal title="권리자 인증" onClose={vi.fn()} footer={<button type="button">인증 시작</button>}>
            <p>본문</p>
          </Modal>
        )}
      </>
    );
    const { rerender } = render(<Harness open={false} />);
    screen.getByRole('button', { name: '여는 버튼' }).focus();
    rerender(<Harness open />);
    const close = screen.getByRole('button', { name: '닫기' });
    const start = screen.getByRole('button', { name: '인증 시작' });
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.tab();
    expect(start).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(start).toHaveFocus();
    rerender(<Harness open={false} />);
    expect(screen.getByRole('button', { name: '여는 버튼' })).toHaveFocus();
  });

  describe("variant='dialog' (작은 확인 창, #456)", () => {
    const Dialog = ({ onClose, onSubmit, closeDisabled = false }) => (
      <Modal variant="dialog" as="form" labelledBy="t" onSubmit={onSubmit} onClose={onClose} closeDisabled={closeDisabled}>
        <h2 id="t">사유 입력</h2>
        <textarea aria-label="사유" />
        <button type="submit">확인</button>
      </Modal>
    );

    it('머리 줄 없이 children 을 form 패널에 그리고 body 에 붙인다', () => {
      render(<Dialog onClose={vi.fn()} onSubmit={(event) => event.preventDefault()} />);
      const dialog = screen.getByRole('dialog', { name: '사유 입력' });
      expect(dialog.tagName).toBe('FORM');
      expect(dialog.parentElement.parentElement).toBe(document.body);
      expect(dialog.className).toContain('max-w-md');
      expect(dialog.className).not.toContain('shadow');
      expect(screen.queryByRole('button', { name: '닫기' })).not.toBeInTheDocument();
      expect(dialog).toHaveFocus();
    });

    it('as=form 이면 제출을 onSubmit 으로 넘긴다', async () => {
      const onSubmit = vi.fn((event) => event.preventDefault());
      render(<Dialog onClose={vi.fn()} onSubmit={onSubmit} />);
      await userEvent.click(screen.getByRole('button', { name: '확인' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('closeDisabled 이면 Esc · 바깥 클릭으로 닫지 않는다', async () => {
      const onClose = vi.fn();
      const { rerender } = render(<Dialog onClose={onClose} onSubmit={vi.fn()} closeDisabled />);
      await userEvent.keyboard('{Escape}');
      await userEvent.click(screen.getByRole('dialog').parentElement);
      expect(onClose).not.toHaveBeenCalled();
      rerender(<Dialog onClose={onClose} onSubmit={vi.fn()} />);
      await userEvent.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
