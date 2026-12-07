/**
 * The sample plan offered on first run: two day templates built from the
 * built-in foods (by seed key), so a new user sees a working Today at once
 * and edits from there. Names are translation keys. Pure data.
 */

export interface SampleItem {
  /** Built-in food key (`foods.external_id`). */
  key: string;
  quantity: number;
}

export interface SampleMeal {
  /** Translation key of the meal name. */
  name: string;
  time: string;
  items: readonly SampleItem[];
  /** Second version of the meal (shows how versions work). */
  version?: readonly SampleItem[];
}

export interface SampleTemplate {
  name: string;
  color: string;
  meals: readonly SampleMeal[];
}

const breakfast: SampleMeal = {
  name: 'sample.breakfast',
  time: '08:00',
  items: [
    { key: 'oats', quantity: 60 },
    { key: 'milk-semi', quantity: 200 },
    { key: 'banana', quantity: 120 },
  ],
  version: [
    { key: 'egg-large', quantity: 2 },
    { key: 'bread-wholemeal', quantity: 60 },
    { key: 'orange', quantity: 150 },
  ],
};

export const SAMPLE_PLAN: readonly SampleTemplate[] = [
  {
    name: 'sample.trainingDay',
    color: '#C6F432',
    meals: [
      breakfast,
      {
        name: 'sample.lunch',
        time: '13:00',
        items: [
          { key: 'chicken-breast-cooked', quantity: 160 },
          { key: 'rice-basmati-cooked', quantity: 220 },
          { key: 'broccoli', quantity: 150 },
          { key: 'olive-oil', quantity: 10 },
        ],
      },
      {
        name: 'sample.snack',
        time: '17:00',
        items: [
          { key: 'yogurt-greek-plain', quantity: 170 },
          { key: 'almonds', quantity: 25 },
        ],
      },
      {
        name: 'sample.dinner',
        time: '20:30',
        items: [
          { key: 'salmon-cooked', quantity: 150 },
          { key: 'potato-boiled', quantity: 250 },
          { key: 'mixed-salad', quantity: 100 },
        ],
      },
    ],
  },
  {
    name: 'sample.restDay',
    color: '#7CC4FF',
    meals: [
      breakfast,
      {
        name: 'sample.lunch',
        time: '13:00',
        items: [
          { key: 'lentils-cooked', quantity: 200 },
          { key: 'tomato', quantity: 150 },
          { key: 'bread-sourdough', quantity: 50 },
        ],
      },
      {
        name: 'sample.dinner',
        time: '20:00',
        items: [
          { key: 'egg-large', quantity: 3 },
          { key: 'spinach', quantity: 100 },
          { key: 'cheese-feta', quantity: 30 },
        ],
      },
    ],
  },
];

/** Weekdays of the sample week: training Mon–Fri, rest at the weekend (Monday = 0). */
export const SAMPLE_WEEK: readonly (0 | 1)[] = [0, 0, 0, 0, 0, 1, 1];
