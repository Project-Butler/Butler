import { useId, useRef, useState } from 'react';
import { AuthLayout } from '../AuthLayout/AuthLayout';
import { Button } from '../Button/Button';
import eyeIcon from '../MobileLoginScreen/assets/icon-eye.svg';
import { SocialLoginButtons } from '../SocialLoginButtons/SocialLoginButtons';
import { useLoginForm } from './useLoginForm';

// 칸 이름은 화면에서 숨긴 라벨로 두고 칸 안 안내 글로 보여 준다(시안 4안). 글자 16px 은 휴대폰 확대 방지(AuthLayout 참고).
const INPUT_CLASS =
  'h-[52px] w-full rounded-input border border-dash bg-surface-2/50 px-4 text-[16px] text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-accent focus:bg-surface';

// 로그인 화면(#469 시안 4안). 웹·앱이 같은 화면이고, 앱(MobileLoginScreen)은 비밀번호 보기 버튼(passwordToggle)만 더 둔다.
// 입력·제출은 useLoginForm. initialError: 화면을 열 때 바로 보여 줄 오류(소셜 로그인 실패 등). socialLoginHref(provider): 있으면 구글·카카오 링크.
// footer: 카드 맨 아래(회원가입 링크). devHint: 개발 서버에서만 넘기는 확인용 계정 안내, 카드 밖 아래에 둔다.
export const LoginScreen = ({ brand = 'Butler', subtitle, devHint, footer, onSubmit, initialError = '', socialLoginHref, passwordToggle = false }) => {
  const { email, setEmail, password, setPassword, error, isSubmitting, handleSubmit } = useLoginForm({ onSubmit, initialError });
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const passwordRef = useRef(null);
  const emailId = useId();
  const passwordId = useId();

  // 휴대폰 키패드의 [다음]: 비밀번호가 비어 있으면 제출하지 않고 비밀번호 칸으로 넘어간다.
  const handleEmailKeyDown = (event) => {
    if (event.key !== 'Enter' || password) return;
    event.preventDefault();
    passwordRef.current?.focus();
  };

  return (
    <AuthLayout
      brand={brand}
      subtitle={subtitle}
      below={devHint && <p className="max-w-[480px] break-all text-center text-chip text-ink-3">{devHint}</p>}
    >
      <form aria-label="로그인" onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        <label htmlFor={emailId} className="sr-only">
          아이디 또는 이메일
        </label>
        <input
          id={emailId}
          type="text"
          required
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="아이디 또는 이메일"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={handleEmailKeyDown}
          className={INPUT_CLASS}
        />

        <label htmlFor={passwordId} className="sr-only">
          비밀번호
        </label>
        <div className="relative">
          <input
            ref={passwordRef}
            id={passwordId}
            type={isPasswordVisible ? 'text' : 'password'}
            required
            autoComplete="current-password"
            enterKeyHint="go"
            placeholder="비밀번호"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={`${INPUT_CLASS} ${passwordToggle ? 'pr-12' : ''}`}
          />
          {passwordToggle && (
            <button
              type="button"
              aria-label="비밀번호 보기"
              aria-pressed={isPasswordVisible}
              onClick={() => setIsPasswordVisible((current) => !current)}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
            >
              <img src={eyeIcon} alt="" width={18} height={18} />
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-input bg-crit-soft px-3 py-2 text-body text-crit-ink">
            {error}
          </p>
        )}

        <Button type="submit" size="h52" disabled={isSubmitting} className="mt-1.5 w-full disabled:opacity-60">
          {isSubmitting ? '로그인 중...' : '로그인'}
        </Button>
      </form>

      {socialLoginHref && <SocialLoginButtons hrefFor={socialLoginHref} label="간편 로그인" />}

      {footer && <div className="mt-7 text-center text-card">{footer}</div>}
    </AuthLayout>
  );
};
