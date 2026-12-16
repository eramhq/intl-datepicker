// Tests for UX, accessibility, performance, import-order, parser strictness,
// readonly, theming, and event-semantics improvements.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { CalendarDate, PersianCalendar } from '@internationalized/date';
import { createFormatters } from './utils/format.js';
import { isoWeekToCalendarDate, parseValueForType } from './core/state.js';
import { resolveRelativeDate } from './utils/common.js';
import { getCalendar, registerCalendar } from './core/locale.js';
import { registerLabels } from './core/labels.js';

beforeAll(async () => {
  await import('./intl-datepicker.js');
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function makePicker(attrs = {}, parent = document.body) {
  const el = document.createElement('intl-datepicker');
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v === true ? '' : v);
  }
  parent.appendChild(el);
  return el;
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => Array.from(el.shadowRoot.querySelectorAll(sel));
const day = (el, iso) => $(el, `.idp-day[data-iso="${iso}"]`);
const isPanelOpen = (el) => !$(el, '.idp-calendar').hidden;

describe('performance optimizations', () => {
  it('caches Intl formatters across instances and availability updates', () => {
    const a = createFormatters('en-US', 'gregory', null, 'sun', null);
    const b = createFormatters('en-US', 'gregory', null, 'sun', null);
    expect(a).toBe(b);

    const p1 = makePicker({ locale: 'en-US', value: '2026-03-10' });
    const p2 = makePicker({ locale: 'en-US', value: '2026-03-15' });
    expect(p1._fmt).toBe(p2._fmt);

    const beforeFmt = p1._fmt;
    p1.setAttribute('disabled-dates', '["2026-03-12"]');
    expect(p1._fmt).toBe(beforeFmt);
  });

  it('moves keyboard focus within the same month in place without rebuilding the DOM', () => {
    const el = makePicker({ inline: true, value: '2026-03-10', locale: 'en-US' });
    const mar10 = day(el, '2026-03-10');
    const mar11 = day(el, '2026-03-11');
    mar10.focus();

    mar10.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true }));

    // Exact same DOM nodes: no innerHTML teardown.
    expect(day(el, '2026-03-10')).toBe(mar10);
    expect(day(el, '2026-03-11')).toBe(mar11);
    expect(mar10.tabIndex).toBe(-1);
    expect(mar11.tabIndex).toBe(0);
    expect(el.shadowRoot.activeElement).toBe(mar11);
  });

  it('re-renders and navigates when arrow keys cross into the next month', () => {
    const el = makePicker({ inline: true, value: '2026-03-31', locale: 'en-US' });
    const navs = [];
    el.addEventListener('intl-navigate', (e) => navs.push(e.detail));
    const mar31 = day(el, '2026-03-31');
    mar31.focus();

    mar31.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true }));

    expect($(el, '#idp-title-0').textContent).toBe('April 2026');
    expect(el.shadowRoot.activeElement.dataset.iso).toBe('2026-04-01');
    expect(navs).toHaveLength(1);
    expect(navs[0].direction).toBe('forward');
  });
});

describe('UX and accessibility fixes', () => {
  it('Escape in month/year view inside a date popup returns to days without closing', () => {
    const el = makePicker({ value: '2026-03-15', 'no-animation': true });
    el.open();
    expect(isPanelOpen(el)).toBe(true);

    $(el, '[data-action="show-months"]').click();
    const monthCell = $(el, '.idp-month-cell.selected');
    expect(monthCell).not.toBeNull();

    monthCell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(isPanelOpen(el)).toBe(true);
    expect($(el, 'table.idp-grid')).not.toBeNull();

    // Pressing Escape again from the day grid closes the popup.
    day(el, '2026-03-15').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(isPanelOpen(el)).toBe(false);
  });

  it('Escape in a type="month" popup closes the popup directly', () => {
    const el = makePicker({ type: 'month', value: '2026-03', 'no-animation': true });
    el.open();
    const monthCell = $(el, '.idp-month-cell.selected');
    monthCell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(isPanelOpen(el)).toBe(false);
  });

  it('shows live range preview during keyboard navigation', () => {
    const el = makePicker({ type: 'range', value: '2026-03-10', inline: true, 'min-nights': '2' });
    const start = day(el, '2026-03-10');
    start.focus();

    // 1 night (blocked by min-nights=2): no range preview.
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true }));
    expect($$(el, '.idp-day.in-range')).toHaveLength(0);

    // 2 nights (Mar 12): previews Mar 10–12.
    day(el, '2026-03-11').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true }));
    expect($$(el, '.idp-day.in-range').map(b => b.dataset.iso)).toEqual(['2026-03-10', '2026-03-11', '2026-03-12']);
    expect(day(el, '2026-03-10').classList.contains('range-start')).toBe(true);
    expect(day(el, '2026-03-12').classList.contains('range-end')).toBe(true);
  });

  it('places range-start on earlier day and range-end on later day when hovering backwards', () => {
    const el = makePicker({ type: 'range', value: '2026-03-15', inline: true });
    day(el, '2026-03-12').dispatchEvent(new MouseEvent('mouseover', { bubbles: true, composed: true }));
    expect(day(el, '2026-03-12').classList.contains('range-start')).toBe(true);
    expect(day(el, '2026-03-15').classList.contains('range-end')).toBe(true);
    expect(day(el, '2026-03-13').classList.contains('in-range')).toBe(true);
  });

  it('aria-disables Today button when today is not selectable', () => {
    const el = makePicker({ inline: true, min: '2099-01-01', value: '2099-01-15' });
    expect($(el, '[data-action="today"]').getAttribute('aria-disabled')).toBe('true');

    const ok = makePicker({ inline: true });
    expect($(ok, '[data-action="today"]').hasAttribute('aria-disabled')).toBe(false);
  });

  it('disables out-of-range months in dropdown caption layout', () => {
    const el = makePicker({
      inline: true, 'caption-layout': 'dropdown',
      value: '2026-06-15', min: '2026-04-01', max: '2026-08-31',
    });
    const options = [...$(el, '.idp-month-dropdown').options];
    // Jan, Feb, Mar (0, 1, 2) disabled; Apr..Aug (3..7) enabled; Sep..Dec (8..11) disabled.
    expect(options[2].disabled).toBe(true);
    expect(options[3].disabled).toBe(false);
    expect(options[7].disabled).toBe(false);
    expect(options[8].disabled).toBe(true);
  });

  it('aria-disables prev/next decade buttons at min/max bounds in year view', () => {
    const el = makePicker({
      type: 'year', inline: true,
      value: '2026', min: '2021', max: '2035',
    });
    expect($(el, '[data-action="prev-decade"]').getAttribute('aria-disabled')).toBe('true');
    expect($(el, '[data-action="next-decade"]').getAttribute('aria-disabled')).toBe('true');
  });

  it('clears allow-input error as soon as the user starts typing again without wiping input text', () => {
    const el = makePicker({ 'allow-input': true, locale: 'en-US', value: '2026-03-15' });
    const input = $(el, '.idp-input');
    input.value = 'bad';
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect($(el, '#idp-error').hidden).toBe(false);

    // User starts typing a fix.
    input.value = '03/16';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect($(el, '#idp-error').hidden).toBe(true);
    expect(input.value).toBe('03/16');
  });

  it('enforces readonly across inline clicks, open(), time selects, presets, and external inputs', () => {
    document.body.innerHTML = '<input id="ext-ro">';
    const ext = document.getElementById('ext-ro');

    const popup = makePicker({ readonly: true, for: 'ext-ro', value: '2026-03-15', 'no-animation': true });
    popup.open();
    expect(isPanelOpen(popup)).toBe(false);
    ext.click();
    expect(isPanelOpen(popup)).toBe(false);
    ext.dispatchEvent(new FocusEvent('focus'));
    expect(isPanelOpen(popup)).toBe(false);

    const inline = makePicker({ inline: true, readonly: true, value: '2026-03-15' });
    day(inline, '2026-03-16').click();
    $(inline, '[data-action="clear"]').click();
    expect(inline.value).toBe('2026-03-15');

    // Programmatic assignment still works on readonly, matching native inputs.
    inline.value = '2026-03-20';
    expect(inline.value).toBe('2026-03-20');

    const timed = makePicker({ inline: true, readonly: true, time: true, value: '2026-03-15T10:00' });
    expect($(timed, 'select[data-action="time-hour"]').disabled).toBe(true);
  });

  it('reflects the theme property and attribute', () => {
    const el = makePicker();
    expect(el.theme).toBeNull();
    el.theme = 'dark';
    expect(el.getAttribute('theme')).toBe('dark');
    el.theme = null;
    expect(el.hasAttribute('theme')).toBe(false);
  });

  it('cancels a pending post-select close timer if reopened within CLOSE_DELAY', () => {
    vi.useFakeTimers();
    const el = makePicker({ value: '2026-03-10', 'no-animation': true });
    el.open();
    day(el, '2026-03-12').click();
    // Immediately close and reopen before CLOSE_DELAY (150ms) elapses.
    el.close();
    el.open();
    vi.advanceTimersByTime(200);
    expect(isPanelOpen(el)).toBe(true);
  });
});

describe('import order, parser strictness, external input, and events', () => {
  it('auto-upgrades mounted pickers when a calendar or label pack is registered later', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = makePicker({ calendar: 'late-persian', locale: 'xx-XX', value: '2024-03-20', inline: true });
    // Initially fell back to Gregorian & English.
    expect(el.calendarValue.year).toBe(2024);
    expect($(el, '[data-action="today"]').textContent).toBe('Today');

    // Register calendar and labels AFTER mount.
    registerCalendar('late-persian', () => new PersianCalendar());
    expect(el.calendarValue.year).toBe(1403);
    expect(el.calendarValue.month).toBe(1);
    expect(el.calendarValue.day).toBe(1);

    registerLabels('xx', { today: 'LateToday' });
    expect($(el, '[data-action="today"]').textContent).toBe('LateToday');
  });

  it('rejects impossible ISO weeks, extra range segments, and clamped preset dates', () => {
    const greg = getCalendar('gregory');
    expect(isoWeekToCalendarDate(2025, 53, greg)).toBeNull();
    expect(isoWeekToCalendarDate(2026, 53, greg)).not.toBeNull();

    expect(parseValueForType('2026-03-01/2026-03-02/extra', 'range', greg, 'en-US', 'sun')).toBeNull();
    expect(resolveRelativeDate('2026-02-31', greg, null, null)).toBeNull();
    expect(resolveRelativeDate('2026-02-28', greg, null, null)).toEqual(new CalendarDate(2026, 2, 28));
  });

  it('syncs an initial host value into an empty external for-input on mount', () => {
    document.body.innerHTML = '<input id="ext-init">';
    const ext = document.getElementById('ext-init');
    const el = makePicker({ for: 'ext-init', locale: 'en-US', value: '2026-03-15' });
    expect(ext.value).toBe(el.displayValue);
    expect(ext.value).toBe('03/15/2026');
  });

  it('emits intl-select on reselection but only emits intl-change when value actually changes', () => {
    const el = makePicker({ inline: true, value: '2026-03-15' });
    const selects = [];
    const changes = [];
    el.addEventListener('intl-select', (e) => selects.push(e.detail.value));
    el.addEventListener('intl-change', (e) => changes.push(e.detail.value));

    day(el, '2026-03-15').click();
    expect(selects).toEqual(['2026-03-15']);
    expect(changes).toEqual([]);

    day(el, '2026-03-16').click();
    expect(selects).toEqual(['2026-03-15', '2026-03-16']);
    expect(changes).toEqual(['2026-03-16']);

    // Same rule for re-clicking an active preset.
    const range = makePicker({
      type: 'range', inline: true,
      presets: JSON.stringify([{ label: 'Fixed', value: '2026-03-01/2026-03-05' }]),
    });
    const rSelects = [];
    const rChanges = [];
    range.addEventListener('intl-select', (e) => rSelects.push(e.detail.value));
    range.addEventListener('intl-change', (e) => rChanges.push(e.detail.value));
    $(range, '.idp-preset-btn').click();
    $(range, '.idp-preset-btn').click();
    expect(rSelects).toHaveLength(2);
    expect(rChanges).toHaveLength(1);
  });
});
