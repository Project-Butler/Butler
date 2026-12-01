import { Button } from '../Button/Button';
import { LogoTile } from '../LogoTile/LogoTile';

export const LoggedOutScreen = ({ brand = 'Butler', onReturn }) => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ground px-6 text-center font-sans">
      <LogoTile />
      <div>
        <p className="text-section font-bold text-seal-ink">{brand}</p>
        <p className="mt-1 text-body text-ink-2">로그아웃되었습니다. 다시 로그인해 주세요.</p>
        <p className="mt-1 text-chip text-ink-3">(로그인 화면은 별도 작업에서 구현됩니다)</p>
      </div>
      {onReturn && (
        <Button variant="secondary" size="sm" onClick={onReturn} className="mt-2">
          데모용 — 다시 들어가기
        </Button>
      )}
    </div>
  );
};
