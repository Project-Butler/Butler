import logoMarkOnGreen from '../LogoTile/assets/logo-mark-on-green.svg';

// 인증 화면(로그인·가입·소셜 가입) 맨 바깥에 붙이는 클래스 (#469). 글꼴은 SUIT, 안쪽 입력칸 글자는 16px.
// iOS 는 16px보다 작은 입력칸에 초점이 가면 화면을 확대하고, 키패드를 내려도 확대된 채 남는다.
// 공용 TextField 의 기본 크기는 바꾸지 않고 인증 화면 안에서만 덮는다(다른 화면 입력칸은 그대로).
export const AUTH_SCREEN_CLASS = 'font-auth [&_input]:text-[16px]';

// 로고 묶음: 집 타일 + 'Butler'(Gloock 54px, 진초록). 타일 높이 42px 은 Gloock 54px 'Butler' 의 글자 높이(위 끝~기준선)다.
// 타일과 그림은 block 이어야 한다. 안에 줄(inline) 이 생기면 기준선 정렬이 그 줄을 따라가 타일이 기준선 아래로 7~8px 처진다.
export const AuthBrand = ({ brand = 'Butler' }) => (
  <div className="flex items-baseline justify-center gap-3">
    <span className="block h-[42px] w-[42px] shrink-0 rounded-[10px] bg-accent p-[7.5px]">
      <img src={logoMarkOnGreen} alt="" className="block h-[27px] w-[27px]" />
    </span>
    <h1 className="font-logo text-[54px] font-normal leading-[1.1] tracking-logo text-accent-strong">{brand}</h1>
  </div>
);

// 인증 화면 틀 (시안 4안, #469): 회색 바탕 가운데 흰 카드 하나. 카드 안 위에서부터 로고 묶음 → 소제목 → children.
// 카드 그림자는 넣지 않는다. 높이는 100dvh 라 휴대폰 주소창이 줄었다 늘어도 화면을 꽉 채운다.
// below: 카드 밖 아래에 둘 것(개발 서버의 확인용 계정 안내 등).
export const AuthLayout = ({ brand, subtitle, below, children }) => (
  <div className={`flex min-h-dvh flex-col items-center justify-center gap-4 bg-ground px-4 py-10 text-ink ${AUTH_SCREEN_CLASS}`}>
    <main className="w-full max-w-[480px] rounded-panel bg-surface px-[clamp(20px,8vw,44px)] py-11">
      <AuthBrand brand={brand} />
      {subtitle ? (
        <p className="mb-3.5 mt-2 text-center font-tagline text-[17px] tracking-[0.02em] text-ink-2">{subtitle}</p>
      ) : (
        <div className="h-8" />
      )}
      {children}
    </main>
    {below}
  </div>
);
