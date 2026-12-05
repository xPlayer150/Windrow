/**
 * Shared button styles, so every action has the same height, padding and
 * selected state. One filled accent (primary) per area; settings and
 * secondary actions use the outline style.
 */
const BASE =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45'

export const BUTTON = {
  primary: `${BASE} bg-signal text-white enabled:hover:bg-[#185ccc]`,
  secondary: `${BASE} border border-ice bg-white text-navy enabled:hover:bg-frost`,
  /** Secondary button while its mode is on (e.g. placing a depot). */
  selected: `${BASE} border border-signal bg-signal-soft text-signal`,
  /** Text-only action inside a section header. */
  link: 'text-xs font-medium text-signal hover:underline disabled:cursor-default disabled:text-steel disabled:no-underline',
  /** Square icon-only button. */
  icon: 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-steel hover:bg-frost hover:text-navy',
} as const

/** Segmented tabs: the selected tab is a quiet filled chip, never a second accent. */
export const TAB = (selected: boolean) =>
  `h-7 rounded-md px-2.5 text-[13px] font-semibold ${selected ? 'bg-frost text-navy ring-1 ring-ice' : 'text-slate hover:bg-frost hover:text-navy'}`

/** Every icon uses lucide's default 2px stroke at this size. */
export const ICON = 'h-4 w-4 shrink-0'
