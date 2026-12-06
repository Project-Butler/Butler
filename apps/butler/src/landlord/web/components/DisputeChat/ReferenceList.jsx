import { Badge } from '@butler/ui';

const TYPE_LABELS = { CASE: '분쟁조정 사례', PRECEDENT: '판례', GUIDELINE: '제도 안내' };

// 답변의 [1], [2]가 가리키는 근거 자료. 번호는 references 순서(1부터)와 같다.
// 웹은 답변이 회색 말풍선(surface-2) 안이라 구분선은 dash, 번호 칸은 흰 면으로 띄운다.
// 앱은 번호를 답변 속 [1] 칩과 같은 연한 초록 면으로 둬서, 회색 분류 캡슐(제도 안내 등)과 구분하고 본문 번호와 이어 보이게 한다.
export const ReferenceList = ({ messageId, references, onOpenReference, isApp = false }) => {
  if (references.length === 0) return null;

  return (
    <div className={`mt-3 border-t pt-3 ${isApp ? 'border-line' : 'border-dash'}`}>
      <p className="text-eyebrow font-semibold text-ink-3">근거 자료</p>
      <ol className="mt-2 space-y-2">
        {references.map((reference, i) => (
          <li key={reference.id} id={`ref-${messageId}-${i + 1}`} className="flex items-start gap-2">
            <span
              className={`rounded-chip px-1.5 py-0.5 font-num text-chip font-semibold tabular-nums text-accent-strong ${isApp ? 'bg-accent-soft' : 'bg-surface'}`}
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              {onOpenReference ? (
                <button
                  type="button"
                  onClick={() => onOpenReference(reference.id)}
                  className="text-left text-body font-medium text-accent hover:text-accent-strong hover:underline"
                >
                  {reference.title}
                </button>
              ) : (
                <p className="text-body font-medium text-ink">{reference.title}</p>
              )}
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sub text-ink-2">
                {isApp ? (
                  <Badge>{TYPE_LABELS[reference.type] ?? '참고자료'}</Badge>
                ) : (
                  // Badge 기본 회색(surface-2)은 회색 말풍선에 묻혀서 같은 모양의 흰 칩으로 둔다.
                  <span className="inline-block rounded-full bg-surface px-2.5 py-1 text-chip font-semibold text-ink-2">
                    {TYPE_LABELS[reference.type] ?? '참고자료'}
                  </span>
                )}
                <span>{reference.sourceTitle}</span>
                {reference.sourcePage && <span className="font-num tabular-nums">p.{reference.sourcePage}</span>}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};
