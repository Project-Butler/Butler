// 문서를 붙이는 리소스별 권한 확인. resourceType마다 하나씩 둔다.
// 지금은 MANAGEMENT_LOG·TICKET·THREAD_MESSAGE·CONTRACT·OWNERSHIP을 구현했다. 나머지는 그 기능 담당이 같은 모양으로 추가한다.
//   canView(user, resourceId)          볼 수 있으면 true(못 보면 문서도 404로 숨긴다)
//   lockForWrite(tx, user, resourceId) 붙이기(와 lockForDelete가 없으면 지우기) 전에 리소스를 잠그고 수정 가능한지 확인(안 되면 에러)
//   lockForDelete(tx, user, resourceId, document) (선택) 지우기 전용 잠금. 있으면 지울 때 lockForWrite 대신 쓴다(올리기보다 느슨하거나 문서 단위 확인이 필요할 때). 2026-11-20 문서함 제한 제거 뒤로 지금 쓰는 정책은 없다
//   throwNotFound()                    연결할 리소스가 없을 때의 404
//   maxAttachments                     리소스 하나에 붙일 수 있는 문서 수
//   documentWhere(user, resourceId)    (선택) 리소스는 보여도 문서 일부만 보여 줄 때의 Prisma where 조각. 없으면 붙은 문서 전부
//   landlordScopeWhere(user, resourceIds) (선택) 서류함에 들어가는 정책만. 그 사용자가 임대인으로서 볼 수 있는 문서의 Prisma where 조각(async, 넘겨받은 id를 안에서 다시 거른다)
//   allowedDocumentTypes               (선택) 붙일 수 있는 documentType 목록. 없으면 아무 종류(안 맞으면 422 DOCUMENT_TYPE_NOT_ALLOWED)
import { AppError } from '../../platform/AppError.js';
import { canSeeReceipt, RECEIPT_DOCUMENT_TYPE } from '../../platform/managementLogRules.js';
import { prisma } from '../../platform/prismaClient.js';
import {
  CONTRACT_RESOURCE,
  MANAGEMENT_LOG_RESOURCE,
  OWNERSHIP_RESOURCE,
  RENEWAL_NOTICE_RESOURCE,
  THREAD_MESSAGE_RESOURCE,
  TICKET_RESOURCE,
} from '../../platform/documentAttachments.js';
import { MAX_MESSAGE_ATTACHMENTS } from '../../platform/threadRules.js';
import { MAX_LOG_ATTACHMENTS, MAX_TICKET_ATTACHMENTS } from './fileRules.js';
import { contractDocumentPolicy } from './contractDocumentPolicy.js';
import { ownershipDocumentPolicy } from './ownershipDocumentPolicy.js';
import {
  canViewRenewalNotice,
  lockWritableRenewalNotice,
  MAX_RENEWAL_NOTICE_ATTACHMENTS,
  throwRenewalNoticeNotFound,
} from '../contracts/renewalNoticeService.js';
import { canViewManagementLog, lockWritableLog } from '../managementLogs/service.js';
import { canViewMessage, lockWritableMessage, throwMessageNotFound } from '../threads/service.js';
import { canViewTicket, lockWritableTicket, throwTicketNotFound } from '../tickets/service.js';

const POLICIES = {
  [MANAGEMENT_LOG_RESOURCE]: {
    canView: canViewManagementLog,
    lockForWrite: lockWritableLog,
    throwNotFound: () => {
      throw new AppError('MANAGEMENT_LOG_NOT_FOUND', 404, '하우스 로그를 찾을 수 없습니다.');
    },
    maxAttachments: MAX_LOG_ATTACHMENTS,
    // 영수증(RECEIPT)은 그 기록이 붙은 소유 관계의 소유자만 본다. 기록을 못 찾으면 숨긴다(fail-closed).
    documentWhere: async (user, logId) => {
      const log = await prisma.propertyLog.findUnique({ where: { id: logId }, select: { ownership: { select: { userId: true } } } });
      return canSeeReceipt(log, user) ? {} : { type: { not: RECEIPT_DOCUMENT_TYPE } };
    },
  },
  [TICKET_RESOURCE]: {
    canView: canViewTicket,
    lockForWrite: lockWritableTicket,
    throwNotFound: throwTicketNotFound,
    maxAttachments: MAX_TICKET_ATTACHMENTS,
  },
  // 메시지 첨부는 보낼 때만 붙인다. 보낸 뒤에는 붙이거나 지울 수 없다(lockForWrite가 항상 422).
  [THREAD_MESSAGE_RESOURCE]: {
    canView: canViewMessage,
    lockForWrite: lockWritableMessage,
    throwNotFound: throwMessageNotFound,
    maxAttachments: MAX_MESSAGE_ATTACHMENTS,
  },
  // 임차인은 수락한 초대로 공유받은 문서만 본다(documentWhere).
  [CONTRACT_RESOURCE]: contractDocumentPolicy,
  // 내 소유 서류: 본인만 본다(ADMIN 불가). 인증 증빙 문서는 보이지 않는다.
  [OWNERSHIP_RESOURCE]: ownershipDocumentPolicy,
  // 갱신 거절 통지 증빙(#157): 그 계약의 소유자(활성·이전)만 보고, 활성 소유자가 진행 중 계약에서만 붙이거나 지운다.
  [RENEWAL_NOTICE_RESOURCE]: {
    canView: canViewRenewalNotice,
    lockForWrite: lockWritableRenewalNotice,
    throwNotFound: throwRenewalNoticeNotFound,
    maxAttachments: MAX_RENEWAL_NOTICE_ATTACHMENTS,
  },
};

export const SUPPORTED_RESOURCE_TYPES = Object.keys(POLICIES);

export const getResourcePolicy = (resourceType) => POLICIES[resourceType] ?? null;

// 그 리소스 문서 중 이 사용자가 볼 수 있는 것의 where 조각. documentWhere가 없는 정책은 전부({}).
export const visibleDocumentWhere = async (policy, user, resourceId) => (policy.documentWhere ? policy.documentWhere(user, resourceId) : {});
