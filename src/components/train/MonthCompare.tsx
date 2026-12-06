import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Chip, Icon, Text } from '@/components/ui';
import { useFormat } from '@/hooks/useFormat';
import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

type Which = 'a' | 'b';

/** Two month pickers, "A → B". Only months with data are offered. */
export function MonthCompare({
  months,
  a,
  b,
  onChange,
}: {
  /** Newest first. */
  months: readonly string[];
  a: string;
  b: string;
  onChange: (which: Which, month: string) => void;
}) {
  const s = useStyles();
  const c = useTheme();
  const t = useT();
  const f = useFormat();
  const [open, setOpen] = useState<Which | null>(null);

  const picker = (which: Which, value: string) => (
    <Pressable
      testID={`history-month-${which}`}
      accessibilityRole="button"
      accessibilityState={{ expanded: open === which }}
      accessibilityLabel={t(which === 'a' ? 'history.pickA' : 'history.pickB', {
        month: f.month(value),
      })}
      onPress={() => setOpen(open === which ? null : which)}
      style={[s.picker, open === which && s.pickerOpen]}>
      <Text variant="bodyStrong">{f.month(value)}</Text>
      <Icon name={open === which ? 'chevronUp' : 'chevronDown'} size={16} color={c.textMuted} />
    </Pressable>
  );

  return (
    <View style={s.root}>
      <View style={s.row}>
        {picker('a', a)}
        <Icon name="chevronRight" size={18} color={c.textFaint} />
        {picker('b', b)}
      </View>
      {open ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.chips}>
          {months.map((m) => (
            <Chip
              key={m}
              label={f.month(m)}
              selected={m === (open === 'a' ? a : b)}
              onPress={() => {
                onChange(open, m);
                setOpen(null);
              }}
              testID={`history-month-${open}-${m}`}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { gap: space.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    picker: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: space.md,
      paddingHorizontal: space.lg,
      borderRadius: radius.md,
      backgroundColor: c.card,
    },
    pickerOpen: { borderWidth: 1, borderColor: c.accent },
    chips: { gap: space.sm },
  }),
);
