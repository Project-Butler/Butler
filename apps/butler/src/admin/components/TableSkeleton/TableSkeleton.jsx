import { Skeleton, SkeletonStatus } from '@butler/ui';

// 표를 불러오는 동안 보여 주는 뼈대. 머리글은 데이터가 필요 없어 실제 글자로 그리고, 행만 막대로 채워 열 위치·높이가 실제 표와 같게 한다.
// columns: [{ label, width, align, lines }]. label은 실제 표 머리글과 같은 글자, width는 막대 너비 클래스(기본 w-2/3),
//   align이 'right'면 오른쪽에 붙이고(실제 표의 '관리' 열처럼), lines가 2면 두 줄 칸(이름 + 이메일)처럼 막대를 두 줄로 쌓는다.
// rows는 실제로 요청하는 쪽 크기(PAGE_SIZE)와 같게 준다. 그래야 데이터가 와도 표 높이가 바뀌지 않는다.
// rowHeight는 실제 행에서 가장 큰 칸의 높이(px)다. 글자 한 줄(text-body 21px) + 상태 칩(약 24px)이 기본이고,
//   두 줄 칸이 있는 표는 그만큼(chip 두 줄 31px, 본문+chip 37px) 키운다.
// 여백은 실제 표(UserTable 등)와 같다: 첫·끝 열 px-5, 가운데 열 px-3, 머리글 py-2, 행 py-3.
const cellPadding = (index, last) => (index === 0 || index === last ? 'px-5' : 'px-3');

// 새 디자인 표(flat, design.md §8-4): 머리 행 surface-2(양끝 모서리 둥글게), 줄 사이 line, 칸 여백 12/16, 줄바꿈 없음.
// 실제 표(유지보수·문서 목록)와 같은 클래스를 쓰도록 여기서 내보낸다.
export const flatThClass = (index, last, align) =>
  `whitespace-nowrap bg-surface-2 px-4 py-3 text-label font-semibold text-ink-2${index === 0 ? ' rounded-l-input' : ''}${
    index === last ? ' rounded-r-input' : ''
  }${align === 'right' ? ' text-right' : ''}`;
export const FLAT_TD_CLASS = 'whitespace-nowrap border-t border-line px-4 py-3';
export const FLAT_TBODY_CLASS = '[&>tr:first-child>td]:border-t-0';

export const TableSkeleton = ({ columns, rows = 20, rowHeight = 24, label, flat = false }) => {
  const last = columns.length - 1;
  return (
    <SkeletonStatus label={label}>
      <table aria-hidden="true" className={`w-full text-body${flat ? ' border-separate border-spacing-0' : ''}`}>
        <thead>
          <tr className={flat ? 'text-left' : 'border-y border-line text-left text-chip text-ink-3'}>
            {columns.map((column, index) => (
              <th
                key={column.label}
                className={
                  flat ? flatThClass(index, last, column.align) : `${cellPadding(index, last)} py-2 font-medium${column.align === 'right' ? ' text-right' : ''}`
                }
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={flat ? FLAT_TBODY_CLASS : undefined}>
          {Array.from({ length: rows }, (_, rowIndex) => (
            <tr key={rowIndex} className={flat ? undefined : 'border-b border-line last:border-b-0'}>
              {columns.map((column, index) => (
                <td key={column.label} className={flat ? FLAT_TD_CLASS : `${cellPadding(index, last)} py-3`}>
                  <div
                    style={{ height: rowHeight }}
                    className={`flex flex-col justify-center gap-1.5${column.align === 'right' ? ' items-end' : ''}`}
                  >
                    <Skeleton className={`h-3.5 ${column.width ?? 'w-2/3'}`} />
                    {column.lines === 2 && <Skeleton className="h-3 w-1/2" />}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </SkeletonStatus>
  );
};
