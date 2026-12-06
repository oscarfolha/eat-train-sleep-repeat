/** Props of the home screen widget and the rest timer Live Activity. Plain data only. */
export interface NextMealWidgetProps {
  /** "Lunch · 13:00", or the "all done" / "no plan" line. */
  title: string;
  /** "771 kcal" for the next meal; empty when none. */
  detail: string;
  /** "1,174 kcal left" or "2 of 4 meals". */
  footer: string;
  accent: string;
  text: string;
  muted: string;
  background: string;
}

export interface RestActivityProps {
  workout: string;
  label: string;
  /** End of the rest, ms since epoch. */
  endsAt: number;
  accent: string;
}
