/** Windrow logomark: snow ridges with the cleared lane beneath. */
export function WindrowMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#1c3050" />
      <path d="M6 22 L13 10 L16 16 L19 10 L26 22" fill="none" stroke="#f4f7fa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 25.5 H27" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}
