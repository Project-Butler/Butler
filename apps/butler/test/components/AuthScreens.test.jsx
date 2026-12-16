// #469 인증 화면 개편(시안 4안): 로고 묶음(집 타일 + Butler)과 소제목을 흰 카드 안에 두고, 인증 화면의 입력칸만 16px 로 둔다.
// iOS 는 16px보다 작은 입력칸에 초점이 가면 화면을 확대하고, 키패드를 내려도 확대된 채 남는다.
// 실패 조건: 로고·소제목·회원가입 링크가 카드 밖에 있음 · 라벨이 사라져 입력칸을 이름으로 못 찾음 · 휴대폰 키패드 속성이 없음
//            · 이메일 칸 Enter 가 비밀번호 칸으로 넘어가지 않음 · 16px 덮기가 인증 화면 밖(공용 TextField·MobileFormLayout 기본값)까지 번짐
//            · 로고 글자에 굵기를 붙여 한 굵기뿐인 Gloock 을 브라우저가 가짜로 굵게 그림.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  AppShell,
  LoginScreen,
  MobileFormLayout,
  MobileLoginScreen,
  MobileOAuthSignupScreen,
  MobileRegisterScreen,
  OAuthSignupScreen,
  RegisterScreen,
  TextField,
  TopBar,
} from '@butler/ui';

// 인증 화면 맨 바깥에 붙는 덮기 클래스(SUIT 글꼴 + 안쪽 입력칸 16px). jsdom 은 CSS 를 계산하지 않으므로 클래스로 본다.
const AUTH_CLASSES = ['font-auth', '[&_input]:text-[16px]'];
const info = { provider: 'KAKAO', email: 'kakao@example.com', name: '카카오닉네임' };

describe.each([
  ['LoginScreen', LoginScreen],
  ['MobileLoginScreen', MobileLoginScreen],
])('%s: 웹·앱 같은 로그인 화면', (_name, Screen) => {
  const renderLogin = (props = {}) => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <Screen
        onSubmit={onSubmit}
        subtitle="임대차 관리 서비스"
        devHint="fixture 계정 안내"
        socialLoginHref={(provider) => `/oauth/${provider}`}
        footer={<a href="/register">회원가입</a>}
        {...props}
      />,
    );
    return { onSubmit, card: screen.getByRole('main') };
  };

  it('로고(Butler 제목)·소제목·간편 로그인·회원가입은 카드 안에, 개발 안내는 카드 밖에 있다', () => {
    const { card } = renderLogin();

    expect(within(card).getByRole('heading', { level: 1, name: 'Butler' })).toBeInTheDocument();
    expect(within(card).getByText('임대차 관리 서비스')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /구글로 계속하기/ })).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '회원가입' })).toBeInTheDocument();
    expect(within(card).queryByText('fixture 계정 안내')).toBeNull();
    expect(screen.getByText('fixture 계정 안내')).toBeInTheDocument();
  });

  it('카드에는 그림자가 없다', () => {
    const { card } = renderLogin();
    expect(card.className).not.toMatch(/shadow/);
  });

  it('입력칸 이름은 화면에서만 숨긴 라벨로 남고, 칸 안 안내는 "아이디 또는 이메일"·"비밀번호"다', () => {
    renderLogin();

    expect(screen.getByLabelText('아이디 또는 이메일')).toHaveAttribute('placeholder', '아이디 또는 이메일');
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('placeholder', '비밀번호');
    expect(screen.getByText('아이디 또는 이메일', { selector: 'label' })).toHaveClass('sr-only');
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull();
  });

  it('휴대폰 키패드: 이메일 칸은 이메일 자판·자동 대문자 끔·맞춤법 끔·[다음], 비밀번호 칸은 [이동]', () => {
    renderLogin();
    const email = screen.getByLabelText('아이디 또는 이메일');

    expect(email).toHaveAttribute('type', 'text');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(email).toHaveAttribute('inputmode', 'email');
    expect(email).toHaveAttribute('autocapitalize', 'none');
    expect(email).toHaveAttribute('autocorrect', 'off');
    expect(email).toHaveAttribute('spellcheck', 'false');
    expect(email).toHaveAttribute('enterkeyhint', 'next');
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('enterkeyhint', 'go');
  });

  it('한 글자 아이디와 한 글자 비밀번호로 로그인할 수 있다', async () => {
    const { onSubmit } = renderLogin();
    await userEvent.type(screen.getByLabelText('아이디 또는 이메일'), 'x');
    await userEvent.type(screen.getByLabelText('비밀번호'), '5');
    await userEvent.click(screen.getByRole('button', { name: '로그인' }));
    expect(onSubmit).toHaveBeenCalledWith({ email: 'x', password: '5' });
  });

  it('비밀번호가 비어 있으면 이메일 칸의 Enter(키패드 [다음])는 제출하지 않고 비밀번호 칸으로 넘어간다', async () => {
    const { onSubmit } = renderLogin();

    await userEvent.type(screen.getByLabelText('아이디 또는 이메일'), 'a@butler.test{Enter}');

    expect(screen.getByLabelText('비밀번호')).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('비밀번호까지 넣었으면 이메일 칸의 Enter 로 바로 제출한다', async () => {
    const { onSubmit } = renderLogin();

    await userEvent.type(screen.getByLabelText('비밀번호'), 'password123');
    await userEvent.type(screen.getByLabelText('아이디 또는 이메일'), 'a@butler.test{Enter}');

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ email: 'a@butler.test', password: 'password123' }));
  });

  it('입력칸은 16px 이다(휴대폰 확대 방지): 화면 맨 바깥에 덮기 클래스, 칸에도 16px', () => {
    const { card } = renderLogin();

    expect(card.parentElement).toHaveClass(...AUTH_CLASSES);
    expect(screen.getByLabelText('아이디 또는 이메일')).toHaveClass('text-[16px]');
    expect(screen.getByLabelText('비밀번호')).toHaveClass('text-[16px]');
  });
});

describe('로그인 화면 차이: 비밀번호 보기 버튼은 앱에만', () => {
  it('앱(MobileLoginScreen)에는 있다', () => {
    render(<MobileLoginScreen onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: '비밀번호 보기' })).toBeInTheDocument();
  });

  it('웹(LoginScreen)에는 없다', () => {
    render(<LoginScreen onSubmit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: '비밀번호 보기' })).toBeNull();
  });
});

describe('웹 가입 화면도 같은 카드: 로고·소제목·footer 가 카드 안', () => {
  it('RegisterScreen', () => {
    render(
      <RegisterScreen
        subtitle="임대인 회원가입"
        footer={<a href="/login">로그인</a>}
        onSubmit={vi.fn()}
        onRequestEmailCode={vi.fn()}
        onConfirmEmailCode={vi.fn()}
      />,
    );
    const card = screen.getByRole('main');

    expect(within(card).getByRole('heading', { level: 1, name: 'Butler' })).toBeInTheDocument();
    expect(within(card).getByText('임대인 회원가입')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '로그인' })).toBeInTheDocument();
    expect(card.parentElement).toHaveClass(...AUTH_CLASSES);
  });

  it('OAuthSignupScreen (불러오는 중에도 같은 틀)', async () => {
    let resolveInfo;
    const loadInfo = vi.fn(() => new Promise((resolve) => (resolveInfo = resolve)));
    render(<OAuthSignupScreen subtitle="임대인 회원가입" footer={<a href="/login">로그인 화면으로</a>} loadInfo={loadInfo} onSubmit={vi.fn()} />);

    const loadingCard = screen.getByRole('main');
    expect(within(loadingCard).getByRole('heading', { level: 1, name: 'Butler' })).toBeInTheDocument();
    expect(loadingCard.parentElement).toHaveClass(...AUTH_CLASSES);

    resolveInfo(info);
    expect(await screen.findByDisplayValue('kakao@example.com')).toBeInTheDocument();
    const card = screen.getByRole('main');
    expect(within(card).getByText('임대인 회원가입')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '로그인 화면으로' })).toBeInTheDocument();
    expect(card.parentElement).toHaveClass(...AUTH_CLASSES);
  });
});

describe('앱 가입 화면: 틀(MobileFormLayout)은 그대로, 글꼴·입력 16px 만 인증 화면용', () => {
  it('MobileRegisterScreen', () => {
    const { container } = render(
      <MobileRegisterScreen onSubmit={vi.fn()} onRequestEmailCode={vi.fn()} onConfirmEmailCode={vi.fn()} onBack={vi.fn()} />,
    );
    expect(container.querySelector('[data-shell="register-app"]')).toHaveClass(...AUTH_CLASSES, 'min-h-dvh');
  });

  it('MobileOAuthSignupScreen', async () => {
    const { container } = render(<MobileOAuthSignupScreen loadInfo={vi.fn().mockResolvedValue(info)} onSubmit={vi.fn()} onBack={vi.fn()} />);
    await screen.findByDisplayValue('kakao@example.com');
    expect(container.querySelector('[data-shell="oauth-signup-app"]')).toHaveClass(...AUTH_CLASSES, 'min-h-dvh');
  });
});

describe('다른 화면의 입력칸은 그대로 (#469 범위 밖)', () => {
  it('MobileFormLayout 기본값(수리 요청 등 다른 앱 폼)은 Pretendard·100vh 그대로이고 16px 덮기가 없다', () => {
    const { container } = render(
      <MobileFormLayout shell="other-form" topBar={{ title: '수리 요청' }}>
        <TextField mobile label="제목" />
      </MobileFormLayout>,
    );
    const root = container.querySelector('[data-shell="other-form"]');

    expect(root).toHaveClass('font-sans', 'min-h-screen');
    expect(root).not.toHaveClass('font-auth');
    expect(root).not.toHaveClass('[&_input]:text-[16px]');
  });

  it('공용 TextField 의 앱 입력 글자는 그대로 14px(text-body)이다', () => {
    render(<TextField mobile label="제목" />);
    const input = screen.getByLabelText('제목');

    expect(input).toHaveClass('text-body');
    expect(input).not.toHaveClass('text-[16px]');
  });
});

describe('로고 글자(Gloock)는 한 굵기뿐이라 굵기 클래스를 붙이지 않는다', () => {
  it('앱 상단 바(TopBar)', () => {
    render(<TopBar brand="Butler" />);
    const logo = screen.getByText('Butler');

    expect(logo).toHaveClass('font-logo', 'font-normal');
    expect(logo.className).not.toMatch(/font-(?:medium|semibold|bold|extrabold)/);
  });

  it('웹 사이드바(AppShell)', () => {
    render(
      <AppShell brand="Butler" breadcrumb={['홈']} user={{ name: '김집주님', role: '임대인', onLogout: () => {} }} nav={[]}>
        본문
      </AppShell>,
    );
    const logo = screen.getByText('Butler');

    expect(logo).toHaveClass('font-logo', 'font-normal');
    expect(logo.className).not.toMatch(/font-(?:medium|semibold|bold|extrabold)/);
  });
});
