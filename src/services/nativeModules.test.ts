import { requireOptionalNativeModule } from 'expo';
import { TurboModuleRegistry } from 'react-native';

import { hasExpoModule, hasTurboModule } from './nativeModules';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

afterEach(() => jest.restoreAllMocks());

it('finds Expo modules without throwing when they are missing', () => {
  jest.mocked(requireOptionalNativeModule).mockReturnValueOnce({}).mockReturnValueOnce(null);
  expect(hasExpoModule('ExpoWidgets')).toBe(true);
  expect(hasExpoModule('ExpoWidgets')).toBe(false);
});

it('finds Turbo modules without throwing when they are missing', () => {
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValueOnce({}).mockReturnValueOnce(null);
  expect(hasTurboModule('NitroModules')).toBe(true);
  expect(hasTurboModule('NitroModules')).toBe(false);
});
