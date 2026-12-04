import { router } from 'expo-router';

import type { ItemTarget } from '@/data/plans';

/** Where a picked food goes: into the plan tree, or the day's off-plan log. */
export type PickTarget = ItemTarget | { kind: 'log'; date: string };

/** Open the food picker; the picked food is added at `target`. */
export function openPicker(target: PickTarget) {
  const id =
    target.kind === 'log'
      ? target.date
      : target.kind === 'newGroup'
        ? target.mealId
        : target.kind === 'newOption'
          ? target.groupId
          : target.optionId;
  router.push({ pathname: '/food/picker', params: { kind: target.kind, id: String(id) } });
}
