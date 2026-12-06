export function BrandMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gll-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14233c" />
          <stop offset="0.55" stopColor="#0b1322" />
          <stop offset="1" stopColor="#060a12" />
        </linearGradient>
        <radialGradient id="gll-glow" cx="50%" cy="35%" r="60%">
          <stop offset="0" stopColor="#d95d5d" stopOpacity="0.34" />
          <stop offset="1" stopColor="#d95d5d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gll-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fae7be" />
          <stop offset="0.45" stopColor="#e7b75f" />
          <stop offset="1" stopColor="#9f7024" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#gll-bg)" />
      <rect width="64" height="64" rx="14" fill="url(#gll-glow)" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="12.5"
        fill="none"
        stroke="#e7b75f"
        strokeOpacity="0.38"
        strokeWidth="1.5"
      />
      <circle
        cx="32"
        cy="32"
        r="22.5"
        fill="none"
        stroke="#e7b75f"
        strokeOpacity="0.22"
        strokeWidth="0.9"
        strokeDasharray="2 3"
      />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        stroke="url(#gll-gold)"
        strokeOpacity="0.88"
        strokeWidth="1.75"
      />
      <path
        d="M32 32 L42.5 21.5 L35.2 32 Z M32 32 L42.5 42.5 L32 35.2 Z M32 32 L21.5 42.5 L28.8 32 Z M32 32 L21.5 21.5 L32 28.8 Z"
        fill="#e7b75f"
        fillOpacity="0.42"
      />
      <path
        d="M32 9.5 L36.2 27.8 L54.5 32 L36.2 36.2 L32 54.5 L27.8 36.2 L9.5 32 L27.8 27.8 Z"
        fill="url(#gll-gold)"
      />
      <path d="M32 13.5 L35.2 28.8 L32 32 L28.8 28.8 Z" fill="#d95d5d" />
      <circle
        cx="32"
        cy="32"
        r="4.8"
        fill="#080e1a"
        stroke="url(#gll-gold)"
        strokeWidth="1.6"
      />
      <circle cx="32" cy="32" r="1.7" fill="#d95d5d" />
    </svg>
  );
}
