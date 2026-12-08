import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { AppError } from '../../../src/platform/AppError.js';
import {
  ANSWER_DEADLINE_MS,
  FALLBACK_HEAD_START_MS,
  PRIMARY_THINKING_CONFIG,
  askGemini,
} from '../../../src/domains/disputes/geminiCounselor.js';

// 실제 Gemini는 부르지 않는다. SDK가 쓰는 전역 fetch를 바꿔 모델 응답(성공·혼잡 503·응답 없음)을 흉내 내고,
// 시간은 가짜 시계로 앞당긴다.
const PRIMARY = 'gemini-3.5-flash';
const FALLBACK = 'gemini-3.5-flash-lite';

const references = [
  {
    id: 'ref-1',
    type: 'CASE',
    propertyKind: 'HOUSING',
    title: '보증금 반환 지연',
    content: '임대차가 끝났는데 임대인이 보증금을 돌려주지 않은 사례',
    outcome: null,
    caseNumber: null,
    relatedLaws: [],
    sourceTitle: '분쟁조정 사례집',
    sourcePage: null,
  },
];
const params = { references, history: [], question: '보증금을 안 돌려줘요' };

const ok = (text) => () =>
  Promise.resolve(
    new Response(
      JSON.stringify({
        candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
  );

const busy = () =>
  Promise.resolve(
    new Response(JSON.stringify({ error: { code: 503, message: 'high demand', status: 'UNAVAILABLE' } }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    }),
  );

// 끊길(abort) 때까지 응답하지 않는다
const hanging = (init) =>
  new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });

// 가짜 시계에서 SDK 안의 await들이 진행되도록 실제 이벤트 루프를 몇 번 돌린다.
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;
let calls;

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  calls = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(console, 'error', () => {});
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});

// handlers: { [모델명]: (init) => Promise<Response> }
const stubFetch = (handlers) => {
  globalThis.fetch = (url, init) => {
    const model = String(url).match(/models\/([^:]+):/)[1];
    calls.push({ model, signal: init.signal, body: JSON.parse(init.body) });
    return handlers[model](init);
  };
};

const modelsCalled = () => calls.map((call) => call.model);

// 결과를 기다리지 않고 성공·실패를 받아 둔다(가짜 시계를 돌리는 동안 처리되지 않은 거부로 잡히지 않게).
const start = () =>
  askGemini(params).then(
    (answer) => ({ answer }),
    (error) => ({ error }),
  );

test('시간 값: 7초 뒤 대체 모델도 보내고, 24초면 끝낸다(검색 포함 최대 약 25초)', () => {
  assert.equal(FALLBACK_HEAD_START_MS, 7_000);
  assert.equal(ANSWER_DEADLINE_MS, 24_000);
});

test('1차 모델은 생각 수준 LOW로, 대체 모델은 기본값으로 보낸다', async () => {
  stubFetch({ [PRIMARY]: busy, [FALLBACK]: ok('대체 모델 답변') });

  await start();

  assert.deepEqual(PRIMARY_THINKING_CONFIG, { thinkingLevel: 'LOW' });
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.equal(calls[1].body.generationConfig.thinkingConfig, undefined);
});

test('1차 모델이 바로 답하면 대체 모델은 부르지 않는다', async () => {
  stubFetch({ [PRIMARY]: ok('보증금을 돌려받을 수 있습니다 [1]') });

  const { answer } = await start();

  assert.deepEqual(modelsCalled(), [PRIMARY]);
  assert.equal(answer.content, '보증금을 돌려받을 수 있습니다 [1]');
  assert.deepEqual(answer.referenceIds, ['ref-1']);
});

test('1차 모델이 혼잡(503)이면 7초를 기다리지 않고 바로 대체 모델로 넘어간다', async () => {
  stubFetch({ [PRIMARY]: busy, [FALLBACK]: ok('대체 모델 답변') });

  const { answer } = await start();

  assert.deepEqual(modelsCalled(), [PRIMARY, FALLBACK]);
  assert.equal(answer.content, '대체 모델 답변');
});

test('1차 모델이 응답 없이 붙잡히면 7초에 대체 모델을 보내고, 먼저 온 답을 쓰고 1차 요청은 끊는다', async () => {
  stubFetch({ [PRIMARY]: hanging, [FALLBACK]: ok('대체 모델 답변') });

  const pending = start();
  await settle();
  mock.timers.tick(FALLBACK_HEAD_START_MS - 1);
  await settle();
  assert.deepEqual(modelsCalled(), [PRIMARY], '7초 전에는 1차 모델만 기다린다');

  mock.timers.tick(1);
  await settle();
  const { answer } = await pending;

  assert.deepEqual(modelsCalled(), [PRIMARY, FALLBACK]);
  assert.equal(answer.content, '대체 모델 답변');
  assert.equal(calls[0].signal.aborted, true, '남은 1차 요청은 끊는다');
});

test('대체 모델을 보낸 뒤에도 1차 모델이 먼저 답하면 1차 답을 쓴다', async () => {
  let answerPrimary;
  stubFetch({
    [PRIMARY]: () => new Promise((resolve) => (answerPrimary = () => resolve(ok('1차 모델 답변')()))),
    [FALLBACK]: hanging,
  });

  const pending = start();
  await settle();
  mock.timers.tick(FALLBACK_HEAD_START_MS);
  await settle();
  assert.deepEqual(modelsCalled(), [PRIMARY, FALLBACK]);

  answerPrimary();
  await settle();
  const { answer } = await pending;

  assert.equal(answer.content, '1차 모델 답변');
  assert.equal(calls[1].signal.aborted, true, '남은 대체 요청은 끊는다');
});

test('두 모델 모두 응답이 없어도 24초에 끊고 503 안내로 끝낸다', async () => {
  stubFetch({ [PRIMARY]: hanging, [FALLBACK]: hanging });

  const pending = start();
  await settle();
  mock.timers.tick(ANSWER_DEADLINE_MS - 1);
  await settle();
  let finished = false;
  pending.then(() => (finished = true));
  await settle();
  assert.equal(finished, false, '24초 전에는 기다린다');

  mock.timers.tick(1);
  await settle();
  const { error } = await pending;

  assert.ok(error instanceof AppError);
  assert.equal(error.code, 'EXTERNAL_SERVICE_UNAVAILABLE');
  assert.equal(error.httpStatus, 503);
  assert.deepEqual(modelsCalled(), [PRIMARY, FALLBACK], '재시도 없이 모델마다 한 번만 보낸다');
  assert.ok(calls.every((call) => call.signal.aborted), '두 요청 모두 끊는다');
});

test('두 모델 모두 혼잡(503)이면 24초를 기다리지 않고 바로 503 안내로 끝낸다', async () => {
  stubFetch({ [PRIMARY]: busy, [FALLBACK]: busy });

  const { error } = await start();

  assert.ok(error instanceof AppError);
  assert.equal(error.httpStatus, 503);
  assert.deepEqual(modelsCalled(), [PRIMARY, FALLBACK]);
});
