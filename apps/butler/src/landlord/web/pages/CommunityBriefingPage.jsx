import { useNavigate } from 'react-router-dom';
import { COMMUNITY_PATH } from '../routes';
import { BriefingDeals } from '../components/CommunityBriefing/BriefingDeals';
import { BriefingMarket } from '../components/CommunityBriefing/BriefingMarket';
import { BriefingNews } from '../components/CommunityBriefing/BriefingNews';
import { BriefingPolls } from '../components/CommunityBriefing/BriefingPolls';
import { BriefingPosts } from '../components/CommunityBriefing/BriefingPosts';
import { CommunityFrame } from '../components/CommunityLayout/CommunityFrame';
import { AREA_BANDS, areaBandsOf } from '../utils/communityMarketSummary';
import { splitRegionName } from '../utils/communityFormat';

// 브리핑 — 커뮤니티의 첫 화면(/community/briefing). 동네 소식을 훑어보는 화면이다.
// 시세 · 최근 거래 · 최근 게시글 · 최근 뉴스 · 최근 투표를 조금씩, 섹션마다 "모두 보기 ›" 로 그 탭에 들어간다.
// 섹션은 흰 바탕 위 회색 카드. 두 줄 모두 웹 홈과 같은 2열(grid-cols-home, 1.95 : 1), 열 사이 28 — 위아래 칸 경계를 맞춘다.
// 데이터는 이미 있는 목록 API · 훅을 적게(size) 불러 쓴다 — 브리핑 전용 서버 API 는 없다.
// 섹션마다 따로 불러오고 따로 비거나 실패한다(하나가 실패해도 나머지는 보인다).
// 인증 전에도 전부 보인다. 게시글 · 투표를 누르면 상세가 잠금 화면이 된다(서버가 잠근다).
// 범위 안내 줄은 두지 않는다 — 섹션마다 머리에 범위를 적는다(단지 이름은 머리 줄 드롭다운에 있어 뺀다).
// 같은 줄 두 칸은 같은 높이(grid 기본 stretch) — 짧은 칸은 내용을 늘리지 않고 남는 자리가 카드 아래로 간다(BriefingSection 본문 flex-1).
export const CommunityBriefingPage = ({ frame, building }) => {
  const navigate = useNavigate();
  const { dong, sigungu } = splitRegionName(building.regionName);
  // 시세 · 최근 거래 카드의 면적대 = 시세 탭의 기본 선택(utils/communityMarketSummary "면적대 칩" — 그 단지가 가진 면적대 안에서)
  const band = AREA_BANDS.find((item) => item.key === areaBandsOf(building).defaultKey);
  const go = (path) => () => navigate(`${COMMUNITY_PATH}/${path}`);

  return (
    <CommunityFrame frame={frame} section="briefing">
      <div className="grid gap-7 lg:grid-cols-home">
        <BriefingMarket building={building} band={band} onMore={go('market')} />
        <BriefingDeals building={building} band={band} onMore={go('market')} />
      </div>
      <div className="grid gap-7 lg:grid-cols-home">
        <BriefingPosts building={building} dongName={dong} onOpen={(id) => navigate(`${COMMUNITY_PATH}/posts/${id}`)} onMore={go('board')} />
        <BriefingNews building={building} sigunguName={sigungu} onMore={go('news')} />
      </div>
      {/* 한 칸 줄도 grid(minmax(0, 1fr)) 안에 둔다 — 긴 투표 제목의 한 줄 폭이 페이지를 넓혀 가로로 넘치지 않게(위 두 줄과 같은 이유) */}
      <div className="grid grid-cols-1">
        <BriefingPolls building={building} dongName={dong} onOpen={(id) => navigate(`${COMMUNITY_PATH}/polls/${id}`)} onMore={go('polls')} />
      </div>
    </CommunityFrame>
  );
};
