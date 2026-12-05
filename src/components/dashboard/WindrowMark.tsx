import { memo } from 'react'
import { BRAND, LETTERS, LOGO_BOX, MARK_BOX, MARK_INK, MARK_SKY } from './logoPaths'

interface LogoProps {
  className?: string
  /** 'dark' draws the ink in white for dark backgrounds. */
  on?: 'light' | 'dark'
}

/** Windrow logo: the mark plus the WINDROW wordmark. */
function WindrowLogoInner({ className = 'h-5 w-auto', on = 'dark' }: LogoProps) {
  const ink = on === 'dark' ? BRAND.white : BRAND.navy
  return (
    <svg viewBox={`${LOGO_BOX.x} ${LOGO_BOX.y} ${LOGO_BOX.w} ${LOGO_BOX.h}`} className={className} role="img" aria-label="Windrow">
      {MARK_SKY.map((d) => (
        <path key={d} d={d} fill={BRAND.sky} />
      ))}
      {MARK_INK.map((d) => (
        <path key={d} d={d} fill={ink} />
      ))}
      <g fill={ink} fillRule="evenodd">
        {LETTERS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  )
}

/** Logomark only. */
function WindrowMarkInner({ className = 'h-6 w-auto', on = 'dark' }: LogoProps) {
  const ink = on === 'dark' ? BRAND.white : BRAND.navy
  return (
    <svg viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}`} className={className} aria-hidden="true">
      {MARK_SKY.map((d) => (
        <path key={d} d={d} fill={BRAND.sky} />
      ))}
      {MARK_INK.map((d) => (
        <path key={d} d={d} fill={ink} />
      ))}
    </svg>
  )
}

export const WindrowLogo = memo(WindrowLogoInner)

export const WindrowMark = memo(WindrowMarkInner)
