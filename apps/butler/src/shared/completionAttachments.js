// 완료 기록(하우스 로그) 첨부 구분: 사진·동영상과 영수증은 합쳐서 한 기록에 10개까지.
export const MAX_COMPLETION_ATTACHMENTS = 10;

const RECEIPT_TYPE = 'RECEIPT';

// 첨부 목록을 영수증(documentType RECEIPT)과 사진·동영상으로 나눈다.
export const splitCompletionAttachments = (attachments = []) => {
  const receipts = [];
  const media = [];
  for (const attachment of attachments ?? []) (attachment.documentType === RECEIPT_TYPE ? receipts : media).push(attachment);
  return { receipts, media };
};

// 한쪽 목록이 otherCount개일 때 이쪽에 더 붙일 수 있는 최대 개수(합쳐서 10개).
export const remainingCount = (otherCount) => Math.max(MAX_COMPLETION_ATTACHMENTS - otherCount, 0);
