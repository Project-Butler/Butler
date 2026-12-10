import { describe, expect, it } from 'vitest';
import { getCommunityListGroup, isCommunityListGroupMove } from '../../src/landlord/web/utils/communityNavigation';

const at = (path) => `/landlord/community${path}`;

describe('getCommunityListGroup — 웹 목록 묶음', () => {
  it.each([
    ['/board', 'board'],
    ['/posts/new', 'board'],
    ['/posts/post-1', 'board'],
    ['/posts/post-1/edit', 'board'],
    ['/polls', 'polls'],
    ['/polls/new', 'polls'],
    ['/polls/poll-1', 'polls'],
    ['/briefing', null],
    ['/news', null],
    ['/market', null],
    ['/buildings', null],
  ])('%s → %s', (path, group) => {
    expect(getCommunityListGroup(at(path))).toBe(group);
  });

  it('커뮤니티 밖 주소는 묶음이 없다', () => {
    expect(getCommunityListGroup('/landlord/logs')).toBeNull();
    expect(getCommunityListGroup('/landlord/community')).toBeNull();
    expect(getCommunityListGroup(undefined)).toBeNull();
  });
});

describe('isCommunityListGroupMove — 같은 묶음 안에서 경로만 옮긴 것', () => {
  it.each([
    ['/board', '/posts/post-1'],
    ['/posts/post-1', '/board'],
    ['/board', '/posts/new'],
    ['/posts/post-1', '/posts/post-1/edit'],
    ['/polls', '/polls/poll-1'],
    ['/polls', '/polls/new'],
  ])('%s → %s 는 묶음 안 이동', (from, to) => {
    expect(isCommunityListGroupMove(at(from), at(to))).toBe(true);
  });

  it.each([
    ['/briefing', '/posts/post-1'],
    ['/polls', '/posts/post-1'],
    ['/board', '/polls'],
    ['/board', '/board'],
  ])('%s → %s 는 아니다(다른 탭 · 같은 경로)', (from, to) => {
    expect(isCommunityListGroupMove(at(from), at(to))).toBe(false);
  });

  it('처음 열 때(앞 경로 없음)는 아니다', () => {
    expect(isCommunityListGroupMove(null, at('/posts/post-1'))).toBe(false);
  });
});
