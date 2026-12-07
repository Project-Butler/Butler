import { Badge } from '@butler/ui';
import { ROLE_LABEL, USER_STATUS_DOT, USER_STATUS_LABEL, USER_STATUS_TONE } from '../../constants/labels';
import { formatDate } from '../../utils/formatDate';
import { StatusText } from '../StatusText/StatusText';
import { FLAT_TBODY_CLASS, FLAT_TD_CLASS, flatThClass, TableSkeleton } from '../TableSkeleton/TableSkeleton';

// 아래 표와 같은 열. 불러오는 동안 이 뼈대를 보여 줘서 데이터가 와도 열 위치·행 높이가 바뀌지 않게 한다. 머리글을 바꾸면 여기도 같이 바꾼다.
const USER_COLUMNS = [
  { label: '이름', width: 'w-16' },
  { label: '이메일', width: 'w-48' },
  { label: '역할', width: 'w-12' },
  { label: '상태', width: 'w-10' },
  { label: '가입일', width: 'w-20' },
];
const LAST = USER_COLUMNS.length - 1;

// flat: 회원 목록의 흰 표(design.md §8-4, 상태는 점 + 글자). 대시보드 카드 안 표는 지금 모양(flat 아님) 그대로.
// 흰 표 행은 글자 한 줄(21px)이 가장 큰 칸이다.
export const UserTableSkeleton = ({ rows, flat = false }) => (
  <TableSkeleton flat={flat} columns={USER_COLUMNS} rows={rows} rowHeight={flat ? 21 : undefined} />
);

const rowProps = (user, onSelect) => ({
  tabIndex: 0,
  onClick: () => onSelect(user),
  onKeyDown: (event) => {
    if (event.key === 'Enter') onSelect(user);
  },
});

// 회원 표. 대시보드 "최근 가입 회원"과 회원 목록이 같이 쓴다. 행을 누르면 onSelect(user).
export const UserTable = ({ users, onSelect, flat = false }) =>
  flat ? (
    <table className="w-full border-separate border-spacing-0 text-body">
      <thead>
        <tr className="text-left">
          {USER_COLUMNS.map((column, index) => (
            <th key={column.label} className={flatThClass(index, LAST, column.align)}>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className={FLAT_TBODY_CLASS}>
        {users.map((user) => (
          <tr key={user.id} {...rowProps(user, onSelect)} className="cursor-pointer hover:bg-surface-2 focus:bg-surface-2 focus:outline-none">
            <td className={`${FLAT_TD_CLASS} font-semibold text-ink`}>{user.name}</td>
            <td className={`${FLAT_TD_CLASS} text-ink-2`}>{user.email}</td>
            <td className={`${FLAT_TD_CLASS} text-ink-2`}>{ROLE_LABEL[user.role] ?? user.role}</td>
            <td className={FLAT_TD_CLASS}>
              <StatusText dot={USER_STATUS_DOT[user.status]}>{USER_STATUS_LABEL[user.status] ?? user.status}</StatusText>
            </td>
            <td className={`${FLAT_TD_CLASS} font-num text-ink-3`}>{formatDate(user.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <table className="w-full text-body">
      <thead>
        <tr className="border-y border-line text-left text-chip text-ink-3">
          <th className="px-5 py-2 font-medium">이름</th>
          <th className="px-3 py-2 font-medium">이메일</th>
          <th className="px-3 py-2 font-medium">역할</th>
          <th className="px-3 py-2 font-medium">상태</th>
          <th className="px-5 py-2 font-medium">가입일</th>
        </tr>
      </thead>
      <tbody>
        {users.map((user) => (
          <tr
            key={user.id}
            {...rowProps(user, onSelect)}
            className="cursor-pointer border-b border-line last:border-b-0 hover:bg-surface-2 focus:bg-surface-2 focus:outline-none"
          >
            <td className="px-5 py-3 font-medium text-ink">{user.name}</td>
            <td className="px-3 py-3 text-ink-2">{user.email}</td>
            <td className="px-3 py-3 text-ink-2">{ROLE_LABEL[user.role] ?? user.role}</td>
            <td className="px-3 py-3">
              <Badge tone={USER_STATUS_TONE[user.status]}>{USER_STATUS_LABEL[user.status] ?? user.status}</Badge>
            </td>
            <td className="px-5 py-3 font-num text-chip text-ink-2">{formatDate(user.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
