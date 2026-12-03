export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect width="32" height="32" rx="10" fill="rgb(var(--primary))" />
      <path
        d="M9 22.5 15.2 9.5h1.6L23 22.5h-3.1l-1.2-2.7h-5.4l-1.2 2.7H9Zm5.4-5.2h3.2L16 13.6l-1.6 3.7Z"
        fill="rgb(var(--primary-ink))"
      />
      <circle cx="23.5" cy="9" r="2.2" fill="rgb(var(--accent))" />
    </svg>
  )
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="display text-[19px] font-bold leading-none tracking-tight">
        AiNex<span className="text-accent">Payx</span>
      </span>
    </div>
  )
}
