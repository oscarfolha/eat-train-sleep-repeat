import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTemplates, useWeekPlan } from '@/hooks/usePlanData';
import { useWorkouts } from '@/hooks/useTraining';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Card, Icon, IconButton, ProgressBar, Text } from './ui';

interface Step {
  key: string;
  done: boolean;
  href: Href;
}

/** Today, first days: the few steps that make the app useful. Hides when done or dismissed. */
export function SetupChecklist() {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const dismissed = useSettings((st) => st.setupDismissed);
  const hasBody = useSettings((st) => st.bodyProfile !== null);
  const reminders = useSettings((st) => st.remindersEnabled);
  const update = useSettings((st) => st.update);
  const templates = useTemplates();
  const plan = useWeekPlan();
  const workouts = useWorkouts();

  const steps: Step[] = [
    { key: 'plan', done: templates.some((tp) => tp.meals.length > 0), href: '/plans' },
    { key: 'week', done: plan.size > 0, href: '/week' },
    { key: 'body', done: hasBody, href: '/details' },
    { key: 'workout', done: workouts.length > 0, href: '/train' },
    { key: 'reminders', done: reminders, href: '/settings' },
  ];
  const done = steps.filter((st) => st.done).length;
  if (dismissed || done === steps.length) return null;

  return (
    <Card style={s.card} testID="today-setup">
      <View style={s.head}>
        <View style={s.flex}>
          <Text variant="headline">{t('setup.title')}</Text>
          <Text variant="caption" tone="muted" testID="today-setup-progress">
            {t('setup.progress', { done, total: steps.length })}
          </Text>
        </View>
        <IconButton
          icon="close"
          label={t('setup.dismiss')}
          onPress={() => update({ setupDismissed: true })}
          testID="today-setup-dismiss"
        />
      </View>
      <ProgressBar progress={done / steps.length} color={c.accent} />
      {steps.map((st) => (
        <Pressable
          key={st.key}
          testID={`today-setup-${st.key}`}
          accessibilityRole="button"
          accessibilityState={{ checked: st.done }}
          onPress={() => router.navigate(st.href)}
          style={({ pressed }) => [s.row, pressed && s.pressed]}>
          <View style={[s.check, st.done && s.checkDone]}>
            {st.done ? <Icon name="check" size={12} color={c.accentInk} /> : null}
          </View>
          <Text variant="body" tone={st.done ? 'faint' : undefined} style={s.flex}>
            {t(`setup.${st.key}`)}
          </Text>
          {!st.done ? <Icon name="chevronRight" size={14} color={c.textFaint} /> : null}
        </Pressable>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { gap: space.md, marginBottom: space.xl },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
    pressed: { opacity: 0.7 },
    check: {
      width: 22,
      height: 22,
      borderRadius: radius.pill,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkDone: { backgroundColor: c.accent, borderColor: c.accent },
  }),
);
