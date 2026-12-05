import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestTimerBanner } from '@/components/train/RestTimerBanner';
import { SetRow } from '@/components/train/SetRow';
import { Button, Card, Chip, Screen, Text } from '@/components/ui';
import {
  addSet,
  finishSession,
  getSession,
  setExerciseSkipped,
  toggleSet,
  type SessionExerciseDetail,
} from '@/data/sessions';
import { useLiveQuery } from '@/db/live';
import { extendRest, remainingSec, startRest, type RestState } from '@/domain/restTimer';
import { useBurnBody, SESSION_TABLES } from '@/hooks/useTraining';
import { localizedFoodName, useT } from '@/i18n';
import { cancelRestOver, scheduleRestOver } from '@/services/notifications';
import { useSettings } from '@/stores/settings';
import { makeStyles, space } from '@/theme';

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

  if (!session) return null;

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
        {session.exercises.length === 0 ? <Text tone="muted">{t('session.empty')}</Text> : null}
        {session.exercises.map((e) => (
          <ExerciseBlock
            key={e.id}
            exercise={e}
            units={units}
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

function ExerciseBlock({
  exercise: e,
  units,
  onSetToggled,
}: {
  exercise: SessionExerciseDetail;
  units: 'metric' | 'imperial';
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

const useStyles = makeStyles(() =>
  StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    exercise: { gap: space.sm },
    skipped: { opacity: 0.6 },
    exerciseHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    finish: { marginTop: space.lg },
  }),
);
