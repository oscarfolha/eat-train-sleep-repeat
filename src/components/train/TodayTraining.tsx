import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { plannedItems } from '@/components/train/WorkoutCard';
import { Button, Card, Icon, SectionHeader, Text } from '@/components/ui';
import { quickDone, startSession, undoDone, type DayStatus } from '@/data/sessions';
import { workoutKcal } from '@/domain/training';
import { useFormat } from '@/hooks/useFormat';
import { useBurnBody, useWorkouts } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { makeStyles, space, useTheme } from '@/theme';

/** Today's planned workouts and any off-plan sessions. Nothing on a rest day. */
export function TodayTraining({ date, status }: { date: string; status: DayStatus }) {
  const s = useStyles();
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  const body = useBurnBody();
  const byId = new Map(useWorkouts().map((w) => [w.id, w]));
  const planned = status.assigned.flatMap((id) => byId.get(id) ?? []);

  if (planned.length === 0 && status.offPlan.length === 0) return null;

  const sessionOf = (workoutId: number) =>
    status.sessions.find((x) => x.workoutId === workoutId && x.status !== 'skipped');

  const toggle = (workoutId: number) => {
    Haptics.selectionAsync();
    const done = status.sessions.find((x) => x.workoutId === workoutId && x.status === 'done');
    if (done) undoDone(done.id);
    else quickDone(date, workoutId, body);
  };

  const open = (workoutId: number) => {
    const running = sessionOf(workoutId);
    const id = running?.status === 'in_progress' ? running.id : startSession(date, workoutId);
    router.push(`/session/${id}`);
  };

  return (
    <View testID="today-training" style={s.section}>
      <SectionHeader title={t('today.training')} />
      <Card style={s.card}>
        {planned.map((w) => {
          const done = status.doneIds.includes(w.id);
          const session = sessionOf(w.id);
          const running = session?.status === 'in_progress';
          // Regression: a done row showed the planned estimate, not what the session burned,
          // so it disagreed with the summary above.
          const kcal = done
            ? (session?.kcal ?? null)
            : w.items.length > 0 && body
              ? workoutKcal(plannedItems(w), body)
              : null;
          const meta = [
            done ? t('train.done') : running ? t('train.inProgress') : null,
            body && kcal ? t('train.kcalEstimate', { energy: f.energy(kcal) }) : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <View key={w.id} style={s.row} testID={`today-workout-${w.id}`}>
              <Pressable
                testID={`today-workout-${w.id}-check`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={
                  done
                    ? t('train.undoDone', { name: w.name })
                    : t('train.markDone', { name: w.name })
                }
                hitSlop={8}
                onPress={() => toggle(w.id)}
                style={[s.check, done ? s.checkDone : { borderColor: w.color }]}>
                {done ? <Icon name="check" size={16} color={c.accentInk} /> : null}
              </Pressable>
              <View style={s.flex}>
                <Text variant="bodyStrong">{w.name}</Text>
                {meta ? (
                  <Text variant="caption" tone={done ? 'accent' : 'muted'}>
                    {meta}
                  </Text>
                ) : null}
              </View>
              {!done ? (
                <Button
                  label={running ? t('train.resume') : t('train.start')}
                  size="sm"
                  onPress={() => open(w.id)}
                  testID={`today-workout-${w.id}-start`}
                />
              ) : null}
            </View>
          );
        })}
        {status.offPlan.map((x) => (
          <Pressable
            key={x.id}
            testID={`today-session-${x.id}`}
            accessibilityRole="button"
            onPress={() => router.push(`/session/${x.id}`)}
            style={s.row}>
            <Icon name="flame" size={20} color={c.textMuted} />
            <View style={s.flex}>
              <Text variant="bodyStrong">{x.workoutName}</Text>
              <Text variant="caption" tone="muted">
                {[
                  t('train.offPlan'),
                  x.status === 'done' ? t('train.done') : t('train.inProgress'),
                  body && x.kcal ? t('train.kcalEstimate', { energy: f.energy(x.kcal) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={c.textFaint} />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    section: { gap: space.sm },
    card: { gap: space.md },
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    check: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkDone: { backgroundColor: c.accent, borderColor: c.accent },
  }),
);
