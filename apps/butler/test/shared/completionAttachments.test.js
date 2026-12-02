import { describe, expect, it } from 'vitest';
import { MAX_COMPLETION_ATTACHMENTS, remainingCount, splitCompletionAttachments } from '../../src/shared/completionAttachments';

describe('completionAttachments', () => {
  it('영수증과 사진·동영상으로 나눈다', () => {
    const list = [{ id: 'a', documentType: 'PHOTO' }, { id: 'b', documentType: 'RECEIPT' }, { id: 'c', documentType: 'OTHER' }];
    const { receipts, media } = splitCompletionAttachments(list);
    expect(receipts.map((x) => x.id)).toEqual(['b']);
    expect(media.map((x) => x.id)).toEqual(['a', 'c']);
    expect(splitCompletionAttachments()).toEqual({ receipts: [], media: [] });
  });

  it('남은 자리는 합쳐서 10개 기준', () => {
    expect(MAX_COMPLETION_ATTACHMENTS).toBe(10);
    expect(remainingCount(3)).toBe(7);
    expect(remainingCount(10)).toBe(0);
    expect(remainingCount(12)).toBe(0);
  });
});
