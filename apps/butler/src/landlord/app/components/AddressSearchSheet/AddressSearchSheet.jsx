// Created: 2026-12-02 20:46
import { AddressSearchPanel } from '../../../web/components/AddressSearchDialog/AddressSearchDialog';
import { BottomSheet, useBottomSheet } from '../BottomSheet/BottomSheet';

// 앱 부동산 등록(M04)의 주소 검색. 아래에서 올라오는 큰 시트(높이 85% 고정) 안에 웹과 같은 검색 칸·결과 줄(AddressSearchPanel, 앱 글자 단계)을 둔다.
// 닫기: ✕ · 바깥 누르기 · Esc(내려가는 애니메이션 뒤 onClose). 줄을 고르면 내려가며 닫힌 뒤 onResolved(단지).
// 검색 칸 포커스는 시트가 다 올라온 뒤에 준다(올라오는 도중에 주면 브라우저가 화면을 밀어 흔들린다).
export const AddressSearchSheet = ({ initialQuery = '', onResolved, onClose, onUnauthorized }) => {
  const sheet = useBottomSheet();

  const focusSearch = () => sheet.panelRef.current?.querySelector('input')?.focus({ preventScroll: true });
  const handleResolved = (complex) => sheet.close(() => onResolved(complex));

  return (
    <BottomSheet label="주소 검색" onClose={onClose} sheet={sheet} closeButton tall onOpened={focusSearch}>
      <AddressSearchPanel mobile autoFocus={false} initialQuery={initialQuery} onResolved={handleResolved} onUnauthorized={onUnauthorized} />
    </BottomSheet>
  );
};
