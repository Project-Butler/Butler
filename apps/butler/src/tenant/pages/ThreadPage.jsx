import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button, MobileFormLayout, PageSkeleton } from '@butler/ui';
import { NoticeBox } from '../../shared/NoticeBox';
import { MessageList } from '../../shared/threads/MessageList';
import { ThreadComposer } from '../../shared/threads/ThreadComposer';
import { EMPTY_READ_ONLY_THREAD_TEXT, IMMUTABLE_NOTICE, READ_ONLY_NOTICE } from '../../shared/threads/threadRules';
import { getThreadCounterpartName, getThreadCounterpartRoleLabel } from '../../shared/threads/threadView';
import { useThreadComposer } from '../../shared/threads/useThreadComposer';
import { useThreadConversation } from '../../shared/threads/useThreadConversation';
import { contractPath, THREADS_PATH, ticketPath } from '../routes';

// 대화 제목을 누르면 그 계약서·요청 상세로 간다.
const CONTEXT_PATH = {
  CONTRACT: contractPath,
  TICKET: ticketPath,
};

// 임차인 대화 화면(#305). 임대인과의 대화방(계약마다 하나, 수리 요청 카드가 쌓인다 #284·#286).
// 임대인 앱 대화 화면과 같은 공용 부품(shared/threads)을 쓴다. 새 메시지는 10초마다 받아 오고, 들어오면 마지막 메시지까지 읽음으로 표시한다.
// 위 막대: 상대 이름(역할) + 둘째 줄 대화 제목(누르면 계약서·요청 상세). 끝난 대화는 입력칸 대신 잠금 안내.
// 카드의 [요청 상세 보기]는 임차인 요청 상세로 간다. 뒤로 가기: 들어온 화면으로, 주소로 바로 들어왔으면 대화 목록으로.
export const ThreadPage = ({ threadId, user, onUnauthorized }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const endRef = useRef(null);
  const conversation = useThreadConversation(threadId, { onUnauthorized });
  const { thread, messages, error, hasOlder, isLoadingOlder, olderError, loadOlder } = conversation;
  // 끝난 대화는 첨부를 쓰지 않으니 업로드 규칙도 받지 않는다.
  const composer = useThreadComposer(conversation, { onUnauthorized, attachEnabled: Boolean(thread) && !thread.isReadOnly });
  const goBack = () => (location.key === 'default' ? navigate(THREADS_PATH, { replace: true }) : navigate(-1));

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
  // 새 메시지가 붙으면 맨 아래로 내린다(이전 메시지를 위에 붙일 때는 마지막 메시지가 그대로라 움직이지 않는다).
  useEffect(() => {
    if (lastMessageId) endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [lastMessageId]);

  if (!thread) {
    return (
      <MobileFormLayout shell="tenant-form" topBar={{ title: '대화', onBack: goBack }}>
        {error ? (
          <NoticeBox>{error.message}</NoticeBox>
        ) : (
          <PageSkeleton variant="text" rows={6} className="py-4" />
        )}
      </MobileFormLayout>
    );
  }

  const readOnly = thread.isReadOnly;
  const targetPath = CONTEXT_PATH[thread.contextType]?.(thread.contextId);

  return (
    <MobileFormLayout
      shell="tenant-form"
      topBar={{
        title: getThreadCounterpartName(thread, user?.id) ?? '대화',
        titleNote: getThreadCounterpartRoleLabel(thread, user?.id),
        subtitle: [thread.title, readOnly ? '지난 대화' : null].filter(Boolean).join(' · ') || null,
        onSubtitleClick: targetPath ? () => navigate(targetPath) : undefined,
        onBack: goBack,
      }}
      onSubmit={readOnly ? undefined : composer.submit}
      cta={
        readOnly ? (
          <p role="status" className="flex flex-1 items-start gap-2 rounded-input bg-surface-2 px-4 py-3 text-m-sub text-ink-2">
            <Lock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {READ_ONLY_NOTICE}
          </p>
        ) : (
          <ThreadComposer composer={composer} showAttach showCounter />
        )
      }
    >
      {/* 회색 바탕(ground) 위라 surface-2 상자는 거의 안 보인다(design.md §3-1). 임대인 앱(#323)처럼 가운데 작은 글자로 둔다. */}
      <p className="text-center text-m-chip text-ink-3">{IMMUTABLE_NOTICE}</p>

      {hasOlder && (
        <Button variant="secondary" size="h44" disabled={isLoadingOlder} onClick={loadOlder}>
          {olderError ? '다시 시도' : '이전 메시지 더 보기'}
        </Button>
      )}
      {olderError && <NoticeBox>{olderError.message}</NoticeBox>}

      <MessageList
        messages={messages}
        myUserId={user?.id}
        onUnauthorized={onUnauthorized}
        emptyText={readOnly ? EMPTY_READ_ONLY_THREAD_TEXT : undefined}
        onOpenTicket={(ticketId) => navigate(ticketPath(ticketId))}
      />

      {composer.errorText && <NoticeBox>{composer.errorText}</NoticeBox>}
      <div ref={endRef} />
    </MobileFormLayout>
  );
};
