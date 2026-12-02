// 완료 처리 팝업(G5·3단계): 완료한 날·하우스 로그 제목·완료 사진/영상·영수증, 합쳐서 10개.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getUploadRules: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
}));

// 업로드 훅은 받은 옵션만 확인하고, 올라간 목록은 테스트가 정한다.
const uploadState = { media: [], receipts: [] };
const hookCalls = [];
vi.mock('../../../../src/shared/upload/useAttachmentUploads', () => ({
  useAttachmentUploads: (_initial, options) => {
    hookCalls.push(options);
    const key = options.documentType === 'RECEIPT' ? 'receipts' : 'media';
    const items = uploadState[key].map((id) => ({ key: id, documentId: id, fileName: `${id}.jpg`, sizeBytes: 10, status: 'done', progress: 1 }));
    return {
      items,
      addFiles: vi.fn(),
      remove: vi.fn(),
      notice: null,
      storageUnavailable: false,
      isUploading: false,
      hasFailed: false,
      documentIds: uploadState[key],
      maxCount: options.maxCount,
      rules: undefined,
      kinds: undefined,
    };
  },
}));

import { TicketCompleteModal } from '../../../../src/landlord/web/components/TicketCompleteModal/TicketCompleteModal';
import { todayDateInputValue } from '../../../../src/shared/ticketDates';

const TICKET = { id: 't1', category: 'REPAIR', room: 'KITCHEN', title: '싱크대 아래 물이 새요', property: { displayName: '101동 1203호' } };

const renderModal = (onSubmit = vi.fn().mockResolvedValue({ data: {} })) => {
  render(<TicketCompleteModal ticket={TICKET} onSubmit={onSubmit} onClose={vi.fn()} />);
  return onSubmit;
};

beforeEach(() => {
  uploadState.media = [];
  uploadState.receipts = [];
  hookCalls.length = 0;
});

describe('TicketCompleteModal', () => {
  it('완료한 날 기본은 오늘, 제목은 자동 제목 + "자동 제목" 표시', () => {
    renderModal();
    expect(screen.getByLabelText('완료한 날')).toHaveValue(todayDateInputValue());
    expect(screen.getByLabelText('하우스 로그 제목')).toHaveValue('주방 수리 완료');
    expect(screen.getByText('자동 제목')).toBeInTheDocument();
  });

  it('고치지 않으면 logTitle 없이 보내고 완료한 날은 보낸다', async () => {
    const onSubmit = renderModal();
    await userEvent.click(screen.getByRole('button', { name: '완료 처리' }));
    expect(onSubmit).toHaveBeenCalledWith({ status: 'DONE', completedOn: todayDateInputValue() });
  });

  it('제목·날짜를 고치면 그대로 보내고 "자동 제목" 표시가 사라진다', async () => {
    const onSubmit = renderModal();
    const title = screen.getByLabelText('하우스 로그 제목');
    await userEvent.clear(title);
    await userEvent.type(title, '싱크대 배관 패킹 교체');
    expect(screen.queryByText('자동 제목')).not.toBeInTheDocument();
    const date = screen.getByLabelText('완료한 날');
    await userEvent.clear(date);
    await userEvent.type(date, '2026-11-20');
    await userEvent.click(screen.getByRole('button', { name: '완료 처리' }));
    expect(onSubmit).toHaveBeenCalledWith({ status: 'DONE', completedOn: '2026-11-20', logTitle: '싱크대 배관 패킹 교체' });
  });

  it('칸 순서: 완료한 날 → 제목 → 처리 내용 → 비용 → 완료 사진·영상 → 영수증', () => {
    renderModal();
    const text = document.body.textContent;
    const order = ['완료한 날', '하우스 로그 제목', '처리 내용', '비용', '완료 사진·영상', '영수증 (선택)'].map((label) => text.indexOf(label));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen.getByText('영수증은 나만 봐요.')).toBeInTheDocument();
  });

  it('영수증 업로드는 documentType RECEIPT, 합쳐서 10개: 사진 7개면 영수증은 3개까지', () => {
    uploadState.media = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];
    renderModal();
    const receiptCall = hookCalls.filter((options) => options.documentType === 'RECEIPT').at(-1);
    const mediaCall = hookCalls.filter((options) => options.documentType !== 'RECEIPT').at(-1);
    expect(receiptCall).toMatchObject({ documentType: 'RECEIPT', maxCount: 3 });
    expect(mediaCall).toMatchObject({ resourceType: 'MANAGEMENT_LOG', maxCount: 10 });
  });

  it('올린 사진·영상·영수증 문서 id를 합쳐 보내고 미리보기에 개수가 나온다', async () => {
    uploadState.media = ['m1', 'm2'];
    uploadState.receipts = ['r1'];
    const onSubmit = renderModal();
    expect(screen.getByText(/사진·영상 2/)).toBeInTheDocument();
    expect(screen.getByText(/영수증 1/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '완료 처리' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ completionDocumentIds: ['m1', 'm2', 'r1'] }));
  });
});
