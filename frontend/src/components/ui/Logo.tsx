import logoMark from '../../assets/logo-mark.svg'
import './Logo.css'

interface LogoProps {
  size?: 'md' | 'sm'
  href?: string
}

export default function Logo({ size = 'md', href = '#top' }: LogoProps) {
  return (
    <a
      className={size === 'sm' ? 'logo logo--sm' : 'logo'}
      href={href}
      aria-label="Book&Plan — на главную"
    >
      <img className="logo__mark" src={logoMark} alt="" width="30" height="34" />
      <span>Book&amp;Plan</span>
    </a>
  )
}
