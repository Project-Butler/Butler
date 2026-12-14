// 시연 주소 호실의 권리자 인증(#477). 시연 주소(complexes/provider/demoAddresses.js)는 세움터에 없어 대장을 발급할 수 없다.
// 시연 주소 호실이면 세움터 발급·본인인증(포트원)·발급 한도를 건너뛰고, 대장 소유자를 인증하는 회원 본인으로 보고 바로 판정한다.
// - 대장 스냅숏은 남기지 않는다(여러 시연 계정이 같은 호실을 인증해도 서로의 인증을 풀지 않게).
// - 실제 주소는 이 경로를 타지 않는다. 시연 주소를 끄면(ADDRESS_DEMO=off) 시연 인증도 꺼진다.
import { DEMO_REGIONS, isDemoAddressOn } from '../complexes/provider/demoAddresses.js';

const DEMO_REGION_IDS = new Set(DEMO_REGIONS.map((region) => region.id));

// 건축물대장 샘플의 소유자 줄(2015-09-08 소유권보존). 취득 연월(2015-09)로 쓰인다.
const DEMO_OWNER_CHANGED_ON = '2015-09-08';
const DEMO_OWNER_CHANGE_CAUSE = '소유권보존';

export const isDemoRegionId = (regionId) => isDemoAddressOn() && DEMO_REGION_IDS.has(regionId);

// 이 소유 관계의 호실이 시연 주소 단지에 있는지. 소유 관계가 없으면 false(이후 절차가 404로 거절한다).
export const isDemoOwnership = async (client, ownershipId) => {
  const ownership = await client.ownership.findUnique({
    where: { id: ownershipId },
    select: { property: { select: { complex: { select: { regionId: true } } } } },
  });
  return isDemoRegionId(ownership?.property?.complex?.regionId);
};

// 러너 결과 모양({ kind, ledgerKind, owners })을 바로 돌려주는 시연 러너. 발급 서버에 보내지 않는다.
// loadRequesterIdentity(attemptId) → { name, birthDate }: 인증을 요청한 회원 정보. 그 회원을 대장 소유자로 본다.
// demo: true면 결과 반영 때 대장 스냅숏을 쓰지 않는다(service.receiveRunnerResult).
export const createDemoRunner = ({ loadRequesterIdentity }) => ({
  kind: 'demo',
  awaitDispatch: true,
  run: async (target, { attemptId }) => {
    const identity = await loadRequesterIdentity(attemptId);
    return {
      kind: 'OK',
      demo: true,
      ledgerKind: target.ho ? 'UNIT_EXCLUSIVE' : 'GENERAL',
      owners: [
        {
          name: identity.name,
          birthDate: identity.birthDate,
          changedOn: DEMO_OWNER_CHANGED_ON,
          changeCause: DEMO_OWNER_CHANGE_CAUSE,
        },
      ],
      unit: null,
    };
  },
});
