import { createHmac } from 'node:crypto';
import { revokeInvitationVerificationsInTx } from '../../platform/tenantInvitationLifecycle.js';
import { generateInvitationToken, hashToken, isTokenFormat } from './rules.js';

// 계약을 다시 등록해도 같은 소유 관계의 시연용 QR을 쓸 수 있다.
const configuredToken = () => {
  const { DEMO_TENANT_INVITE_OWNERSHIP_ID: id, DEMO_TENANT_INVITE_SECRET: secret } = process.env;
  if (!id || !/^[a-f0-9]{64}$/i.test(secret ?? '')) return null;
  const digest = createHmac('sha256', Buffer.from(secret, 'hex')).update(`tenant-invite:${id}`).digest('base64url');
  return `demo-${digest}`;
};

// 설정을 끄거나 키를 교체하면 이전 시연용 링크는 즉시 거부한다. 일반 토큰은 32자다.
export const invitationHashForLookup = (token) => {
  if (!isTokenFormat(token)) return null;
  const hash = hashToken(token);
  if (token.length === 48 && token.startsWith('demo-')) {
    const expected = configuredToken();
    if (!expected || hash !== hashToken(expected)) return null;
  }
  return hash;
};

// 소유 관계 잠금과 현재 계약의 이전 초대 취소가 끝난 뒤 같은 트랜잭션에서 호출한다.
export const takeDemoInviteToken = async (tx, contract, now) => {
  if (contract.ownershipId !== process.env.DEMO_TENANT_INVITE_OWNERSHIP_ID) return null;
  const token = configuredToken();
  const { property, userId } = contract.ownership;
  if (!token || property.buildingNo !== '106' || property.unitNo !== '1001') return null;
  if (!['중계그린', '중계그린아파트'].includes(property.complex.name)) return null;
  const demoOwner = await tx.user.findFirst({
    where: { id: userId, role: 'LANDLORD', email: 'demo-landlord@butler.test' },
    select: { id: true },
  });
  if (!demoOwner) return null;

  // tokenHash는 유일하다. 이전 발급 이력과 수락 상태는 남기고 주소만 새 초대로 넘긴다.
  const previous = await tx.tenantInvitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, contractId: true, contract: { select: { ownershipId: true } } },
  });
  if (previous) {
    if (previous.contract.ownershipId !== contract.ownershipId) throw new Error('시연용 초대의 소유 관계가 일치하지 않습니다.');
    if (previous.contractId !== contract.id) {
      await tx.tenantInvitation.updateMany({
        where: { id: previous.id, status: 'PENDING' },
        data: { status: 'CANCELED', canceledAt: now },
      });
      await revokeInvitationVerificationsInTx(tx, [previous.id], now);
    }
    await tx.tenantInvitation.update({
      where: { id: previous.id },
      data: { tokenHash: hashToken(generateInvitationToken()) },
    });
  }
  return token;
};
