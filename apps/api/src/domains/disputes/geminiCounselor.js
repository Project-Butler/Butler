// Gemini로 답변을 만든다. Gemini에는 Claude의 citations 같은 기능이 없어서, 자료에 [1]~[N]
// 번호를 붙여 주고 답변에 적힌 번호를 읽어 referenceIds로 바꾼다.
import { ApiError, GoogleGenAI } from '@google/genai';
import { AppError } from '../../platform/AppError.js';
import { BASE_SYSTEM_PROMPT, toReferenceBody, toReferenceContext } from './counselorPrompt.js';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
// 무료 티어는 MODEL이 붐비면 503(high demand)을 자주 준다. 그때 한 번 더 시도할 가벼운 모델.
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
// 답변은 어떤 경우든 약 25초 안에 끝낸다(#411). 예전에는 1차 모델을 30초까지 기다린 뒤에야 대체 모델로
// 넘어가서, 1차 모델이 혼잡으로 응답 없이 붙잡히면 프로덕션 답변이 매번 약 35초였다(30초 + 대체 약 5초).
// - 1차 모델은 생각(thinking) 수준을 LOW로 둔다. 기본값은 답하기 전에 900~1400토큰을 생각해서 9~11초 걸렸고,
//   LOW는 생각 없이 4~5초에 답했다. 답변 내용(근거 번호·안내 문구 포함)은 거의 같았다(질문 3개 측정).
// - 1차 모델을 먼저 보내고, FALLBACK_HEAD_START_MS 안에 답이 없거나 실패하면 대체 모델도 같이 보낸다.
//   먼저 성공한 답을 쓰고 나머지 요청은 끊는다. 1차(LOW)가 보통 4~6초라 그보다 길게 기다려 준다.
//   혼잡 503은 2~3초에 오므로 그때는 기다리지 않고 바로 대체 모델로 넘어간다(대체는 1~5초에 답했다).
// - ANSWER_DEADLINE_MS가 지나면 둘 다 끊고 "잠시 후 다시 시도" 안내를 돌려준다. 임베딩·검색(1초 안팎)을
//   더해 최대 약 25초다. 처음에는 15초(상한 14초)였는데, 혼잡할 때 14초 안에 답을 못 받는 경우가 많아
//   (적용 후 6번 중 3번) 실패를 줄이려고 늘렸다. Vercel 함수 제한(60초, vercel.json)보다는 충분히 짧다.
// - SDK 재시도는 끈다. 시간은 위 두 값으로만 정한다.
export const FALLBACK_HEAD_START_MS = 7_000;
export const ANSWER_DEADLINE_MS = 24_000;
export const PRIMARY_THINKING_CONFIG = { thinkingLevel: 'LOW' };
const NO_RETRY_HTTP_OPTIONS = { retryOptions: { attempts: 1 } };
// Gemini는 생각(thinking) 토큰도 이 한도에 포함된다.
const MAX_OUTPUT_TOKENS = 8192;

const SYSTEM_PROMPT = `${BASE_SYSTEM_PROMPT}
- 참고자료는 [1], [2]처럼 번호가 붙어 있습니다. 자료를 근거로 쓴 문장 끝에는 그 번호를 [1]처럼 대괄호로 적습니다. 여러 자료면 [1][3]처럼 이어 적고, 주어진 번호만 씁니다.`;

let client = null;

const getClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new AppError('EXTERNAL_SERVICE_UNAVAILABLE', 503, '상담 챗봇이 아직 설정되지 않았습니다.');
  }
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};

const toReferenceText = (reference, i) =>
  `[${i + 1}] ${reference.title}\n${toReferenceContext(reference)}\n\n${toReferenceBody(reference)}`;

// 검색된 자료는 이번 질문 바로 앞에 둔다(claudeCounselor.js와 같은 이유). 이전 답변의 [번호]는
// 그때 검색된 자료 번호라서 이번 자료 번호와 헷갈리지 않게 지우고 보낸다.
const buildContents = (references, history, question) => [
  ...history.map(({ role, content }) =>
    role === 'USER'
      ? { role: 'user', parts: [{ text: content }] }
      : { role: 'model', parts: [{ text: content.replace(/\[\d+\]/g, '') }] },
  ),
  {
    role: 'user',
    parts: [{ text: `## 참고자료\n\n${references.map(toReferenceText).join('\n\n---\n\n')}\n\n## 질문\n\n${question}` }],
  },
];

// 모델이 붙인 번호(검색 순서)를 처음 인용한 순서대로 1부터 다시 매긴다 — 화면의 [1]이
// referenceIds[0]을 가리키게 하기 위해서다. [1, 3]처럼 적어도 받아 주고, 없는 번호는 지운다.
const toAnswer = (text, references) => {
  const referenceIds = [];

  const content = text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_match, numbers) =>
    numbers
      .split(',')
      .map((number) => references[Number(number) - 1])
      .filter(Boolean)
      .map((reference) => {
        if (!referenceIds.includes(reference.id)) referenceIds.push(reference.id);
        return `[${referenceIds.indexOf(reference.id) + 1}]`;
      })
      .join(''),
  );

  return { content: content.trim(), referenceIds };
};

const generate = async (model, contents, abortSignal) =>
  getClient().models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      httpOptions: NO_RETRY_HTTP_OPTIONS,
      abortSignal,
      // 대체 모델은 측정하지 않아서 기본값 그대로 둔다.
      ...(model === MODEL ? { thinkingConfig: PRIMARY_THINKING_CONFIG } : {}),
    },
  });

const logFailure = (model, error) =>
  console.error(`[disputes/gemini] ${model} 호출 실패:`, error.status ?? error.name ?? '', error.message);

const deadlineError = () =>
  Object.assign(new Error(`${ANSWER_DEADLINE_MS}ms 안에 답변을 받지 못했습니다.`), { name: 'TimeoutError' });

// MODEL을 먼저 보내고, 늦거나(FALLBACK_HEAD_START_MS) 실패하면(혼잡 503, 한도 429 등) FALLBACK_MODEL도 보낸다.
// 먼저 성공한 응답을 돌려준다. 둘 다 실패하면 마지막 오류, ANSWER_DEADLINE_MS가 지나면 시간 초과 오류로 끝난다.
const generateWithFallback = (contents) =>
  new Promise((resolve, reject) => {
    const controller = new AbortController();
    let settled = false;
    let inFlight = 0;
    let fallbackStarted = FALLBACK_MODEL === MODEL;

    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(headStartTimer);
      clearTimeout(deadlineTimer);
      controller.abort(); // 남은 요청을 끊는다
      settle(value);
    };

    const send = (model) => {
      inFlight += 1;
      generate(model, contents, controller.signal).then(
        (response) => finish(resolve, response),
        (error) => {
          inFlight -= 1;
          if (settled) return;
          if (error instanceof AppError) return finish(reject, error);
          logFailure(model, error);
          startFallback();
          if (inFlight === 0) finish(reject, error);
        },
      );
    };

    const startFallback = () => {
      if (fallbackStarted) return;
      fallbackStarted = true;
      send(FALLBACK_MODEL);
    };

    const headStartTimer = setTimeout(startFallback, FALLBACK_HEAD_START_MS);
    const deadlineTimer = setTimeout(() => finish(reject, deadlineError()), ANSWER_DEADLINE_MS);
    send(MODEL);
  });

export const askGemini = async ({ references, history, question }) => {
  let response;
  try {
    response = await generateWithFallback(buildContents(references, history, question));
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('[disputes/gemini] 답변 실패:', error.status ?? error.name ?? '', error.message);
    if (error instanceof ApiError && error.status === 429) {
      throw new AppError('EXTERNAL_SERVICE_UNAVAILABLE', 503, '상담 챗봇 사용량이 많습니다. 잠시 후 다시 시도해주세요.');
    }
    throw new AppError('EXTERNAL_SERVICE_UNAVAILABLE', 503, '상담 챗봇이 응답하지 않습니다. 잠시 후 다시 시도해주세요.');
  }

  if (response.promptFeedback?.blockReason || response.candidates?.[0]?.finishReason === 'SAFETY') {
    throw new AppError('DISPUTE_CHAT_REFUSED', 422, '이 질문에는 답변할 수 없습니다. 질문을 바꿔서 다시 시도해주세요.');
  }

  const answer = toAnswer(response.text ?? '', references);
  if (!answer.content) {
    throw new AppError('EXTERNAL_SERVICE_UNAVAILABLE', 503, '상담 챗봇이 답변을 만들지 못했습니다. 다시 시도해주세요.');
  }

  const usage = response.usageMetadata ?? {};
  return {
    ...answer,
    inputTokens: usage.promptTokenCount ?? null,
    outputTokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0) || null,
  };
};
