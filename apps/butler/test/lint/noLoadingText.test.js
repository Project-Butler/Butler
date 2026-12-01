// @vitest-environment node
// 화면에 "불러오는 중" 같은 대기 문구를 글자로 그리지 않는다(#314).
// 글자가 한 번 그려졌다 데이터와 함께 바뀌면 "따닥" 하는 깜빡임이 되고, 새로고침 때 브라우저가 이전 화면을 붙잡는 것도 끝난다.
// 기다리는 모양은 뼈대(Skeleton)로 그린다. 스크린 리더용 읽기 전용 안내(sr-only · label · aria-label)는 허용한다.
// 실패 조건: src·packages/ui 의 화면 코드에 눈에 보이는 "불러오는 중"·"불러오고 있" 문구가 생김.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const roots = [path.resolve(here, '../../src'), path.resolve(here, '../../../../packages/ui/src')];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(jsx|js)$/.test(name) ? [full] : [];
  });

const FORBIDDEN = /불러오는 중|불러오고 있/;
const isAllowed = (line) =>
  /^\s*(\/\/|\*|\/\*)/.test(line) || // 주석
  /label\s*[=:]/i.test(line) || // label="…" · aria-label · label = '…'(스크린 리더 안내)
  /sr-only/.test(line); // 읽기 전용 글자

// 한 줄로 못 보는 것(여러 줄 JSX 안의 sr-only)은 앞뒤 줄까지 같이 본다.
const findVisible = (file) => {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  return lines
    .map((line, index) => ({ line, index }))
    .filter(({ line, index }) => FORBIDDEN.test(line) && !isAllowed(line) && !isAllowed(lines[index - 1] ?? '') && !isAllowed(lines[index + 1] ?? ''))
    .map(({ line, index }) => `${path.relative(path.resolve(here, '../../../..'), file)}:${index + 1}  ${line.trim()}`);
};

describe('대기 문구 없음(#314)', () => {
  it('화면에 눈에 보이는 "불러오는 중" 문구가 없다 (뼈대로 그린다)', () => {
    const found = roots.flatMap((root) => walk(root)).flatMap(findVisible);
    expect(found, `뼈대(PageSkeleton·Skeleton)로 바꿔 주세요:\n${found.join('\n')}`).toEqual([]);
  });

  it('검사가 실제로 잡는다: 눈에 보이는 문구는 걸리고, 스크린 리더용은 통과한다', () => {
    expect(FORBIDDEN.test("<p>불러오는 중입니다</p>")).toBe(true);
    expect(isAllowed('<span className="sr-only">불러오는 중입니다</span>')).toBe(true);
    expect(isAllowed('label="목록을 불러오는 중입니다"')).toBe(true);
    expect(isAllowed("<p>불러오는 중입니다</p>")).toBe(false);
    expect(isAllowed("{isLoading ? '불러오는 중' : '더 보기'}")).toBe(false);
  });
});
