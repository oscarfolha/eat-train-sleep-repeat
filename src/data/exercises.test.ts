import { db } from '@/db/client';
import { workoutExercises, workouts } from '@/db/schema';
import { ExerciseInUseError } from '@/domain/limits';
import { validateExerciseForm } from '@/domain/validation';
import { seedIfNeeded } from '@/db/seed';
import { resetTestDb } from '@/test/db';

import {
  createUserExercise,
  deleteUserExercise,
  exerciseImage,
  getCreditGroups,
  getExercise,
  getExerciseCredits,
  imageCredit,
  isExerciseUsed,
  searchExercises,
  updateUserExercise,
} from './exercises';

beforeEach(resetTestDb);

const draft = (name: string, over: object = {}) => ({
  name,
  category: 'chest' as const,
  tracking: 'reps' as const,
  primaryMuscles: ['chest' as const],
  ...over,
});

describe('user exercises', () => {
  it('creates, reads and updates', () => {
    const id = createUserExercise(draft('Cable fly'));
    expect(getExercise(id)).toMatchObject({
      name: 'Cable fly',
      source: 'user',
      category: 'chest',
      met: 5,
      images: [],
    });
    updateUserExercise(id, draft('Low cable fly', { category: 'cardio', tracking: 'time' }));
    expect(getExercise(id)).toMatchObject({ name: 'Low cable fly', tracking: 'time', met: 7 });
  });

  it('cannot be deleted while a workout uses it', () => {
    const id = createUserExercise(draft('Cable fly'));
    const workoutId = db
      .insert(workouts)
      .values({ name: 'Push', color: 'lime' })
      .returning({ id: workouts.id })
      .get().id;
    db.insert(workoutExercises).values({ workoutId, exerciseId: id, sortOrder: 0 }).run();
    expect(isExerciseUsed(id)).toBe(true);
    expect(() => deleteUserExercise(id)).toThrow(ExerciseInUseError);
  });

  it('deletes an unused one', () => {
    const id = createUserExercise(draft('Cable fly'));
    deleteUserExercise(id);
    expect(getExercise(id)).toBeUndefined();
  });
});

describe('searchExercises', () => {
  it('matches accent- and case-insensitively, prefix first', () => {
    createUserExercise(draft('Incline press'));
    createUserExercise(draft('Press sentado'));
    expect(searchExercises('PRESS').map((x) => x.name)).toEqual(['Press sentado', 'Incline press']);
  });

  it('treats LIKE wildcards literally', () => {
    createUserExercise(draft('Squat'));
    expect(searchExercises('50%_')).toEqual([]);
  });

  it('filters by category and muscle', () => {
    createUserExercise(draft('Bench press'));
    createUserExercise(
      draft('Treadmill', { category: 'cardio', tracking: 'time', primaryMuscles: ['calves'] }),
    );
    expect(searchExercises('', { category: 'cardio' }).map((x) => x.name)).toEqual(['Treadmill']);
    expect(searchExercises('', { muscle: 'chest' }).map((x) => x.name)).toEqual(['Bench press']);
  });
});

describe('searchExercises in the app language and English', () => {
  const labels = [
    { field: 'muscle' as const, key: 'chest' as const, texts: ['Peito', 'Chest'] },
    { field: 'category' as const, key: 'chest' as const, texts: ['Peito', 'Chest'] },
    { field: 'equipment' as const, key: 'kettlebell', texts: ['Kettlebell'] },
  ];
  const names = (query: string, locale: 'pt' | 'de' = 'pt') =>
    searchExercises(query, {}, { locale, labels }).map((x) => x.name);

  beforeEach(() => seedIfNeeded());

  it('puts the exact English name first', () => {
    expect(names('hip thrust')[0]).toBe('Hip Thrust');
    expect(names('Elevação pélvica')).toContain('Hip Thrust');
  });

  it('finds other names people use', () => {
    expect(names('RDL')).toContain('Romanian Deadlift');
  });

  it('does not match names in the other languages', () => {
    expect(names('Beinpresse', 'de').length).toBeGreaterThan(0);
    expect(names('Beinpresse', 'pt')).toEqual([]);
    expect(searchExercises('Beinpresse').length).toBeGreaterThan(0);
  });

  it('understands muscles and equipment in both languages', () => {
    const byLabel = names('peito kettlebell');
    expect(byLabel.length).toBeGreaterThan(0);
    expect(names('chest kettlebell').length).toBeGreaterThanOrEqual(byLabel.length);
  });

  it('lists the whole library, not only the first rows', () => {
    expect(names('').length).toBeGreaterThan(900);
    expect(searchExercises('', {}, { limit: 5 })).toHaveLength(5);
  });
});

describe('validateExerciseForm', () => {
  it('requires a name', () => {
    const r = validateExerciseForm(draft('  '));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.name).toBe('nameTooShort');
  });

  it('rejects an unknown category or tracking', () => {
    const r = validateExerciseForm(
      draft('Sled', { category: 'wings', tracking: 'laps' }) as unknown as Parameters<
        typeof validateExerciseForm
      >[0],
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual({ category: 'outOfRange', tracking: 'outOfRange' });
  });

  // The error message promises "at least 2 characters", like foods.
  it('rejects a one-letter name', () => {
    expect(validateExerciseForm(draft(' X ')).ok).toBe(false);
  });

  it('cleans the name and keeps valid muscles only', () => {
    const r = validateExerciseForm(draft('  Cable   fly ', { primaryMuscles: ['chest', 'wings'] }));
    expect(r).toEqual({ ok: true, value: draft('Cable fly') });
  });
});

describe('getCreditGroups', () => {
  it('groups credits per exercise with its names, sorted by name', async () => {
    await seedIfNeeded();
    const groups = getCreditGroups();
    expect(groups.length).toBeGreaterThan(100);
    const names = groups.map((g) => g.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const g of groups.slice(0, 50)) {
      expect(g.authors.length).toBeGreaterThan(0);
      expect(new Set(g.authors).size).toBe(g.authors.length);
      expect(g.licences.length).toBeGreaterThan(0);
      expect(g.sourceUrl).toMatch(/^https:\/\/wger\.de\//);
    }
  });
});

describe('photos and credits', () => {
  it('finds the credit of a photo', () => {
    const withPhoto = getExerciseCredits().find((c) => c.imageKey !== null)!;
    expect(imageCredit(withPhoto.imageKey!)).toEqual(withPhoto);
    expect(exerciseImage(withPhoto.imageKey!)).not.toBeNull();
    expect(imageCredit('nope/0')).toBeUndefined();
  });

  it('has no credit groups before the library is seeded', () => {
    expect(getCreditGroups()).toEqual([]);
  });
});

describe('equipment filter', () => {
  it('matches exercises that use the equipment', async () => {
    await seedIfNeeded();
    const rows = searchExercises('', { equipment: 'kettlebell' });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.equipment.includes('kettlebell'))).toBe(true);
  });
});
