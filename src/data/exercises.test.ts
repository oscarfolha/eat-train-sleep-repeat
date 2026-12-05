import { db } from '@/db/client';
import { workoutExercises, workouts } from '@/db/schema';
import { ExerciseInUseError } from '@/domain/limits';
import { validateExerciseForm } from '@/domain/validation';
import { resetTestDb } from '@/test/db';

import {
  createUserExercise,
  deleteUserExercise,
  getExercise,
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

describe('validateExerciseForm', () => {
  it('requires a name', () => {
    const r = validateExerciseForm(draft('  '));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.name).toBe('nameTooShort');
  });

  it('cleans the name and keeps valid muscles only', () => {
    const r = validateExerciseForm(draft('  Cable   fly ', { primaryMuscles: ['chest', 'wings'] }));
    expect(r).toEqual({ ok: true, value: draft('Cable fly') });
  });
});
