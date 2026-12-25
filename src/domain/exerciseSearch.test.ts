import { labelsForTerm, matchRank, searchTerms, type SearchLabel } from './exerciseSearch';

describe('searchTerms', () => {
  it('drops accents, hyphens and plurals', () => {
    expect(searchTerms('  Pull-Ups  Elevação ')).toEqual(['pull', 'ups', 'elevacao']);
    expect(searchTerms('Squats press')).toEqual(['squat', 'press']);
    expect(searchTerms('')).toEqual([]);
  });
});

describe('matchRank', () => {
  const names = ['Elevação pélvica', 'Hip Thrust'];

  it('matches either language and ranks the closest first', () => {
    expect(matchRank('hip thrust', names)).toBe(0);
    expect(matchRank('elevacao', names)).toBe(1);
    expect(matchRank('thrust', names)).toBe(2);
    expect(matchRank('thrust hip', names)).toBe(3);
    expect(matchRank('rust', names)).toBe(4);
    expect(matchRank('squat', names)).toBeNull();
    expect(matchRank('', names)).toBe(0);
  });

  it('lets one word name a muscle or equipment', () => {
    const viaLabel = (term: string) => term === 'gluteo';
    expect(matchRank('gluteos', names, viaLabel)).toBe(5);
    expect(matchRank('hip gluteos', names, viaLabel)).toBe(5);
    expect(matchRank('gluteos barra', names, viaLabel)).toBeNull();
  });
});

describe('labelsForTerm', () => {
  const labels: SearchLabel[] = [
    { field: 'muscle', key: 'chest', texts: ['Peito', 'Chest'] },
    { field: 'equipment', key: 'pullup_bar', texts: ['Barra de elevações', 'Pull-up bar'] },
  ];

  it('finds a label by a word in either language', () => {
    expect(labelsForTerm('peito', labels)).toEqual([labels[0]]);
    expect(labelsForTerm('chest', labels)).toEqual([labels[0]]);
    expect(labelsForTerm('elevacoe', labels)).toEqual([labels[1]]);
    expect(labelsForTerm('de', labels)).toEqual([]);
  });
});
