import { useNavigate } from 'react-router-dom';
import { Button, Card, PageSkeleton } from '@butler/ui';
import { getContractList } from '@butler/api-client';
import { useLoad } from '../hooks/useLoad';
import { contractPath } from '../routes';
import { isEndedContract, sortTenantContracts } from '../utils/home';
import { ContractCard, EndedContractCard } from './HomePage';

// 홈과 같은 조회(연결된 계약만, 한 사람이 가진 계약은 몇 건뿐이라 한 번에 받는다).
const LIST_PARAMS = { sort: 'endDate:asc', size: 50 };

// 임차인 내 계약 목록(#460, 하단 탭 '계약'). 진행 중·시작 전 계약은 홈 계약 카드 모양으로 위에,
// 끝난 계약(만료·해지·매도 등)은 흐린 한 줄 카드로 '지난 계약' 아래에 둔다. 누르면 계약서 화면.
export const ContractListPage = ({ onUnauthorized }) => {
  const navigate = useNavigate();
  const contracts = useLoad('tenant-contracts', () => getContractList(LIST_PARAMS).then((body) => body.data ?? []), { onUnauthorized });
  const list = sortTenantContracts(contracts.data ?? []);
  const current = list.filter((contract) => !isEndedContract(contract));
  const ended = list.filter(isEndedContract);
  const open = (contract) => navigate(contractPath(contract.id));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center">
        <h1 className="pl-1 text-m-h1 font-bold text-ink">내 계약</h1>
      </div>

      {contracts.isLoading && <PageSkeleton variant="list" rows={2} />}
      {contracts.error && (
        <Card tone="app">
          <p role="alert" className="text-body text-crit-ink">
            {contracts.error.message}
          </p>
          <Button variant="secondary" size="h44" className="mt-3 w-full" onClick={contracts.refetch}>
            다시 불러오기
          </Button>
        </Card>
      )}
      {!contracts.isLoading && !contracts.error && list.length === 0 && (
        <Card tone="app">
          <p className="text-m-card font-semibold text-ink">아직 연결된 계약이 없어요</p>
          <p className="mt-1 text-body text-ink-2">임대인이 보낸 초대 링크를 열면 계약이 여기에 추가돼요.</p>
        </Card>
      )}

      {current.map((contract, index) => (
        <ContractCard key={contract.id} contract={contract} index={index} onOpen={() => open(contract)} />
      ))}

      {ended.length > 0 && (
        <>
          <h2 className="pl-1 pt-2 text-section font-bold text-ink-2">지난 계약</h2>
          {ended.map((contract, index) => (
            <EndedContractCard key={contract.id} contract={contract} index={current.length + index} onOpen={() => open(contract)} />
          ))}
        </>
      )}
    </div>
  );
};
