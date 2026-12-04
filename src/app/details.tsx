import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  Button,
  Card,
  Divider,
  Icon,
  Screen,
  SectionHeader,
  Segmented,
  Text,
  TextField,
} from '@/components/ui';
import {
  ACTIVITY_LEVELS,
  bmi,
  bodyFormFrom,
  cmToFtIn,
  parseBodyForm,
  PROTEIN_RANGE,
  type BodyFormField,
  type BodyFormInput,
  type Sex,
  type UnitSystem,
} from '@/domain/body';
import { useGoalColor } from '@/components/BodyDetailsCard';
import { WeightChart } from '@/components/WeightChart';
import { logWeighIn } from '@/data/weighIns';
import { toISODate } from '@/domain/time';
import { useBodyDetails } from '@/hooks/useBodyDetails';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { makeStyles, radius, space, useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function DetailsScreen() {
  const s = useStyles();
  const t = useT();
  const details = useBodyDetails();
  const [editing, setEditing] = useState(details.profile === null);

  return (
    <Screen nativeHeader>
      {details.profile && !editing ? (
        <Results details={details} onEdit={() => setEditing(true)} />
      ) : (
        <BodyForm onSaved={() => setEditing(false)} />
      )}
      <Text variant="caption" tone="faint" style={s.method}>
        {t('details.method')}
      </Text>
    </Screen>
  );
}

type Details = ReturnType<typeof useBodyDetails>;

function Results({ details, onEdit }: { details: Details; onEdit: () => void }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const goalColor = useGoalColor();
  const units = useSettings((st) => st.unitSystem);
  if (!details.profile) return null;
  const { verdict, average, profile } = details;
  const protein = details.proteinPerKg;

  return (
    <Animated.View entering={FadeIn.duration(250)} style={s.stack}>
      {verdict && average ? (
        <View style={s.hero} testID="details-verdict">
          <LinearGradient
            colors={c.heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Text variant="overline" tone="muted">
            {t('details.plan')}
          </Text>
          <Text variant="display" color={goalColor(verdict.goal)} testID="details-goal">
            {t(`details.goal.${verdict.goal}`)}
          </Text>
          <Text variant="body" tone="muted">
            {t(`details.goalHint.${verdict.goal}`)}
          </Text>
          <View style={s.heroStats}>
            <Stat label={t('details.gap')} value={f.energyDelta(verdict.deltaKcal)} />
            <Stat label={t('details.weekly')} value={f.bodyWeight(verdict.weeklyKg, true)} />
          </View>
          {verdict.aggressive ? (
            <View style={s.warning}>
              <Icon name="info" size={14} color={c.warning} />
              <Text variant="caption" color={c.warning} style={s.flex}>
                {t('details.aggressive')}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Card>
          <Text variant="body" tone="muted">
            {t('details.noPlan')}
          </Text>
        </Card>
      )}

      <Card style={s.card}>
        {average ? (
          <>
            <Line label={t('details.planAverage')} value={f.energy(average.kcal)} strong />
            <Divider />
          </>
        ) : null}
        <Line
          label={
            details.maintenanceSource === 'measured'
              ? t('details.maintenanceMeasured')
              : t('details.maintenance')
          }
          value={f.energy(details.maintenance)}
          strong
          testID="details-maintenance"
        />
        {details.maintenanceSource === 'measured' ? (
          <Line label={t('details.formula')} value={f.energy(details.formula)} />
        ) : null}
        <Line label={t('details.bmr')} value={f.energy(details.bmr)} />
        <AdaptiveNote adaptive={details.weight.adaptive} />
        <Divider />
        {protein !== null ? (
          <View style={s.proteinBlock}>
            <Line
              label={t('details.protein')}
              value={`${f.number(protein)} g/kg`}
              valueColor={
                protein >= PROTEIN_RANGE.min && protein <= PROTEIN_RANGE.max
                  ? c.accentText
                  : undefined
              }
            />
            <Text variant="caption" tone="faint">
              {t('details.proteinHint')}
            </Text>
          </View>
        ) : null}
        <Line label={t('details.bmi')} value={f.number(bmi(profile))} />
      </Card>

      {details.templates.some((tp) => tp.verdict) ? (
        <>
          <SectionHeader title={t('details.perTemplate')} />
          <Card style={s.card}>
            {details.templates.map((tp, i) =>
              tp.verdict ? (
                <View key={tp.id} style={s.templateRow} testID={`details-template-${i}`}>
                  <View style={[s.dot, { backgroundColor: tp.color }]} />
                  <Text variant="bodyStrong" style={s.flex} numberOfLines={1}>
                    {tp.name}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {f.energy(tp.dayMacros.kcal)}
                  </Text>
                  <View style={[s.pill, { borderColor: goalColor(tp.verdict.goal) }]}>
                    <Text variant="caption" color={goalColor(tp.verdict.goal)}>
                      {t(`details.goal.${tp.verdict.goal}`)}
                    </Text>
                  </View>
                </View>
              ) : null,
            )}
          </Card>
        </>
      ) : null}

      <WeightSection weight={details.weight} />

      <SectionHeader title={t('details.body')} />
      <Card style={s.card}>
        <Line label={t('details.heightLabel')} value={heightText(profile.heightCm, units, f)} />
        <Line label={t('details.weightLabel')} value={f.bodyWeight(profile.weightKg)} />
        <Line label={t('details.activity')} value={t(`details.activity.${profile.activity}`)} />
        <Button
          label={t('details.edit')}
          icon="edit"
          variant="secondary"
          size="sm"
          onPress={onEdit}
          testID="details-edit"
        />
      </Card>
    </Animated.View>
  );
}

function AdaptiveNote({ adaptive }: { adaptive: Details['weight']['adaptive'] }) {
  const t = useT();
  const text = adaptive.ok
    ? t('details.measuredHint', { days: adaptive.days, logged: adaptive.loggedDays })
    : adaptive.reason === 'implausible'
      ? t('details.adaptive.implausible')
      : t(`details.adaptive.${adaptive.reason}`, { count: adaptive.daysNeeded });
  return (
    <Text variant="caption" tone="faint" testID="details-adaptive">
      {text}
    </Text>
  );
}

function WeightSection({ weight }: { weight: Details['weight'] }) {
  const s = useStyles();
  const t = useT();
  const f = useFormat();
  const { latest, trend, weekChange, points } = weight;
  return (
    <>
      <SectionHeader title={t('weight.title')} />
      <Card style={s.card} testID="details-weight-card">
        {latest && trend !== null ? (
          <>
            <View style={s.heroStats}>
              <Stat label={t('weight.latest')} value={f.bodyWeight(latest.weightKg)} />
              <Stat label={t('weight.trend')} value={f.bodyWeight(trend)} />
              {weekChange !== null ? (
                <Stat label={t('weight.weekChange')} value={f.bodyWeight(weekChange, true)} />
              ) : null}
            </View>
            <WeightChart points={points} />
          </>
        ) : (
          <Text variant="body" tone="muted">
            {t('weight.empty')}
          </Text>
        )}
        <Button
          label={t('weight.log')}
          icon="add"
          variant="secondary"
          size="sm"
          onPress={() => router.push('/log/weight')}
          testID="details-log-weight"
        />
      </Card>
    </>
  );
}

function heightText(cm: number, units: UnitSystem, f: ReturnType<typeof useFormat>) {
  if (units === 'metric') return `${f.number(cm)} cm`;
  const { ft, inches } = cmToFtIn(cm);
  return `${ft} ft ${inches} in`;
}

function Stat({ label, value }: { label: string; value: string }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Text variant="number">{value}</Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

function Line({
  label,
  value,
  strong,
  valueColor,
  testID,
}: {
  label: string;
  value: string;
  strong?: boolean;
  valueColor?: string;
  testID?: string;
}) {
  const s = useStyles();
  return (
    <View style={s.line} testID={testID}>
      <Text
        variant={strong ? 'bodyStrong' : 'body'}
        tone={strong ? undefined : 'muted'}
        style={s.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'number' : 'bodyStrong'} color={valueColor}>
        {value}
      </Text>
    </View>
  );
}

function BodyForm({ onSaved }: { onSaved: () => void }) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const profile = useSettings((st) => st.bodyProfile);
  const units = useSettings((st) => st.unitSystem);
  const update = useSettings((st) => st.update);
  const [form, setForm] = useState<BodyFormInput>(() => bodyFormFrom(profile, units));
  const [errors, setErrors] = useState<BodyFormField[]>([]);
  const set = (patch: Partial<BodyFormInput>) => setForm((prev) => ({ ...prev, ...patch }));

  const switchUnits = (next: UnitSystem) => {
    if (next === units) return;
    // Convert what was typed, when it is valid; otherwise start the fields over.
    const parsed = parseBodyForm(form, units, new Date());
    update({ unitSystem: next });
    setForm(
      parsed.ok
        ? bodyFormFrom(parsed.value, next)
        : { ...form, height: '', heightIn: '', weight: '' },
    );
    setErrors([]);
  };

  const save = () => {
    const parsed = parseBodyForm(form, units, new Date());
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors([]);
    // A new or changed weight is also today's weigh-in (it feeds the trend).
    if (profile?.weightKg !== parsed.value.weightKg) {
      logWeighIn(toISODate(new Date()), parsed.value.weightKg);
    }
    update({ bodyProfile: parsed.value });
    onSaved();
  };

  const err = (field: BodyFormField) =>
    errors.includes(field) ? t(`details.invalid.${field}`) : undefined;

  return (
    <View style={s.stack}>
      <SectionHeader title={t('details.body')} />
      <Card style={s.card}>
        <Text variant="overline" tone="muted">
          {t('details.units')}
        </Text>
        <Segmented<UnitSystem>
          value={units}
          onChange={switchUnits}
          options={[
            { value: 'metric', label: t('details.metric') },
            { value: 'imperial', label: t('details.imperial') },
          ]}
        />
        {units === 'metric' ? (
          <TextField
            label={t('details.height')}
            value={form.height}
            onChangeText={(height) => set({ height })}
            keyboardType="decimal-pad"
            maxLength={5}
            error={err('height')}
            testID="details-height"
          />
        ) : (
          <View style={s.pair}>
            <View style={s.flex}>
              <TextField
                label={t('details.heightFt')}
                value={form.height}
                onChangeText={(height) => set({ height })}
                keyboardType="number-pad"
                maxLength={1}
                error={err('height')}
                testID="details-height"
              />
            </View>
            <View style={s.flex}>
              <TextField
                label={t('details.heightIn')}
                value={form.heightIn}
                onChangeText={(heightIn) => set({ heightIn })}
                keyboardType="number-pad"
                maxLength={2}
                testID="details-height-in"
              />
            </View>
          </View>
        )}
        <TextField
          label={units === 'metric' ? t('details.weightKg') : t('details.weightLb')}
          value={form.weight}
          onChangeText={(weight) => set({ weight })}
          keyboardType="decimal-pad"
          maxLength={5}
          error={err('weight')}
          testID="details-weight"
        />
        <TextField
          label={t('details.birthYear')}
          value={form.birthYear}
          onChangeText={(birthYear) => set({ birthYear })}
          keyboardType="number-pad"
          maxLength={4}
          error={err('birthYear')}
          testID="details-birth-year"
        />
        <Text variant="overline" tone="muted">
          {t('details.sex')}
        </Text>
        <Segmented<Sex>
          value={form.sex}
          onChange={(sex) => set({ sex })}
          options={[
            { value: 'male', label: t('details.sex.male') },
            { value: 'female', label: t('details.sex.female') },
          ]}
        />
        {errors.map((field) => (
          <Text key={field} variant="caption" tone="danger">
            {t(`details.invalid.${field}`)}
          </Text>
        ))}
      </Card>

      <SectionHeader title={t('details.activity')} />
      <Card style={s.activities}>
        {ACTIVITY_LEVELS.map((level, i) => {
          const active = form.activity === level;
          return (
            <View key={level}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => set({ activity: level })}
                testID={`details-activity-${level}`}
                style={s.activity}>
                <View style={s.flex}>
                  <Text variant="bodyStrong">{t(`details.activity.${level}`)}</Text>
                  <Text variant="caption" tone="muted">
                    {t(`details.activityHint.${level}`)}
                  </Text>
                </View>
                <View style={[s.radio, active && { borderColor: c.accent }]}>
                  {active ? <View style={[s.radioDot, { backgroundColor: c.accent }]} /> : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </Card>

      <Button
        label={t('details.save')}
        icon="check"
        size="lg"
        onPress={save}
        testID="details-save"
      />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stack: { gap: space.lg },
    card: { gap: space.md },
    flex: { flex: 1 },
    hero: {
      borderRadius: radius.xl,
      overflow: 'hidden',
      padding: space.xl,
      gap: space.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderStrong,
    },
    heroStats: { flexDirection: 'row', gap: space.xl, marginTop: space.md },
    stat: { gap: 2 },
    warning: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
    line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    proteinBlock: { gap: 4 },
    templateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    dot: { width: 8, height: 8, borderRadius: 4 },
    pill: {
      borderWidth: 1,
      borderRadius: radius.pill,
      paddingHorizontal: space.sm,
      paddingVertical: 2,
    },
    pair: { flexDirection: 'row', gap: space.md },
    activities: { paddingVertical: space.xs },
    activity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.md,
    },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioDot: { width: 10, height: 10, borderRadius: 5 },
    method: { marginTop: space.xl },
  }),
);
