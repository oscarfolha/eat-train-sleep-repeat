const hit = (code: string, name = 'Skyr') => ({
  code,
  product_name: name,
  brands: 'xx:Arla',
  nutriments: {
    proteins_100g: 11,
    carbohydrates_100g: 4,
    fat_100g: 0.2,
    'energy-kcal_100g': 63,
  },
});

const respond = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

let fetchMock: jest.Mock;

beforeEach(() => {
  // Fresh module state (rate limiter and cache) for every test.
  jest.resetModules();
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock;
});

const load = () => require('@/services/openFoodFacts') as typeof import('@/services/openFoodFacts');

describe('searchProducts', () => {
  it('ignores queries shorter than 2 characters without calling the network', async () => {
    expect(await load().searchProducts(' a ', 'en')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps hits, drops invalid and duplicate products, and sends a localized query', async () => {
    fetchMock.mockReturnValue(
      respond({ hits: [hit('5601234567890'), hit('5601234567890'), { code: 'x' }, null] }),
    );
    const foods = await load().searchProducts('  skyr   natural ', 'pt');
    expect(foods).toHaveLength(1);
    expect(foods[0]).toMatchObject({ name: 'Skyr', brand: 'Arla', externalId: '5601234567890' });

    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get('q')).toBe('skyr natural');
    expect(url.searchParams.get('langs')).toBe('pt,en');
  });

  it('caches results per locale and query', async () => {
    fetchMock.mockReturnValue(respond({ hits: [hit('5601234567890')] }));
    const { searchProducts: search } = load();
    await search('Skyr', 'en');
    await search('skyr', 'en');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await search('skyr', 'fr');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('limits to 8 searches per minute', async () => {
    fetchMock.mockImplementation(() => respond({ hits: [] }));
    const mod = load();
    for (let i = 0; i < 8; i++) await mod.searchProducts(`query ${i}`, 'en');
    await expect(mod.searchProducts('query 9', 'en')).rejects.toBeInstanceOf(mod.RateLimitedError);
  });

  it.each([429, 503])('treats HTTP %s as rate limited', async (status) => {
    fetchMock.mockReturnValue(respond({}, status));
    const mod = load();
    await expect(mod.searchProducts('milk', 'en')).rejects.toBeInstanceOf(mod.RateLimitedError);
  });

  it('rejects other HTTP errors and malformed bodies', async () => {
    fetchMock.mockReturnValueOnce(respond({}, 500)).mockReturnValueOnce(respond({ hits: 'no' }));
    const mod = load();
    await expect(mod.searchProducts('milk', 'en')).rejects.toThrow('500');
    await expect(mod.searchProducts('bread', 'en')).rejects.toThrow('Unexpected response');
  });

  it('aborts the request when the caller aborts', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    const controller = new AbortController();
    const pending = load().searchProducts('milk', 'en', controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('aborted');
  });
});
