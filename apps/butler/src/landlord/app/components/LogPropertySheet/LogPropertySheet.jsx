import { Check } from 'lucide-react';
import { BuildingArt } from '@butler/ui';
import { splitPropertyName } from '../../../web/utils/documentBox';
import { BottomSheet, useBottomSheet } from '../BottomSheet/BottomSheet';

// 기록 폼의 호실 고르기 시트(docs/28 시안 B): 건물 그림 · 동·호 / 단지(· 권리자 인증 전 · 매도한 호실) · 고른 줄 체크.
// properties: 고를 수 있는 호실. formerIds: 매도한 호실 id(웹 팝업처럼 나만 보기로만 남긴다).
export const LogPropertySheet = ({ properties, formerIds, value, onSelect, onClose }) => {
  const sheet = useBottomSheet();
  return (
    <BottomSheet label="호실 고르기" sheet={sheet} onClose={onClose}>
      {properties.length === 0 ? (
        <p className="py-3 text-body text-ink-3">먼저 호실을 등록해 주세요</p>
      ) : (
        <ul className="-mt-2">
          {properties.map((property, index) => {
            const { unitLabel, complexName } = splitPropertyName(property);
            const isFormer = formerIds.has(property.id);
            const note = isFormer ? '매도한 호실' : property.myRelation?.verificationStatus === 'VERIFIED' ? null : '권리자 인증 전';
            const selected = property.id === value;
            return (
              <li key={property.id} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => sheet.close(() => onSelect(property.id))}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-ground">
                    <BuildingArt index={index} size={28} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-card-sm ${selected ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>{unitLabel}</span>
                    <span className="block truncate text-m-sub text-ink-3">{[complexName, note].filter(Boolean).join(' · ')}</span>
                  </span>
                  {selected && <Check size={18} className="shrink-0 text-accent" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
};
