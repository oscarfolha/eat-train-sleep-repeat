/**
 * Minimal Jest mock for react-native-reanimated 4. The official mock crashes
 * under Jest in 4.7 (`setCSSEventHandler` in JSReanimated), so animations
 * render as plain views and values apply immediately.
 * Add an export here when the app starts using a new Reanimated API.
 */
import { forwardRef, type ComponentType } from 'react';
import { ScrollView, Text, View } from 'react-native';

/** Layout animations: any builder chain (`.delay().duration()...`) returns itself. */
function builder(): unknown {
  const target = () => undefined;
  const proxy: unknown = new Proxy(target, { get: () => () => proxy });
  return proxy;
}

function createAnimatedComponent<P extends object>(Component: ComponentType<P>) {
  const Animated = forwardRef<
    unknown,
    P & { animatedProps?: Partial<P>; entering?: unknown; exiting?: unknown; layout?: unknown }
  >(function Animated({ animatedProps, entering: _e, exiting: _x, layout: _l, ...rest }, ref) {
    const Any = Component as ComponentType<Record<string, unknown>>;
    return <Any {...rest} {...animatedProps} ref={ref} />;
  });
  return Animated;
}

const Animated = {
  View: createAnimatedComponent(View),
  Text: createAnimatedComponent(Text),
  ScrollView: createAnimatedComponent(ScrollView),
  createAnimatedComponent,
};

export default Animated;
export { createAnimatedComponent };

export const FadeIn = builder();
export const FadeInDown = builder();
export const FadeInRight = builder();
export const FadeOut = builder();
export const FadeOutLeft = builder();
export const FadeInUp = builder();
export const FadeOutUp = builder();
export const ZoomIn = builder();
export const SlideInDown = builder();
export const LinearTransition = builder();

const identity = (t: number) => t;
export const Easing = {
  linear: identity,
  cubic: identity,
  out: () => identity,
  in: () => identity,
  inOut: () => identity,
};

export function useSharedValue<T>(initial: T) {
  return { value: initial };
}
export const withTiming = <T,>(value: T) => value;
export const withSpring = <T,>(value: T) => value;
export const useAnimatedStyle = <T,>(factory: () => T) => factory();
export const useAnimatedProps = <T,>(factory: () => T) => factory();
