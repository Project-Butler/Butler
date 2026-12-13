import { LoginScreen } from '../LoginScreen/LoginScreen';

// 앱 로그인 화면. #469부터 웹 로그인(LoginScreen, 시안 4안)과 같은 화면이고, 비밀번호 보기 버튼만 더 둔다.
// 이전 Figma M01 의 큰 제목("집의 기록을 한곳에서 관리하세요")은 로고 묶음·소제목으로 바뀌었다.
// "비밀번호 찾기"는 연결할 API 가 없어 두지 않는다.
export const MobileLoginScreen = (props) => <LoginScreen passwordToggle {...props} />;
