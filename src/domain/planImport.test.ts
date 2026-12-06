import {
  detectDelimiter,
  IMPORT_EXAMPLE,
  IMPORT_MAX_ROWS,
  parseAmount,
  parsePlanText,
  parseTime,
  splitRow,
} from './planImport';

describe('splitRow', () => {
  it('splits and trims, honouring quotes', () => {
    expect(splitRow(' a , b,c ', ',')).toEqual(['a', 'b', 'c']);
    expect(splitRow('"Oats, rolled",60', ',')).toEqual(['Oats, rolled', '60']);
    expect(splitRow('"Say ""hi""";x', ';')).toEqual(['Say "hi"', 'x']);
    expect(splitRow('a"b,c', ',')).toEqual(['a"b', 'c']);
  });
});

describe('detectDelimiter', () => {
  it('prefers tabs, then semicolons, then commas', () => {
    expect(detectDelimiter(['a\tb', 'c,d'])).toBe('\t');
    expect(detectDelimiter(['a;b;c', 'd;e,1'])).toBe(';');
    expect(detectDelimiter(['a,b,c'])).toBe(',');
    expect(detectDelimiter(['abc'])).toBe(',');
  });
});

describe('parseTime / parseAmount', () => {
  it('reads common time spellings', () => {
    expect(parseTime('8:00')).toBe('08:00');
    expect(parseTime('08.30')).toBe('08:30');
    expect(parseTime('8h15')).toBe('08:15');
    expect(parseTime('20h')).toBe('20:00');
    expect(parseTime('0730')).toBe('07:30');
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('noon')).toBeNull();
  });

  it('reads amounts with an optional unit', () => {
    expect(parseAmount('150')).toBe(150);
    expect(parseAmount('150 g')).toBe(150);
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('2 pc.')).toBe(2);
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('lots')).toBeNull();
    expect(parseAmount('999999')).toBeNull();
  });
});

describe('parsePlanText', () => {
  it('groups rows into templates and meals, sorted by time', () => {
    const plan = parsePlanText(
      [
        'Template,Meal,Time,Food,Amount',
        'Rest,Dinner,20:00,Rice,150',
        'Rest,Breakfast,8:00,Oats,60',
        'rest,breakfast,08:00,Milk,200 ml',
        'Gym,Lunch,13:00,Chicken,180',
      ].join('\n'),
    );
    expect(plan.errors).toEqual([]);
    expect(plan.rows).toBe(4);
    expect(plan.templates.map((t) => t.name)).toEqual(['Rest', 'Gym']);
    expect(plan.templates[0].meals.map((m) => [m.name, m.time, m.items.length])).toEqual([
      ['Breakfast', '08:00', 2],
      ['Dinner', '20:00', 1],
    ]);
    expect(plan.templates[0].meals[0].items[1]).toEqual({ food: 'Milk', quantity: 200, line: 4 });
  });

  it('parses the example', () => {
    const plan = parsePlanText(IMPORT_EXAMPLE);
    expect(plan.templates).toHaveLength(2);
    expect(plan.errors).toEqual([]);
  });

  it('reports each bad row with its line and code', () => {
    const plan = parsePlanText(
      [
        'Day,Breakfast,08:00,Oats,60',
        '',
        'Day,Breakfast,08:00',
        ',Breakfast,08:00,Oats,60',
        'Day,Breakfast,08:00,X,60',
        'Day,Breakfast,late,Oats,60',
        'Day,Breakfast,08:00,Oats,much',
      ].join('\r\n'),
    );
    expect(plan.rows).toBe(1);
    expect(plan.errors).toEqual([
      { line: 3, code: 'columns' },
      { line: 4, code: 'name' },
      { line: 5, code: 'name' },
      { line: 6, code: 'time' },
      { line: 7, code: 'amount' },
    ]);
  });

  it('ignores a short first line and stops after too many rows', () => {
    expect(parsePlanText('just a title\nDay,Lunch,12:00,Rice,100').errors).toEqual([]);
    const many = Array.from({ length: IMPORT_MAX_ROWS + 2 }, () => 'Day,Lunch,12:00,Rice,100');
    const plan = parsePlanText(many.join('\n'));
    expect(plan.rows).toBe(IMPORT_MAX_ROWS);
    expect(plan.errors).toEqual([{ line: IMPORT_MAX_ROWS + 1, code: 'tooMany' }]);
  });
});
