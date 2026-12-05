import { initials } from '../validation'

export function Avatar({ name, email, url, size = 32 }: { name: string; email?: string; url: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) }
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" />
  return (
    <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-brand-sky font-semibold text-navy-deep" aria-hidden="true">
      {initials(name, email)}
    </span>
  )
}
