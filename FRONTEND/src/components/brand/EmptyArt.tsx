/** Line illustration reused across empty states — a garment tag on twine. */
export function EmptyArt({ className = 'size-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" focusable="false">
      <path
        d="M60 14c-8-6-20-8-28-4"
        fill="none"
        stroke="#d9cba8"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="1 5"
      />
      <rect
        x="34"
        y="22"
        width="52"
        height="72"
        rx="6"
        fill="#f1e7d0"
        stroke="#d9cba8"
        strokeWidth="2.5"
      />
      <circle cx="60" cy="32" r="4.5" fill="#fbf7ec" stroke="#a34a24" strokeWidth="2.5" />
      <path
        d="M48 22 52 12c4 5 12 5 16 0l4 10"
        fill="none"
        stroke="#a34a24"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M48 56 55 53c2 4.5 8 4.5 10 0l7 3 6 9-7 4v15H53V69l-7-4 2-9Z"
        fill="none"
        stroke="#395f40"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M55 53c2 4.5 8 4.5 10 0" fill="none" stroke="#395f40" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M44 100h32"
        stroke="#d9cba8"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="1 5"
      />
    </svg>
  )
}
