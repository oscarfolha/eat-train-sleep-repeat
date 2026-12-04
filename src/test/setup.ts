/**
 * Global Jest setup (see `setupFiles` in jest.config.js).
 * Native-only modules get mocks here so any test can render UI.
 * Reanimated is mapped to `src/test/reanimatedMock.tsx` in jest.config.js.
 */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));

/**
 * expo-camera: no camera in Jest. Tests drive the scanner through the typed
 * barcode field; `cameraMock` lets a test grant permission or fire a scan.
 */
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  const state: {
    granted: boolean;
    request: jest.Mock;
    onScan: ((result: { data: string }) => void) | null;
  } = {
    granted: false,
    request: jest.fn(async () => ({ granted: true })),
    onScan: null,
  };
  return {
    cameraMock: state,
    useCameraPermissions: () => [{ granted: state.granted }, state.request],
    CameraView: (props: { onBarcodeScanned?: (result: { data: string }) => void }) => {
      state.onScan = props.onBarcodeScanned ?? null;
      return React.createElement(View, { testID: 'camera-view' });
    },
  };
});
