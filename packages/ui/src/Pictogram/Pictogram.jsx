import buildingBlue from './assets/building-blue.svg';
import buildingGreen from './assets/building-green.svg';
import buildingRed from './assets/building-red.svg';
import buildingYellow from './assets/building-yellow.svg';
import pictoDone from './assets/picto-done.svg';
import pictoInspection from './assets/picto-inspection.svg';
import pictoOther from './assets/picto-other.svg';
import pictoRepair from './assets/picto-repair.svg';

// #311 시안에서 뽑은 색 그림 (docs/design/design.md §3-3·§7-10). 비슷하게 새로 그리지 말고 이 컴포넌트를 쓴다.
// 그림 색은 SVG 안에 있고, 다른 용도(글자·배경)로 가져다 쓰지 않는다. 장식이라 스크린 리더는 읽지 않는다(분류·단지 이름은 글자로 함께 쓴다).

// 수리 요청 분류(ticketLabels 의 TICKET_CATEGORY_LABELS 키) → 그림. 모르는 분류는 기타.
const TICKET_PICTO = { INSPECTION: pictoInspection, REPAIR: pictoRepair, OTHER: pictoOther };

// 수리·점검 목록 줄 왼쪽 그림. done: 수리 요청 완료(분류와 상관없이 초록 체크).
export const TicketPictogram = ({ category, done = false, size = 40, className = '' }) => (
  <img
    src={done ? pictoDone : TICKET_PICTO[category] ?? pictoOther}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    className={`shrink-0 ${className}`}
  />
);

const BUILDING_TONES = ['red', 'green', 'blue', 'yellow'];
const BUILDING_SRC = { red: buildingRed, green: buildingGreen, blue: buildingBlue, yellow: buildingYellow };

// 단지(건물) 색. 같은 단지가 모든 화면에서 같은 색이도록, 단지 목록 순서(index)로만 정한다. 순서를 모르면 빨강.
export const getBuildingTone = (index) =>
  Number.isInteger(index) && index >= 0 ? BUILDING_TONES[index % BUILDING_TONES.length] : BUILDING_TONES[0];

// 단지 건물 그림. index: 단지 목록 순서.
export const BuildingArt = ({ index, size = 28, className = '' }) => (
  <img src={BUILDING_SRC[getBuildingTone(index)]} alt="" aria-hidden="true" width={size} height={size} className={`shrink-0 ${className}`} />
);
