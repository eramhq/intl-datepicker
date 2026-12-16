/**
 * Localized labels for every visible / accessible string in the component.
 *
 * Resolution order: English defaults ← locale defaults ← user overrides.
 * English ships inline; other locales are opt-in via `intl-datepicker/labels/{lang}`,
 * mirroring the calendar plugin pattern. `intl-datepicker/full` registers all of them.
 */

export const DEFAULT_LABELS_EN = Object.freeze({
  // Buttons / footer
  today: 'Today',
  clear: 'Clear',
  clearDate: 'Clear date',
  // Date + time (`time` attribute): "Today" becomes "Now"; Done closes.
  now: 'Now',
  done: 'Done',
  time: 'Time',
  hour: 'Hour',
  minute: 'Minute',
  second: 'Second',
  dayPeriod: 'AM/PM',
  // Dialog / regions
  datePicker: 'Date picker',
  rangePresets: 'Date range presets',
  calendarNavigation: 'Calendar navigation',
  monthSelection: 'Month selection',
  yearSelection: 'Year selection',
  // Navigation
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  previousDecade: 'Previous 20 years',
  nextDecade: 'Next 20 years',
  selectMonth: 'Select month',
  selectYear: 'Select year',
  weekNumber: 'Week number',
  // Day cell state, appended to the day's accessible name
  selected: 'selected',
  rangeStart: 'range start',
  rangeEnd: 'range end',
  // Live-region announcement for a completed range or week
  rangeSelected: '{start} to {end}',
  // Typed input (allow-input). {format} is a pattern like "MM/DD/YYYY";
  // {example} is a sample date in the active calendar and numerals.
  formatHint: 'Format: {format}',
  invalidDate: 'Enter a date like {example}',
  dateUnavailable: 'This date is not available',
  // Validation. {date} is the formatted min/max.
  pleaseSelectDate: 'Please select a date',
  dateTooEarly: 'Date must be {date} or later',
  dateTooLate: 'Date must be {date} or earlier',
  // Range rules. {nights} is a formatted `nights` count, e.g. "2 nights".
  rangeTooShort: 'Choose at least {nights}',
  rangeTooLong: 'Choose at most {nights}',
  rangeUnavailable: 'The range includes unavailable dates',
  rangeIncomplete: 'Select an end date',
  minNightsHint: 'Minimum stay: {nights}',
  maxNightsHint: 'Maximum: {nights}',
  // A string, or plural forms keyed by Intl.PluralRules category. {n} is the
  // count in the picker's numerals.
  nights: { one: '{n} night', other: '{n} nights' },
});

const labelRegistry = new Map();
const labelListeners = new Set();

export function onLabelsRegister(fn) {
  labelListeners.add(fn);
}

/**
 * Register a built-in label set for a language code (e.g. 'fa', 'ar', 'he').
 * Side-effect imports in `intl-datepicker/labels/{lang}` call this.
 */
export function registerLabels(lang, labels) {
  labelRegistry.set(lang, Object.freeze({ ...labels }));
  for (const fn of labelListeners) fn(lang);
}

export function resolveLabels(locale, userOverrides) {
  const lang = (locale || 'en').toLowerCase().split('-')[0];
  const localeDefaults = lang === 'en' ? DEFAULT_LABELS_EN : labelRegistry.get(lang);
  const merged = { ...DEFAULT_LABELS_EN };
  if (localeDefaults) Object.assign(merged, localeDefaults);
  if (userOverrides && typeof userOverrides === 'object') {
    for (const [k, v] of Object.entries(userOverrides)) {
      // Plural labels (like `nights`) also take an object of plural forms.
      if ((typeof v === 'string' && v.length > 0) || (typeof v?.other === 'string' && typeof DEFAULT_LABELS_EN[k] === 'object')) merged[k] = v;
    }
  }
  return merged;
}

/**
 * Fill a plural label (a string, or forms keyed by plural category) for `n`,
 * using the picker's PluralRules and number formatter.
 */
export function fillPlural(label, n, fmt) {
  const form = typeof label === 'string' ? label : label[fmt.plural.select(n)] ?? label.other;
  return fillLabel(form, { n: fmt.number.format(n) });
}

/**
 * Replace `{name}` placeholders in a label with values.
 */
export function fillLabel(label, values) {
  return label.replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));
}
