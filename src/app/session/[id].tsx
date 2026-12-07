import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestTimerBanner } from '@/components/train/RestTimerBanner';
import { SetRow } from '@/components/train/SetRow';
import {
  Button,
  Card,
  Chip,
  Icon,
  ProgressBar,
  Screen,
  SectionHeader,
  Text,
  TextField,
} from '@/components/ui';
import {
  addSet,
  applyWeightToOpenSets,
  sessionHints,
  type ExerciseHint,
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
import {
  formatElapsed,
  lastTimeSummary,
  overloadSuggestion,
  personalRecordSets,
  sessionProgress,
  usesWeight,
} from '@/domain/strength';
import { useFormat } from '@/hooks/useFormat';
import { useBurnBody, SESSION_TABLES } from '@/hooks/useTraining';
import { localizedFoodName, useT } from '@/i18n';
import { writeWorkout } from '@/services/health';
import { cancelRestOver, scheduleRestOver } from '@/services/notifications';
import { endRestActivity, startRestActivity } from '@/services/widgets';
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
  const healthSync = useSettings((st) => st.healthSync);
  const c = useTheme();
  const rest = useRestTimer(sessionId, session?.workoutName ?? '', t('session.rest'));
  // The phone stays on while a workout is open, so the timer and sets stay in view.
  useKeepAwake();
  const hints = useLiveQuery(
    () => (valid ? sessionHints(sessionId) : new Map<number, ExerciseHint>()),
    [...SESSION_TABLES, 'workout_exercises'],
    [sessionId, valid],
  );
  const elapsed = useElapsed(session?.startedAt ?? null, session?.status === 'in_progress');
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

  const progress = sessionProgress(
    session.exercises.map((e) => ({
      skipped: e.skipped,
      sets: e.sets.map((x) => ({ completed: x.completedAt !== null })),
    })),
  );

  const finish = () => {
    rest.stop();
    const wasOpen = session.status === 'in_progress';
    finishSession(session.id, body);
    if (healthSync && wasOpen) {
      const done = getSession(session.id);
      writeWorkout({
        start: session.startedAt,
        end: done?.completedAt ?? new Date(),
        kcal: done?.kcal ?? null,
        title: session.workoutName,
        strength: session.exercises.some((e) => e.exercise.tracking === 'reps'),
      }).catch(() => undefined);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  return (
    <View style={s.root}>
      <Stack.Screen options={{ title: session.workoutName }} />
      <Screen
        nativeHeader
        // Room for the rest banner, so the last set and the buttons never hide under it.
        contentContainerStyle={{ paddingBottom: insets.bottom + (rest.remaining > 0 ? 200 : 120) }}>
        {session.status === 'done' ? (
          <Chip label={t('session.doneBadge')} icon="check" selected />
        ) : (
          <Card style={s.summary} testID="session-summary">
            <View style={s.summaryRow}>
              <View style={s.flex}>
                <Text variant="overline" tone="muted">
                  {t('session.elapsed')}
                </Text>
                <Text variant="numberLarge" style={s.elapsed} testID="session-elapsed">
                  {formatElapsed(elapsed)}
                </Text>
              </View>
              <View style={s.summarySets}>
                <Text variant="overline" tone="muted">
                  {t('session.setsLabel')}
                </Text>
                <Text variant="number" testID="session-progress">
                  {t('session.setsDone', { done: progress.done, total: progress.total })}
                </Text>
              </View>
              <Button
                label={t('session.finishShort')}
                icon="check"
                size="sm"
                onPress={finish}
                testID="session-finish-top"
              />
            </View>
            <ProgressBar
              progress={progress.total > 0 ? progress.done / progress.total : 0}
              color={c.accent}
              height={5}
            />
          </Card>
        )}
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
            hint={hints.get(e.id)}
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
  hint,
  units,
  records,
  onSetToggled,
}: {
  exercise: SessionExerciseDetail;
  hint: ExerciseHint | undefined;
  units: 'metric' | 'imperial';
  records: ReadonlySet<number>;
  onSetToggled: (completed: boolean) => void;
}) {
  const s = useStyles();
  const t = useT();
  const c = useTheme();
  const f = useFormat();
  const locale = useSettings((st) => st.locale);
  const loaded = usesWeight(e.exercise.equipment);
  const last = hint
    ? lastTimeSummary(hint.last, f.bodyWeight, (n) => t('session.minutes', { count: n }))
    : null;
  const openSets = e.sets.filter((x) => x.completedAt === null);
  const suggestion =
    hint && e.exercise.tracking === 'reps' && openSets.length > 0
      ? overloadSuggestion(hint.last, hint.targetReps, units)
      : null;
  // Hide the suggestion once every open set already uses that weight or more.
  const showSuggestion =
    suggestion !== null && openSets.some((x) => (x.weightKg ?? 0) < suggestion.weightKg - 1e-6);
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
      {!e.skipped && last ? (
        <Text variant="caption" tone="muted" testID={`session-ex-${e.id}-last`}>
          {t('session.lastTime', { sets: last })}
        </Text>
      ) : null}
      {!e.skipped && showSuggestion && suggestion ? (
        <View style={s.overload} testID={`session-ex-${e.id}-overload`}>
          <Icon name="flame" size={14} color={c.accentText} />
          <Text variant="caption" style={s.flex}>
            {t('session.overload', { weight: f.bodyWeight(suggestion.weightKg) })}
          </Text>
          <Button
            label={t('session.overloadApply')}
            size="sm"
            variant="secondary"
            onPress={() => {
              Haptics.selectionAsync();
              applyWeightToOpenSets(e.id, suggestion.weightKg);
            }}
            testID={`session-ex-${e.id}-overload-apply`}
          />
        </View>
      ) : null}
      {e.skipped
        ? null
        : e.sets.map((set, i) => (
            <SetRow
              key={set.id}
              set={set}
              index={i}
              tracking={e.exercise.tracking}
              loaded={loaded}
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
/** Seconds since the session started, ticking once a second while it is open. */
function useElapsed(startedAt: Date | null, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return startedAt ? Math.max(0, (now - startedAt.getTime()) / 1000) : 0;
}

function useRestTimer(sessionId: number, workoutName: string, label: string) {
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
        endRestActivity().catch(() => undefined);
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
      const next = startRest(at, sec);
      setState(next);
      if (next) startRestActivity({ workout: workoutName, label, endsAt: next.endsAt });
    },
    extend: () =>
      setState((prev) => {
        const next = extendRest(prev, REST_STEP_SEC);
        if (next) startRestActivity({ workout: workoutName, label, endsAt: next.endsAt });
        return next;
      }),
    stop: () => {
      setState(null);
      endRestActivity().catch(() => undefined);
    },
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
    summary: { gap: space.md },
    summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    summarySets: { alignItems: 'flex-end' },
    elapsed: { fontSize: 30, lineHeight: 34, fontVariant: ['tabular-nums'] },
    overload: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.sm,
      borderRadius: radius.md,
      backgroundColor: c.accentSoft,
    },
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
