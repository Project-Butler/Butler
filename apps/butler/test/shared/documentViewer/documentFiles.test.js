import { describe, expect, it } from 'vitest';
import { isAuditedDocument } from '../../../src/shared/documentViewer/documentFiles';

describe('isAuditedDocument (#465, 서버 isAuditedDownload 와 같은 기준)', () => {
  it('계약서 · 등기부는 붙은 곳과 관계없이 감사 대상', () => {
    expect(isAuditedDocument({ documentType: 'CONTRACT_DOCUMENT', resourceType: null })).toBe(true);
    expect(isAuditedDocument({ documentType: 'REGISTRY_CERTIFICATE' }, { resourceType: 'MANAGEMENT_LOG' })).toBe(true);
  });

  it('소유 관계 · 계약에 붙은 파일은 종류와 관계없이 감사 대상', () => {
    expect(isAuditedDocument({ documentType: 'PHOTO', resourceType: 'OWNERSHIP' })).toBe(true);
    expect(isAuditedDocument({ documentType: 'OTHER', resourceType: 'CONTRACT' })).toBe(true);
  });

  it('하우스 로그 · 유지보수 사진 · 영수증, 아직 붙지 않은 파일은 감사 대상이 아니다', () => {
    expect(isAuditedDocument({ documentType: 'PHOTO' }, { resourceType: 'MANAGEMENT_LOG' })).toBe(false);
    expect(isAuditedDocument({ documentType: 'RECEIPT' }, { resourceType: 'MANAGEMENT_LOG' })).toBe(false);
    expect(isAuditedDocument({ documentType: 'PHOTO' }, { resourceType: 'TICKET' })).toBe(false);
    expect(isAuditedDocument({ documentType: 'PHOTO', resourceType: null })).toBe(false);
  });

  it('문서에 붙은 곳이 있으면 화면이 알려 준 값보다 그것을 쓴다', () => {
    expect(isAuditedDocument({ documentType: 'PHOTO', resourceType: 'CONTRACT' }, { resourceType: 'TICKET' })).toBe(true);
  });

  it('종류나 붙은 곳을 모르면 감사 대상으로 본다', () => {
    expect(isAuditedDocument({ mimeType: 'image/jpeg' }, { resourceType: 'TICKET' })).toBe(true);
    expect(isAuditedDocument({ documentType: 'PHOTO' })).toBe(true);
    expect(isAuditedDocument(null)).toBe(true);
  });
});
