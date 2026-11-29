// 뼈대 표가 실제 표와 같은 모양인지. 열 이름·여백·칸 수가 어긋나면 데이터가 올 때 열이 움직여 다시 "타닥"이 된다.
// 화면마다 머리글을 손으로 쓰고 뼈대 열을 따로 적어 두므로, 머리글을 고치고 뼈대를 잊으면 여기서 실패한다.
// 실패 조건: 뼈대 머리글 글자·순서가 실제와 다름 · 머리글 여백·정렬 클래스가 다름 · 한 행의 칸 수가 다름.
import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getAdminUserList: vi.fn(),
  getAdminOwnershipList: vi.fn(),
  getAdminOwnershipVerificationAttemptList: vi.fn(),
  getAdminJobList: vi.fn(),
  getAdminAuditLogList: vi.fn(),
  getTicketList: vi.fn(),
  getAdminDocumentList: vi.fn(),
}));
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { AuditLogPage } from '../../src/admin/pages/AuditLogPage';
import { DocumentListPage } from '../../src/admin/pages/DocumentListPage';
import { JobListPage } from '../../src/admin/pages/JobListPage';
import { OwnershipListPage } from '../../src/admin/pages/OwnershipListPage';
import { TicketListPage } from '../../src/admin/pages/TicketListPage';
import { UserListPage } from '../../src/admin/pages/UserListPage';
import { VerificationAttemptListPage } from '../../src/admin/pages/VerificationAttemptListPage';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const pageOf = (item) => ({ data: [item], meta: { page: 1, size: 20, total: 1, hasNext: false } });
const cursorOf = (item) => ({ data: [item], meta: { nextCursor: null, hasNext: false } });
const NOW = '2026-11-25T05:02:00Z';

const CASES = [
  [
    '회원 목록',
    UserListPage,
    api.getAdminUserList,
    pageOf({ id: 'u1', name: '김집주', email: 'a@butler.test', role: 'LANDLORD', status: 'ACTIVE', createdAt: NOW }),
  ],
  [
    '소유 관계 목록',
    OwnershipListPage,
    api.getAdminOwnershipList,
    pageOf({
      id: 'o1',
      property: { id: 'p1', displayName: '101동 1001호' },
      owner: { id: 'u2', name: '박소유', email: 'o@butler.test' },
      verificationStatus: 'VERIFIED',
      startedAt: '2026-01-01',
      endedAt: null,
      isActive: true,
    }),
  ],
  [
    '인증 시도 목록',
    VerificationAttemptListPage,
    api.getAdminOwnershipVerificationAttemptList,
    cursorOf({
      id: 'a1',
      createdAt: NOW,
      displayName: '101동 1001호',
      requester: { id: 'u1', name: '김집주', email: 'a@butler.test' },
      status: 'FAILED',
      reasonCode: null,
      ledgerKind: null,
      ownerCount: 1,
      finishedAt: NOW,
    }),
  ],
  ['작업 목록', JobListPage, api.getAdminJobList, cursorOf({ id: 'j1', type: 'JUSO_SYNC', status: 'FAILED', attempts: 1, error: null, createdAt: NOW })],
  [
    '감사 로그',
    AuditLogPage,
    api.getAdminAuditLogList,
    cursorOf({ id: 'l1', createdAt: NOW, action: 'USER_SUSPEND', resourceType: 'USER', resourceId: '123456789abc', actorType: 'ADMIN', actorId: 'abcdefghijkl', summary: null }),
  ],
  [
    '유지보수 목록',
    TicketListPage,
    api.getTicketList,
    pageOf({
      id: 't1',
      property: { id: 'p1', displayName: '101동 1001호' },
      category: 'REPAIR',
      room: 'KITCHEN',
      title: '싱크대 누수',
      status: 'OPEN',
      requester: { id: 'u2', name: '이세입', role: 'TENANT' },
      createdAt: NOW,
    }),
  ],
  [
    '문서 목록',
    DocumentListPage,
    api.getAdminDocumentList,
    pageOf({
      id: 'd1',
      documentType: 'CONTRACT_DOCUMENT',
      fileName: '계약서.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1000,
      resourceType: 'CONTRACT',
      resourceId: 'c1',
      property: { id: 'p1', displayName: '101동 1001호' },
      link: { type: 'CONTRACT', id: 'c1' },
      uploader: { id: 'u1', name: '김임대', email: 'k@butler.test', role: 'LANDLORD' },
      createdAt: NOW,
    }),
  ],
];

const classesOf = (element) => element.className.split(/\s+/).filter(Boolean).sort();

beforeEach(() => {
  vi.resetAllMocks();
});

describe.each(CASES)('%s', (_name, Page, listMock, response) => {
  it('뼈대 표와 실제 표의 머리글(글자·순서·여백·정렬)과 한 행의 칸 수가 같다', async () => {
    const pending = deferred();
    listMock.mockReturnValue(pending.promise);
    render(
      <MemoryRouter initialEntries={['/page']}>
        <Routes>
          <Route path="/page" element={<Page onNavigate={vi.fn()} onUnauthorized={vi.fn()} currentUser={{ id: 'admin-1' }} />} />
        </Routes>
      </MemoryRouter>,
    );
    const skeleton = screen.getByRole('status');
    const skeletonHeads = [...skeleton.querySelectorAll('thead th')];
    const skeletonCells = skeleton.querySelector('tbody tr').querySelectorAll('td').length;
    expect(skeletonHeads.length).toBeGreaterThan(0);

    await act(async () => pending.resolve(response));

    // 뼈대 표는 aria-hidden 이라 columnheader 로는 실제 표만 잡힌다.
    const realHeads = await screen.findAllByRole('columnheader');
    expect(realHeads.map((head) => head.textContent)).toEqual(skeletonHeads.map((head) => head.textContent));
    expect(realHeads.map(classesOf)).toEqual(skeletonHeads.map(classesOf));
    const [, firstRow] = screen.getAllByRole('row'); // 0번째는 머리글 줄
    expect(within(firstRow).getAllByRole('cell')).toHaveLength(skeletonCells);
  });
});

// 양성 대조: 위 비교는 실제로 어긋남을 잡아낸다(비교가 항상 통과하는 식이 아니다).
describe('검사 자체 확인', () => {
  it('머리글 클래스가 다르면 classesOf 비교가 달라진다', () => {
    const a = document.createElement('th');
    a.className = 'px-5 py-2 font-medium';
    const b = document.createElement('th');
    b.className = 'px-3 py-2 font-medium';
    const c = document.createElement('th');
    c.className = 'font-medium py-2 px-5';
    expect(classesOf(a)).not.toEqual(classesOf(b));
    expect(classesOf(a)).toEqual(classesOf(c)); // 순서만 다른 것은 같다
  });
});
