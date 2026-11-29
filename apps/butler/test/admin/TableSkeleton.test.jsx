// 표를 불러오는 동안의 뼈대. 실제 표와 열·높이가 같아야 데이터가 와도 모양이 바뀌지 않는다.
// 실패 조건: 머리글이 실제 글자가 아님(열이 어긋남) · 행 수가 rows 와 다름 · 행에 글자가 섞임 ·
//   스크린 리더에 로딩 안내가 없거나 뼈대 표가 그대로 읽힘 · 마지막 열 정렬(오른쪽)이 실제 표와 다름.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TableSkeleton } from '../../src/admin/components/TableSkeleton/TableSkeleton';

const COLUMNS = [{ label: '이름', width: 'w-16' }, { label: '이메일', width: 'w-48' }, { label: '상태' }, { label: '관리', align: 'right' }];

describe('TableSkeleton', () => {
  it('머리글은 실제 글자로 그리고, 행은 rows 개수만큼 글자 없는 막대로 채운다', () => {
    const { container } = render(<TableSkeleton columns={COLUMNS} rows={7} />);

    for (const { label } of COLUMNS) expect(screen.getByText(label)).toBeInTheDocument();
    const rows = container.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      expect(row.querySelectorAll('td')).toHaveLength(COLUMNS.length);
      expect(row.textContent).toBe(''); // toHaveTextContent('') 는 무엇이든 통과하므로 쓰지 않는다
      expect(row.querySelectorAll('.animate-pulse')).toHaveLength(COLUMNS.length);
    }
  });

  it('rows 를 안 주면 한 쪽 분량(20행)을 그린다', () => {
    const { container } = render(<TableSkeleton columns={COLUMNS} />);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(20);
  });

  it('실제 표와 같은 여백과 정렬을 쓴다: 첫·끝 열 px-5, 가운데 열 px-3, align 이 right 면 오른쪽 정렬', () => {
    const { container } = render(<TableSkeleton columns={COLUMNS} rows={1} />);
    const headers = [...container.querySelectorAll('thead th')];
    expect(headers.map((th) => th.className.match(/px-\d/)[0])).toEqual(['px-5', 'px-3', 'px-3', 'px-5']);
    expect(headers[3]).toHaveClass('text-right');
    expect(headers[0]).not.toHaveClass('text-right');
    const cells = [...container.querySelectorAll('tbody td')];
    expect(cells.map((td) => td.className.match(/px-\d/)[0])).toEqual(['px-5', 'px-3', 'px-3', 'px-5']);
  });

  it('rowHeight 는 모든 칸의 높이가 되고(행 높이가 실제 표와 맞게), 두 줄 칸(lines: 2)은 막대를 두 줄로 쌓는다', () => {
    const columns = [{ label: '호실' }, { label: '요청자', lines: 2 }];
    const { container } = render(<TableSkeleton columns={columns} rows={2} rowHeight={31} />);

    const boxes = [...container.querySelectorAll('tbody td > div')];
    expect(boxes).toHaveLength(4);
    for (const box of boxes) expect(box).toHaveStyle({ height: '31px' });
    const [oneLine, twoLines] = container.querySelectorAll('tbody tr:first-child td');
    expect(oneLine.querySelectorAll('.animate-pulse')).toHaveLength(1);
    expect(twoLines.querySelectorAll('.animate-pulse')).toHaveLength(2);
  });

  it('rowHeight 를 안 주면 글자 한 줄 + 상태 칩이 들어가는 높이(24px)다', () => {
    const { container } = render(<TableSkeleton columns={COLUMNS} rows={1} />);
    for (const box of container.querySelectorAll('tbody td > div')) expect(box).toHaveStyle({ height: '24px' });
  });

  it('스크린 리더에는 "불러오는 중입니다" 한 줄만 읽히고 뼈대 표는 숨긴다', () => {
    const { container } = render(<TableSkeleton columns={COLUMNS} rows={2} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(within(status).getByText('불러오는 중입니다')).toHaveClass('sr-only');
    expect(container.querySelector('table')).toHaveAttribute('aria-hidden', 'true');
  });

  it('label 을 주면 그 문구를 읽어 준다', () => {
    render(<TableSkeleton columns={COLUMNS} rows={1} label="회원을 불러오는 중입니다" />);
    expect(screen.getByText('회원을 불러오는 중입니다')).toHaveClass('sr-only');
  });
});
