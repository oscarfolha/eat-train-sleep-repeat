import {
  cleanText,
  normalizeForSearch,
  parseDecimal,
  validateFoodForm,
  validateMealInput,
  validateQuantity,
  validateQuickAdd,
} from './validation';

describe('cleanText', () => {
  it('trims, collapses whitespace, strips control and bidi characters, caps length', () => {
    expect(cleanText('  Oat\u0000 \n meal‮ ', 80)).toBe('Oat meal');
    expect(cleanText('abcdef', 3)).toBe('abc');
  });
});

describe('normalizeForSearch', () => {
  it('removes accents and lowercases', () => {
    expect(normalizeForSearch('  Pão  de Açúcar ')).toBe('pao de acucar');
  });
});

describe('parseDecimal', () => {
  it('accepts dot and comma decimals', () => {
    expect(parseDecimal('1.5')).toBe(1.5);
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal('100')).toBe(100);
  });

  it('rejects junk', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('-1')).toBeNull();
    expect(parseDecimal('1e3')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });
});

describe('validateFoodForm', () => {
  const base = {
    name: 'Oats',
    brand: '',
    unit: 'g' as const,
    kcal: '380',
    protein: '13',
    carbs: '67',
    fat: '7',
  };

  it('accepts a valid food', () => {
    const result = validateFoodForm(base);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value).toMatchObject({ name: 'Oats', brand: null, kcalPer100: 380 });
  });

  it('rejects macros above 100 g per 100 g', () => {
    const result = validateFoodForm({ ...base, carbs: '90', protein: '20' });
    expect(result.ok).toBe(false);
  });

  it('rejects out-of-range energy', () => {
    const result = validateFoodForm({ ...base, kcal: '1200' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.kcalPer100).toBeDefined();
  });

  it('allows larger values per unit', () => {
    expect(validateFoodForm({ ...base, unit: 'unit', kcal: '1200', carbs: '150' }).ok).toBe(true);
  });

  it('requires a name', () => {
    const result = validateFoodForm({ ...base, name: ' ' });
    expect(result.ok).toBe(false);
  });

  it('keeps empty detail nutrients unknown and parses filled ones', () => {
    const result = validateFoodForm({ ...base, fiber: '10,1', sugar: '', sodium: '6' });
    expect(result).toMatchObject({
      ok: true,
      value: { fiberPer100: 10.1, sugarPer100: null, satFatPer100: null, sodiumPer100: 6 },
    });
  });

  it('rejects detail nutrients out of range or above their macro', () => {
    const result = validateFoodForm({
      ...base,
      fiber: '120',
      sugar: '70',
      satFat: '8',
      sodium: '50000',
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        fiberPer100: 'outOfRange',
        sugarPer100: 'sugarExceedsCarbs',
        satFatPer100: 'satFatExceedsFat',
        sodiumPer100: 'outOfRange',
      },
    });
    // Salt (EU labels) is stored as sodium; it wins when both are filled.
    expect(validateFoodForm({ ...base, salt: '1,2', sodium: '9' })).toMatchObject({
      value: { sodiumPer100: 480 },
    });
    expect(validateFoodForm({ ...base, salt: '150' })).toMatchObject({
      errors: { sodiumPer100: 'outOfRange' },
    });
    // Per piece, sodium can go higher.
    expect(validateFoodForm({ ...base, unit: 'unit', sodium: '15000' }).ok).toBe(true);
  });
});

describe('validateQuantity', () => {
  it('accepts positive values and rounds to 0.1', () => {
    expect(validateQuantity('12,34')).toBe(12.3);
  });

  it('rejects zero and too-large values', () => {
    expect(validateQuantity('0')).toBeNull();
    expect(validateQuantity('999999')).toBeNull();
  });
});

describe('validateMealInput', () => {
  it('validates name and time', () => {
    expect(validateMealInput(' Lunch ', '13:00')).toEqual({ name: 'Lunch', time: '13:00' });
    expect(validateMealInput('Lunch', '25:00')).toBeNull();
    expect(validateMealInput('', '13:00')).toBeNull();
  });
});

describe('validateQuickAdd', () => {
  const base = { name: '', kcal: '650', protein: '', carbs: '70,5', fat: '' };

  it('needs energy only, fills the default name and accepts a decimal comma', () => {
    expect(validateQuickAdd(base, 'Quick add')).toEqual({
      ok: true,
      value: { name: 'Quick add', kcal: 650, protein: 0, carbs: 70.5, fat: 0 },
    });
    expect(validateQuickAdd({ ...base, name: '  Pizza ' }, 'Quick add')).toMatchObject({
      value: { name: 'Pizza' },
    });
  });

  it('rejects missing, zero or out-of-range values', () => {
    expect(validateQuickAdd({ ...base, kcal: '' }, 'x')).toEqual({
      ok: false,
      errors: { kcal: 'outOfRange' },
    });
    expect(validateQuickAdd({ ...base, kcal: '0', fat: 'abc' }, 'x')).toEqual({
      ok: false,
      errors: { kcal: 'outOfRange', fat: 'outOfRange' },
    });
    expect(validateQuickAdd({ ...base, kcal: '9000' }, 'x').ok).toBe(false);
  });
});
