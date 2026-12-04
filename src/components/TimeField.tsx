import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { parseHHMM, toHHMM } from '@/domain/time';
import { useFormat } from '@/hooks/useFormat';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Icon, Text } from './ui';

/** Big tappable time pill; native dialog on Android, inline spinner on iOS. */
export function TimeField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (hhmm: string) => void;
  label: string;
}) {
  const c = useTheme();
  const s = useStyles();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const { hours, minutes } = parseHHMM(value);
  const date = new Date(2000, 0, 1, hours, minutes);
  const is24Hour = !/am|pm/i.test(new Date(2000, 0, 1, 13).toLocaleTimeString(f.tag));

  const apply = (d?: Date) => {
    if (d) onChange(toHHMM(d.getHours(), d.getMinutes()));
  };

  const press = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: date,
        mode: 'time',
        is24Hour,
        onChange: (event, d) => event.type === 'set' && apply(d),
      });
    } else {
      setOpen((o) => !o);
    }
  };

  return (
    <View style={s.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${f.time(value)}`}
        onPress={press}
        style={({ pressed }) => [s.pill, open && s.pillOpen, pressed && { opacity: 0.8 }]}>
        <Icon name="clock" size={18} color={c.accentText} />
        <Text variant="title">{f.time(value)}</Text>
      </Pressable>
      {open && Platform.OS === 'ios' ? (
        <DateTimePicker
          value={date}
          mode="time"
          display="spinner"
          locale={f.tag}
          minuteInterval={5}
          themeVariant={c.scheme}
          onChange={(_, d) => apply(d)}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    wrap: { gap: space.sm },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      alignSelf: 'flex-start',
      paddingHorizontal: space.xl,
      height: 56,
      borderRadius: radius.lg,
      backgroundColor: c.cardHigh,
    },
    pillOpen: { borderWidth: 1, borderColor: c.accent },
  }),
);
