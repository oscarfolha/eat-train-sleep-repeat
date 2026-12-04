import { router } from 'expo-router';

import type { ItemTarget } from '@/data/plans';

/** Open the food picker; the picked food is added at `target`. */
export function openPicker(target: ItemTarget) {
  const id =
    target.kind === 'newGroup'
      ? target.mealId
      : target.kind === 'newOption'
        ? target.groupId
        : target.optionId;
  router.push({ pathname: '/food/picker', params: { kind: target.kind, id: String(id) } });
}
