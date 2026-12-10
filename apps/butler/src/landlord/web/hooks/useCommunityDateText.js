import { useCommunitySurface } from '../components/CommunityLayout/CommunitySurface';
import { toSlashDate } from '../utils/communityFormat';

// 웹 · 앱이 같이 쓰는 조각(시세 출처 줄 · 차트 축 · 수집 안내)의 날짜 글자.
// 웹은 슬래시(2026/11/17 · 26/11), 앱은 하이픈.
export const useCommunityDateText = () => {
  const { isApp } = useCommunitySurface();
  return (value) => (isApp ? value : toSlashDate(value));
};
