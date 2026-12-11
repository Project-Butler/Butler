// 하단 탭 아이콘. Figma TabBar/Mobile 이 상태(활성·비활성)마다 선 색을 담아 따로 준 SVG 를 그대로 쓴다(색을 CSS로 바꾸지 않는다).
// 활성 #1C2027(ink), 비활성 #656D78(ink3) — #311 디자인 개편에서 선택 색을 초록 대신 진한 글자로 바꿨다(docs/design/design.md §7-9).
// 다크 모드는 임대인 웹에만 켜지므로(displaySettings.applySettings) 앱 탭 아이콘은 라이트 색 하나만 둔다. 원본: Butler 화면 구조 · IA · 와이어프레임 › 01 Foundations › TabBar/Mobile
import buildingOff from './assets/tab-building-off.svg';
import buildingOn from './assets/tab-building-on.svg';
import documentOff from './assets/tab-document-off.svg';
import documentOn from './assets/tab-document-on.svg';
import homeOff from './assets/tab-home-off.svg';
import homeOn from './assets/tab-home-on.svg';
import userOff from './assets/tab-user-off.svg';
import userOn from './assets/tab-user-on.svg';
import scaleOff from './assets/tab-scale-off.svg';
import scaleOn from './assets/tab-scale-on.svg';
import usersOff from './assets/tab-users-off.svg';
import usersOn from './assets/tab-users-on.svg';
import wrenchOff from './assets/tab-wrench-off.svg';
import wrenchOn from './assets/tab-wrench-on.svg';

export const TAB_ICONS = {
  home: { on: homeOn, off: homeOff },
  building: { on: buildingOn, off: buildingOff },
  users: { on: usersOn, off: usersOff },
  user: { on: userOn, off: userOff },
  // 임차인 앱 '수리 요청' 탭(#109). Figma 에 없어 같은 선 굵기·색으로 lucide wrench 모양을 옮겼다.
  wrench: { on: wrenchOn, off: wrenchOff },
  // 임대인 앱 '분쟁' 탭(#215, 임대차 분쟁 센터). Figma 에 없어 wrench 와 같이 lucide scale(천칭) 모양을 옮겼다(웹 사이드바와 같은 아이콘).
  scale: { on: scaleOn, off: scaleOff },
  // 임차인 앱 '계약' 탭(#460). Figma 에 없어 wrench 와 같이 lucide file-text(계약서) 모양을 옮겼다(홈 계약 카드 [계약서 보기]와 같은 아이콘).
  document: { on: documentOn, off: documentOff },
};
