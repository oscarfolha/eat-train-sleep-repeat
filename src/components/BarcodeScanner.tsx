import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { makeStyles, radius, space, useTheme } from '@/theme';

import { Button, IconButton, Text, TextField } from './ui';

/** Retail barcodes: EAN-13/8, UPC-A/E. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

/**
 * Full-screen barcode scanner over the food picker. The camera reports a code
 * once; `busy` and `message` come from the lookup the parent runs. A typed
 * barcode works too (no camera, emulators, damaged labels).
 */
export function BarcodeScanner({
  onCode,
  onClose,
  busy,
  message,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
  busy: boolean;
  message: string | null;
}) {
  const c = useTheme();
  const s = useStyles();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const last = useRef<string | null>(null);

  const onScanned = ({ data }: BarcodeScanningResult) => {
    // The camera fires many times per second: report each code once.
    if (busy || data === last.current) return;
    last.current = data;
    onCode(data);
  };

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(150)}
      style={[
        s.root,
        { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.lg },
      ]}>
      <View style={s.header}>
        <Text variant="title">{t('food.scanTitle')}</Text>
        <IconButton icon="close" label={t('common.cancel')} onPress={onClose} testID="scan-close" />
      </View>

      <View style={s.viewfinder}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
            onBarcodeScanned={busy ? undefined : onScanned}
          />
        ) : (
          <View style={s.permission}>
            <Text tone="muted" align="center">
              {t('food.scanPermission')}
            </Text>
            <Button
              label={t('food.scanAllow')}
              icon="barcode"
              variant="secondary"
              onPress={() => requestPermission()}
              testID="scan-allow"
            />
          </View>
        )}
        {permission?.granted ? <View style={s.frame} pointerEvents="none" /> : null}
      </View>

      {busy ? (
        <View style={s.status}>
          <ActivityIndicator color={c.accent} />
          <Text tone="muted">{t('food.scanSearching')}</Text>
        </View>
      ) : message ? (
        <Text tone="danger" style={s.status} testID="scan-message">
          {message}
        </Text>
      ) : (
        <Text variant="caption" tone="muted" style={s.status}>
          {t('food.scanHint')}
        </Text>
      )}

      <View style={s.manual}>
        <View style={s.flex}>
          <TextField
            label={t('food.scanManual')}
            value={manual}
            onChangeText={(v) => setManual(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={14}
            testID="scan-code"
          />
        </View>
        <Button
          label={t('food.scanLookup')}
          disabled={busy || manual.length < 6}
          onPress={() => {
            last.current = manual;
            onCode(manual);
          }}
          testID="scan-lookup"
        />
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: {
      ...StyleSheet.absoluteFill,
      backgroundColor: c.bgElevated,
      paddingHorizontal: space.xl,
      gap: space.lg,
    },
    flex: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    viewfinder: {
      flex: 1,
      maxHeight: 360,
      borderRadius: radius.xl,
      overflow: 'hidden',
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      position: 'absolute',
      width: '72%',
      height: 120,
      borderRadius: radius.md,
      borderWidth: 2,
      borderColor: c.accent,
    },
    permission: { alignItems: 'center', gap: space.md, padding: space.xl },
    status: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 24 },
    manual: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  }),
);
