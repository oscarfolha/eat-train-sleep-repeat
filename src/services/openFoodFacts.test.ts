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

describe('fetchProduct', () => {
  it('looks up a barcode and maps the product', async () => {
    fetchMock.mockReturnValue(respond({ product: { ...hit('x'), serving_quantity: 150 } }));
    const food = await load().fetchProduct(' 5601234567890 ', 'pt');
    expect(food).toMatchObject({ externalId: '5601234567890', name: 'Skyr', servingQuantity: 150 });
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('/api/v2/product/5601234567890?');
    expect(url).toContain('product_name_pt');
  });

  it('returns null for bad barcodes, unknown products and missing data', async () => {
    const mod = load();
    expect(await mod.fetchProduct('abc', 'en')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock
      .mockReturnValueOnce(respond({}, 404))
      .mockReturnValueOnce(respond({ status: 0 }))
      .mockReturnValueOnce(respond({ product: { product_name: 'No nutrition' } }));
    expect(await mod.fetchProduct('12345678', 'en')).toBeNull();
    expect(await mod.fetchProduct('12345678', 'en')).toBeNull();
    expect(await mod.fetchProduct('12345678', 'en')).toBeNull();
  });

  it('reports rate limits and other errors', async () => {
    fetchMock.mockReturnValueOnce(respond({}, 429)).mockReturnValueOnce(respond({}, 500));
    const mod = load();
    await expect(mod.fetchProduct('12345678', 'en')).rejects.toBeInstanceOf(mod.RateLimitedError);
    await expect(mod.fetchProduct('12345678', 'en')).rejects.toThrow('500');
  });

  it('gives up after the timeout', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(new Error('timed out'))),
        ),
    );
    const pending = load().fetchProduct('12345678', 'en');
    jest.advanceTimersByTime(10_000);
    await expect(pending).rejects.toThrow('timed out');
    jest.useRealTimers();
  });

  it('aborts with the caller', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    const controller = new AbortController();
    const pending = load().fetchProduct('12345678', 'en', controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('aborted');
  });
});
