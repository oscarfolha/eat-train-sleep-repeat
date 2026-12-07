import { NativeTabs } from 'expo-router/native-tabs';

import { useT } from '@/i18n';
import { fonts, useTheme } from '@/theme';

export default function TabsLayout() {
  const c = useTheme();
  const t = useT();
  return (
    <NativeTabs
      backgroundColor={c.bgElevated}
      tintColor={c.accentText}
      indicatorColor={c.accentSoft}
      labelStyle={{ fontFamily: fonts.bodyBold }}
      // Every tab shows its name (Android hides inactive labels by default; Week and Plans look alike).
      labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="index" testID="tab-today">
        <NativeTabs.Trigger.Label>{t('tab.today')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sun.max.fill" md="today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="week" testID="tab-week">
        <NativeTabs.Trigger.Label>{t('tab.week')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="plans" testID="tab-plans">
        <NativeTabs.Trigger.Label>{t('tab.plans')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="fork.knife" md="restaurant" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="train" testID="tab-train">
        <NativeTabs.Trigger.Label>{t('tab.train')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dumbbell.fill" md="fitness_center" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings" testID="tab-settings">
        <NativeTabs.Trigger.Label>{t('tab.settings')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
