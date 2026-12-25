/**
 * Is a native module part of this build? Ask before `require`-ing a package
 * that needs one. A `try/catch` around the `require` is not enough: Metro
 * reports an error thrown while a module loads to the global error handler
 * (red screen, error log) and returns `undefined`, so the `catch` never runs.
 */
import { requireOptionalNativeModule } from 'expo';
import { TurboModuleRegistry } from 'react-native';

export function hasExpoModule(name: string): boolean {
  return requireOptionalNativeModule(name) != null;
}

export function hasTurboModule(name: string): boolean {
  return TurboModuleRegistry.get(name) != null;
}
