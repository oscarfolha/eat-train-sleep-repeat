import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestTimerBanner } from '@/components/train/RestTimerBanner';
import { SetRow } from '@/components/train/SetRow';
import { Button, Card, Chip, Icon, Screen, SectionHeader, Text, TextField } from '@/components/ui';
import {
  addSet,
  bestE1rmBefore,
  finishSession,
  getSession,
  SESSION_NOTE_MAX,
  setExerciseSkipped,
  setSessionNote,
  toggleSet,
  type SessionExerciseDetail,
} from '@/data/sessions';
import { useLiveQuery } from '@/db/live';
import { extendRest, remainingSec, startRest, type RestState } from '@/domain/restTimer';
import { personalRecordSets } from '@/domain/strength';
import { useBurnBody, SESSION_TABLES } from '@/hooks/useTraining';
import { localizedFoodName, useT } from '@/i18n';
import { cancelRestOver, scheduleRestOver } from '@/services/notifications';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

const REST_STEP_SEC = 15;

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessionId = Number(id);
  const valid = Number.isInteger(sessionId) && sessionId > 0;
  const session = useLiveQuery(
    () => (valid ? (getSession(sessionId) ?? null) : null),
    [...SESSION_TABLES, 'exercises'],
    [sessionId, valid],
  );
  const s = useStyles();
  const t = useT();
  const insets = useSafeAreaInsets();
  const body = useBurnBody();
  const units = useSettings((st) => st.unitSystem);
  const rest = useRestTimer(sessionId);
  const c = useTheme();
  // Earlier bests only change when another session finishes, so key on the exercises.
  const exerciseKey = session?.exercises.map((e) => e.exerciseId).join(',') ?? '';
  const previousBest = useLiveQuery(
    () => bestE1rmBefore(sessionId, exerciseKey ? exerciseKey.split(',').map(Number) : []),
    ['workout_sessions', 'session_exercises'],
    [sessionId, exerciseKey],
  );

  if (!session) return null;

  const records = personalRecordSets(
    session.exercises
      .filter((e) => !e.skipped)
      .map((e) => ({
        exerciseId: e.exerciseId,
        sets: e.sets.map((x) => ({
          id: x.id,
          reps: x.reps,
          weightKg: x.weightKg,
          completed: x.completedAt !== null,
        })),
      })),
    previousBest,
  );

  const finish = () => {
    rest.stop();
    finishSession(session.id, body);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  return (
    <View style={s.root}>
      <Stack.Screen options={{ title: session.workoutName }} />
      <Screen nativeHeader contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}>
        {session.status === 'done' ? (
          <Chip label={t('session.doneBadge')} icon="check" selected />
        ) : null}
        {records.size > 0 ? (
          <View style={s.prs} testID="session-prs">
            <Icon name="trophy" size={18} color={c.accentInk} />
            <Text variant="bodyStrong" color={c.accentInk}>
              {t('session.prs', { count: records.size })}
            </Text>
          </View>
        ) : null}
        {session.exercises.length === 0 ? <Text tone="muted">{t('session.empty')}</Text> : null}
        {session.exercises.map((e) => (
          <ExerciseBlock
            key={e.id}
            exercise={e}
            units={units}
            records={records}
            onSetToggled={(completed) => {
              if (completed && e.restSec > 0) rest.start(e.restSec);
            }}
          />
        ))}
        <Button
          label={t('session.addExercise')}
          icon="add"
          variant="secondary"
          onPress={() => router.push(`/exercise/picker?mode=add&sessionId=${session.id}`)}
          testID="session-add-exercise"
        />
        <SessionNote key={session.id} sessionId={session.id} note={session.note} />
        <Button
          label={t('session.finish')}
          icon="check"
          size="lg"
          onPress={finish}
          testID="session-finish"
          style={s.finish}
        />
      </Screen>
      {rest.remaining > 0 ? (
        <RestTimerBanner
          remaining={rest.remaining}
          onSkip={rest.stop}
          onPlus={rest.extend}
          bottom={insets.bottom + space.lg}
        />
      ) : null}
    </View>
  );
}

/** Free text about the session, saved when the field loses focus. */
function SessionNote({ sessionId, note }: { sessionId: number; note: string | null }) {
  const t = useT();
  const [draft, setDraft] = useState(note ?? '');
  return (
    <View>
      <SectionHeader title={t('session.note')} />
      <TextField
        testID="session-note"
        accessibilityLabel={t('session.note')}
        placeholder={t('session.notePlaceholder')}
        value={draft}
        onChangeText={setDraft}
        onBlur={() => setSessionNote(sessionId, draft)}
        onSubmitEditing={() => setSessionNote(sessionId, draft)}
        maxLength={SESSION_NOTE_MAX}
        returnKeyType="done"
      />
    </View>
  );
}

function ExerciseBlock({
  exercise: e,
  units,
  records,
  onSetToggled,
}: {
  exercise: SessionExerciseDetail;
  units: 'metric' | 'imperial';
  records: ReadonlySet<number>;
  onSetToggled: (completed: boolean) => void;
}) {
  const s = useStyles();
  const t = useT();
  const locale = useSettings((st) => st.locale);
  const badge = e.skipped
    ? t('session.skipped')
    : e.origin === 'swapped'
      ? t('session.swapped')
      : e.origin === 'added'
        ? t('session.added')
        : null;

  return (
    <Card style={[s.exercise, e.skipped && s.skipped]}>
      <View style={s.exerciseHead}>
        <View style={s.flex}>
          <Text variant="headline">{localizedFoodName(e.exercise, locale)}</Text>
          {badge ? (
            <Text variant="caption" tone="muted">
              {badge}
            </Text>
          ) : null}
        </View>
        <Button
          label={t('session.swap')}
          icon="swap"
          size="sm"
          variant="ghost"
          onPress={() => router.push(`/exercise/picker?mode=swap&sessionExerciseId=${e.id}`)}
          testID={`session-ex-${e.id}-swap`}
        />
        <Button
          label={e.skipped ? t('session.unskip') : t('session.skip')}
          icon={e.skipped ? 'undo' : 'skip'}
          size="sm"
          variant="ghost"
          onPress={() => setExerciseSkipped(e.id, !e.skipped)}
          testID={`session-ex-${e.id}-skip`}
        />
      </View>
      {e.skipped
        ? null
        : e.sets.map((set, i) => (
            <SetRow
              key={set.id}
              set={set}
              index={i}
              tracking={e.exercise.tracking}
              units={units}
              record={records.has(set.id)}
              onToggled={(completed) => {
                toggleSet(set.id);
                onSetToggled(completed);
              }}
            />
          ))}
      {e.skipped ? null : (
        <Button
          label={t('session.addSet')}
          icon="add"
          size="sm"
          variant="ghost"
          onPress={() => addSet(e.id)}
          testID={`session-ex-${e.id}-add-set`}
        />
      )}
    </Card>
  );
}

/**
 * Rest countdown kept as an end time, so it stays right after the phone
 * sleeps. In the background the OS gets a "rest over" alert instead.
 */
function useRestTimer(sessionId: number) {
  const [state, setState] = useState<RestState>(null);
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);
  const remaining = remainingSec(state, now);

  useEffect(() => {
    stateRef.current = state;
    if (!state) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (remainingSec(state, at) === 0) {
        setState(null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'background') {
        const left = remainingSec(stateRef.current, Date.now());
        if (left > 0) scheduleRestOver(sessionId, left).catch(() => undefined);
      } else if (appState === 'active') {
        cancelRestOver(sessionId).catch(() => undefined);
        setNow(Date.now());
      }
    });
    return () => sub.remove();
  }, [sessionId]);

  return {
    remaining,
    start: (sec: number) => {
      const at = Date.now();
      setNow(at);
      setState(startRest(at, sec));
    },
    extend: () => setState((prev) => extendRest(prev, REST_STEP_SEC)),
    stop: () => setState(null),
  };
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    exercise: { gap: space.sm },
    skipped: { opacity: 0.6 },
    exerciseHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    finish: { marginTop: space.lg },
    prs: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.md,
      borderRadius: radius.lg,
      backgroundColor: c.accent,
    },
  }),
);
