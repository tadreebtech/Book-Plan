/**
 * Logo — brand mark + wordmark.
 * The default mark is the calendar SVG from `data_icon/`.
 * The `badge` variant (green square with a white "B") is used only by the
 * catalog page, as shown in its design file.
 */

import logoMark from '../../assets/logo-mark.svg'
import './Logo.css'

/** Logo size: `md` in the header, `sm` in the footer. */
export type LogoSize = 'md' | 'sm'

/** Visual variant of the mark. */
export type LogoVariant = 'mark' | 'badge'

export interface LogoProps {
  size?: LogoSize
  variant?: LogoVariant
}

export default function Logo({ size = 'md', variant = 'mark' }: LogoProps) {
  const classes = ['logo', size === 'sm' && 'logo--sm', variant === 'badge' && 'logo--badge']
    .filter(Boolean)
    .join(' ')

  return (
    <a className={classes} href="#top" aria-label="Book&Plan — на главную">
      {variant === 'badge' ? (
        <span className="logo__mark logo__badge" aria-hidden="true">
          B
        </span>
      ) : (
        <img className="logo__mark" src={logoMark} alt="" width="30" height="34" />
      )}
      <span>Book&amp;Plan</span>
    </a>
  )
}
