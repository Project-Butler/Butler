import logoMarkOnGreen from './assets/logo-mark-on-green.svg';

// 초록 면(accent) 위 로고 (docs/design/design.md §7-11). 로그인·가입·로그아웃 웹 화면 위쪽에 쓴다.
// 창 세 칸은 도형을 뚫어 면 색이 비치게 해서 다크 모드에서도 면 색과 어긋나지 않는다.
export const LogoTile = () => (
  <span className="flex h-12 w-12 items-center justify-center rounded-btn bg-accent">
    <img src={logoMarkOnGreen} alt="" width={32} height={32} />
  </span>
);
