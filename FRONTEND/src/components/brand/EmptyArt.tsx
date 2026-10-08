/** Line illustration reused across empty states. */
export function EmptyArt({ className = 'size-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" focusable="false">
      <rect x="16" y="58" width="88" height="44" rx="10" fill="#ffffff" stroke="#d4d4d8" strokeWidth="3" />
      <path d="M16 72h88" stroke="#e4e4e7" strokeWidth="3" />
      <path
        d="M44 58 56 52c2.5 6 12 6 14.5 0L82 58l10 16-11 5v19H45V79l-11-5 10-16Z"
        fill="#f4f4f5"
        stroke="#a1a1aa"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M56 52c2.5 6 12 6 14.5 0" fill="none" stroke="#a1a1aa" strokeWidth="3" strokeLinecap="round" />
      <path d="M30 40c6-8 14-12 24-12" fill="none" stroke="#d4d4d8" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 28v6M38 28h6" fill="none" stroke="#d4d4d8" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
