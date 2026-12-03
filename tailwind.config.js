const c = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'),
        'bg-2': c('bg-2'),
        surface: c('surface'),
        'surface-2': c('surface-2'),
        ink: c('ink'),
        'ink-2': c('ink-2'),
        muted: c('muted'),
        primary: c('primary'),
        'primary-ink': c('primary-ink'),
        accent: c('accent'),
        success: c('success'),
        danger: c('danger'),
        warn: c('warn'),
        line: 'rgb(var(--line) / var(--line-alpha))',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'sans-serif'],
        display: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
}
