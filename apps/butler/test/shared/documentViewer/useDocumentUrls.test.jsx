import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDocumentUrls } from '../../../src/shared/documentViewer/useDocumentUrls';
import { clearDocumentUrls, rememberDocumentUrl } from '../../../src/shared/documentViewer/documentUrlCache';

const makeFetch = () => {
  let count = 0;
  return vi.fn(async (id, { purpose }) => {
    count += 1;
    return { url: `https://storage.test/${id}?${purpose}-${count}` };
  });
};

afterEach(() => clearDocumentUrls());

describe('useDocumentUrls 주소 다시 쓰기 (#465)', () => {
  it('reuse 면 썸네일이 받아 둔 주소(documentUrlCache)를 서버에 묻지 않고 쓴다', async () => {
    rememberDocumentUrl('d1', 'https://storage.test/d1?thumb');
    const fetchUrl = makeFetch();
    const { result } = renderHook(() => useDocumentUrls(fetchUrl));
    let url;
    await act(async () => {
      url = await result.current.load('d1', { reuse: true });
    });
    expect(url).toBe('https://storage.test/d1?thumb');
    expect(fetchUrl).not.toHaveBeenCalled();
  });

  it('reuse 면 같은 훅이 THUMBNAIL 로 받은 주소도 다시 쓰고, reuse 가 아니면 VIEW 로 새로 받는다', async () => {
    const fetchUrl = makeFetch();
    const { result } = renderHook(() => useDocumentUrls(fetchUrl));
    let thumb;
    await act(async () => {
      thumb = await result.current.load('d1', { purpose: 'THUMBNAIL' });
    });
    let reused;
    await act(async () => {
      reused = await result.current.load('d1', { reuse: true });
    });
    expect(reused).toBe(thumb);
    expect(fetchUrl).toHaveBeenCalledTimes(1);
    let view;
    await act(async () => {
      view = await result.current.load('d1');
    });
    expect(view).not.toBe(thumb);
    expect(fetchUrl).toHaveBeenLastCalledWith('d1', { purpose: 'VIEW' });
  });

  it('받는 중인 썸네일 주소가 있으면 새로 받지 않고 그것을 기다린다', async () => {
    const fetchUrl = makeFetch();
    const { result } = renderHook(() => useDocumentUrls(fetchUrl));
    let urls;
    await act(async () => {
      const thumbnail = result.current.load('d1', { purpose: 'THUMBNAIL' });
      urls = await Promise.all([thumbnail, result.current.load('d1', { reuse: true })]);
    });
    expect(urls[0]).toBe(urls[1]);
    expect(fetchUrl).toHaveBeenCalledTimes(1);
  });

  it('force 면 받아 둔 주소가 있어도 새로 받는다(감사 대상)', async () => {
    rememberDocumentUrl('d1', 'https://storage.test/d1?thumb');
    const fetchUrl = makeFetch();
    const { result } = renderHook(() => useDocumentUrls(fetchUrl));
    let url;
    await act(async () => {
      url = await result.current.load('d1', { force: true });
    });
    expect(url).toBe('https://storage.test/d1?VIEW-1');
  });

  it('4분이 지난 주소는 다시 쓰지 않는다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      rememberDocumentUrl('d1', 'https://storage.test/d1?thumb');
      vi.setSystemTime(Date.now() + 4 * 60 * 1000);
      const fetchUrl = makeFetch();
      const { result } = renderHook(() => useDocumentUrls(fetchUrl));
      let url;
      await act(async () => {
        url = await result.current.load('d1', { reuse: true });
      });
      expect(url).toBe('https://storage.test/d1?VIEW-1');
    } finally {
      vi.useRealTimers();
    }
  });
});
