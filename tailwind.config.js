/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        // Channel triplets + <alpha-value> keep `bg-fluent-accent/20` working in both themes.
        fluent: {
          bg: 'rgb(var(--nf-bg) / <alpha-value>)',
          surface: 'rgb(var(--nf-surface) / <alpha-value>)',
          card: 'rgb(var(--nf-surface-2) / <alpha-value>)',
          border: 'rgb(var(--nf-border) / <alpha-value>)',
          accent: 'rgb(var(--nf-accent) / <alpha-value>)',
          accentHover: 'rgb(var(--nf-accent-hover) / <alpha-value>)',
          onAccent: 'rgb(var(--nf-on-accent) / <alpha-value>)',
          text: 'rgb(var(--nf-text) / <alpha-value>)',
          textMuted: 'rgb(var(--nf-text-muted) / <alpha-value>)',
          success: 'rgb(var(--nf-success) / <alpha-value>)',
          warning: 'rgb(var(--nf-warning) / <alpha-value>)',
          error: 'rgb(var(--nf-error) / <alpha-value>)',
          info: 'rgb(var(--nf-accent) / <alpha-value>)'
        }
      },
      fontFamily: {
        sans: ['var(--nf-font-sans)']
      },
      borderRadius: {
        fluent: 'var(--nf-radius)',
        fluentLg: 'var(--nf-radius-lg)'
      },
      boxShadow: {
        fluent: 'var(--nf-shadow)',
        fluentLg: 'var(--nf-shadow-lg)'
      }
    }
  },
  plugins: []
}