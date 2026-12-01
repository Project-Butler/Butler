// 임대인 웹 설정 화면 (#324, docs/design/design.md §8-2). 회색 카드 2×2 + 그림 카드 선택, 아이콘 칸 없음, 저장 문구는 버튼 왼쪽.
// 저장소 동작(값 읽기·쓰기·깨진 값)은 utils/displaySettings.test.js 에서 본다. 여기는 화면이 그 동작을 그대로 쓰는지와 모양 규칙을 본다.
// 실패 조건: 설정 순서·이름이 바뀜 · 카드에 테두리·초록 아이콘 칸이 남음 · 선택지에 그림이 없음 · 고른 칸 표시(초록 테두리 + 체크)가 엇갈림
//           · 저장 문구가 버튼 왼쪽에 없음 · 미리 적용·저장·기본값·떠나면 되돌리기가 깨짐.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useApplyDisplaySettings } from '../../../../src/landlord/web/hooks/useDisplaySettings';
import { SettingsPage } from '../../../../src/landlord/web/pages/SettingsPage';
import { DEFAULT_SETTINGS, previewSettings, saveSettings } from '../../../../src/landlord/web/utils/displaySettings';

const STORAGE_KEY = 'butler.landlord.display';
const GROUPS = [
  ['테마', ['시스템', '라이트', '다크']],
  ['밀도', ['기본', '컴팩트']],
  ['사이드바', ['펼침', '아이콘만', '자동 접힘']],
  ['글자 크기', ['작게', '기본', '크게', '아주 크게']],
];

// 앱에서는 LandlordWebRoutes 가 맨 위에서 설정을 <html>에 붙인다. 같은 구성으로 띄운다.
const Applier = () => {
  useApplyDisplaySettings();
  return null;
};

const renderPage = () => {
  render(<Applier />);
  return render(<SettingsPage />);
};

const group = (title) => screen.getByRole('group', { name: title });
const option = (title, label) => within(group(title)).getByRole('button', { name: label });
const pressedIn = (title) => within(group(title)).getByRole('button', { pressed: true });

// 저장소가 모듈 안에 값을 들고 있어서(모듈을 다시 불러오면 React 가 둘이 된다), 저장 API 로 값을 맞춘다.
const saveAs = (settings) => {
  previewSettings(settings);
  saveSettings();
};

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  saveAs(DEFAULT_SETTINGS);
  window.localStorage.clear();
});

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-density');
  document.documentElement.style.removeProperty('--font-scale');
});

describe('설정 화면: 배치', () => {
  it('설정 4개가 카드 제목(h2)으로 테마 → 밀도 → 사이드바 → 글자 크기 순서다', () => {
    renderPage();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(GROUPS.map(([title]) => title));
  });

  it('카드는 테두리 없는 회색 카드(rounded-card bg-surface-2)이고 넓은 화면에서 2열 격자에 함께 놓인다', () => {
    renderPage();
    const cards = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.closest('.rounded-card'));
    expect(cards).toHaveLength(4);
    cards.forEach((card) => {
      expect(card, '회색 카드 안에 제목이 없다').not.toBeNull();
      expect(card).toHaveClass('bg-surface-2');
      expect(card.className, '카드에 테두리가 있다').not.toMatch(/(^|\s)border(\s|$|-)/);
    });
    const grid = cards[0].parentElement;
    expect(cards.every((card) => card.parentElement === grid), '카드 4개가 한 격자에 있지 않다').toBe(true);
    expect(grid).toHaveClass('grid', 'xl:grid-cols-2');
  });

  it('설정 이름 옆 초록 아이콘 칸이 없다', () => {
    const { container } = renderPage();
    expect(container.querySelector('.bg-accent-soft')).toBeNull();
  });
});

describe('설정 화면: 그림 카드 선택', () => {
  it.each(GROUPS)('%s: 선택지마다 그림(미리보기) + 이름이 있는 버튼이다', (title, labels) => {
    renderPage();
    const buttons = within(group(title)).getAllByRole('button');
    expect(buttons).toEqual(labels.map((label) => option(title, label)));
    buttons.forEach((button) => {
      const art = button.querySelector('img, svg');
      expect(art, `${title} ${button.textContent} 에 그림이 없다`).not.toBeNull();
      expect(art).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('저장된 값의 칸만 눌린 상태이고, 초록 테두리와 체크는 그 칸에만 있다', () => {
    saveAs({ theme: 'dark', density: 'default', sidebar: 'auto', fontSize: 'large' });
    renderPage();
    expect(pressedIn('테마')).toHaveAccessibleName('다크');
    expect(pressedIn('밀도')).toHaveAccessibleName('기본');
    expect(pressedIn('사이드바')).toHaveAccessibleName('자동 접힘');
    expect(pressedIn('글자 크기')).toHaveAccessibleName('크게');

    GROUPS.forEach(([title]) => {
      within(group(title))
        .getAllByRole('button')
        .forEach((button) => {
          const isPressed = button.getAttribute('aria-pressed') === 'true';
          expect(Boolean(button.querySelector('.border-accent')), `${title} ${button.textContent} 초록 테두리`).toBe(isPressed);
          expect(Boolean(button.querySelector('.lucide-check')), `${title} ${button.textContent} 체크`).toBe(isPressed);
        });
    });
  });
});

describe('설정 화면: 미리 적용 · 저장', () => {
  it('고르면 바로 적용되고, [저장] 왼쪽 문구가 "저장하지 않은 변경이 있어요"로 바뀌며 [저장]이 켜진다(저장은 아직 안 됨)', async () => {
    const user = userEvent.setup();
    renderPage();
    const save = screen.getByRole('button', { name: '저장' });
    const status = screen.getByRole('status');
    expect(status.textContent, '고르기 전에는 문구가 없다').toBe('');
    expect(save).toBeDisabled();

    await user.click(option('테마', '다크'));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(pressedIn('테마')).toHaveAccessibleName('다크');
    expect(status).toHaveTextContent('저장하지 않은 변경이 있어요');
    expect(save).toBeEnabled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    // 버튼 왼쪽: [기본값으로]·[저장]과 같은 줄(버튼 묶음) 안에서 앞
    const reset = screen.getByRole('button', { name: '기본값으로' });
    expect(save.parentElement.contains(status), '문구가 버튼 줄 밖에 있다').toBe(true);
    expect(status.compareDocumentPosition(reset) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // 컴팩트(rem 이 작아짐) + 아주 크게(글자만 커짐)에서 고정 폭 칸에 문구가 두 줄로 꺾이고 점이 떨어졌다(#324 확인 중 발견).
  it('저장 상태 문구는 줄바꿈하지 않고, 문구가 없을 때도 가장 긴 문구만큼 자리를 잡는다(rem 고정 폭이 아님)', async () => {
    const user = userEvent.setup();
    renderPage();
    const status = screen.getByRole('status');
    const box = status.closest('.whitespace-nowrap');
    expect(box, '문구가 줄바꿈될 수 있다').not.toBeNull();
    expect(box.className, '자리를 rem 고정 폭으로 잡는다(글자 크기와 따로 논다)').not.toMatch(/(^|\s)w-\d/);
    const placeholder = within(box).getByText('저장하지 않은 변경이 있어요', { ignore: '[role=status] *' });
    expect(placeholder.closest('[aria-hidden="true"]'), '자리표시가 스크린 리더에 읽힌다').not.toBeNull();
    expect(placeholder.closest('.invisible'), '자리표시가 보인다').not.toBeNull();

    await user.click(option('밀도', '컴팩트'));
    expect(status).toHaveTextContent('저장하지 않은 변경이 있어요');
    expect(status.closest('.whitespace-nowrap')).toBe(box);
  });

  it('[저장]하면 이 기기에 남고 문구가 "저장했어요"로 바뀌며 [저장]이 꺼진다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(option('밀도', '컴팩트'));
    await user.click(screen.getByRole('button', { name: '저장' }));

    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual({ ...DEFAULT_SETTINGS, density: 'compact' });
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(screen.getByRole('status')).toHaveTextContent('저장했어요');
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled();
  });

  it('[기본값으로]는 기본값을 미리 적용만 하고 저장하지 않는다', async () => {
    const custom = { theme: 'dark', density: 'compact', sidebar: 'collapsed', fontSize: 'xlarge' };
    saveAs(custom);
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '기본값으로' }));

    expect(pressedIn('테마')).toHaveAccessibleName('시스템');
    expect(pressedIn('밀도')).toHaveAccessibleName('기본');
    expect(pressedIn('사이드바')).toHaveAccessibleName('펼침');
    expect(pressedIn('글자 크기')).toHaveAccessibleName('기본');
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(custom);
    expect(screen.getByRole('status')).toHaveTextContent('저장하지 않은 변경이 있어요');
  });

  it('저장하지 않고 화면을 떠나면 저장된 값으로 돌아간다', async () => {
    const user = userEvent.setup();
    render(<Applier />);
    const { unmount } = render(<SettingsPage />);
    await user.click(option('글자 크기', '아주 크게'));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.25');

    unmount();

    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
