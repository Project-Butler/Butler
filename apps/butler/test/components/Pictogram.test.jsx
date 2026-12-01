// #311 수리 종류 픽토그램과 단지 건물 그림 (docs/design/design.md §3-3, §7-10).
// 실패 조건: 종류마다 다른 그림이 아님, 모르는 종류에서 깨짐, 단지 색이 목록 순서(index % 4)대로 돌지 않음.
import { render } from '@testing-library/react';
import { BuildingArt, getBuildingTone, TicketPictogram } from '@butler/ui';
import { describe, expect, it } from 'vitest';

const srcOf = (container) => container.querySelector('img').getAttribute('src');

describe('TicketPictogram', () => {
  it.each([
    ['INSPECTION', 'picto-inspection'],
    ['REPAIR', 'picto-repair'],
    ['OTHER', 'picto-other'],
  ])('분류 %s 는 %s 그림', (category, file) => {
    const { container } = render(<TicketPictogram category={category} />);
    expect(srcOf(container)).toMatch(new RegExp(file));
  });

  it('완료(done)면 분류와 상관없이 완료 그림', () => {
    const { container } = render(<TicketPictogram category="REPAIR" done />);
    expect(srcOf(container)).toMatch(/picto-done/);
  });

  it('모르는 분류는 기타 그림', () => {
    const { container } = render(<TicketPictogram category="SOMETHING_NEW" />);
    expect(srcOf(container)).toMatch(/picto-other/);
  });

  it('장식 그림이라 읽지 않는다(글자로 분류를 함께 쓴다). 기본 크기 40', () => {
    const { container } = render(<TicketPictogram category="REPAIR" />);
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    expect(img).toHaveAttribute('width', '40');
  });
});

describe('단지 건물 그림', () => {
  it('목록 순서대로 빨강 → 초록 → 파랑 → 노랑을 돌려 쓴다', () => {
    expect([0, 1, 2, 3, 4, 5].map(getBuildingTone)).toEqual(['red', 'green', 'blue', 'yellow', 'red', 'green']);
  });

  it('순서를 모르면(음수·없음) 빨강', () => {
    expect(getBuildingTone(-1)).toBe('red');
    expect(getBuildingTone(undefined)).toBe('red');
  });

  it('BuildingArt 는 index 에 맞는 색 그림을 그린다', () => {
    const { container } = render(<BuildingArt index={2} size={28} />);
    expect(srcOf(container)).toMatch(/building-blue/);
    expect(container.querySelector('img')).toHaveAttribute('width', '28');
  });
});
