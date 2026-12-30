/** @type {import('tailwindcss').Config} */
/* Colours are driven by CSS variables so Settings > Theme hex codes repaint
   the whole UI. Legacy class names (navy/gold/slate) map onto theme roles. */
const v = (role) => `rgb(var(--theme-${role}-rgb) / <alpha-value>)`;
module.exports = {
  content: ["./index.html", "./script.js", "./src/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: v('background'), 900: v('background'), 850: v('surface'),
          800: v('surface'), 700: v('background'), 600: v('surface'),
          500: v('border'), 400: v('muted'),
          border: 'rgb(var(--theme-border-rgb) / 0.85)',
        },
        gold: {
          100: v('text'), 200: v('text'), 300: v('primary'), 400: v('accent'),
          500: v('primary'), 600: v('accent'), 700: v('gold'), 800: v('gold'),
          dim: 'rgb(var(--theme-primary-rgb) / 0.12)',
          border: 'rgb(var(--theme-gold-rgb) / 0.55)',
          cardBorder: 'rgb(var(--theme-border-rgb) / 0.9)',
          primary: v('primary'),
        },
        slate: {
          100: v('text'), 200: v('text'), 300: v('text'), 400: v('muted'),
          500: v('muted'), 600: v('muted'), 700: v('text'), 800: v('text'),
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        'gold-sm': '0 4px 14px rgb(var(--theme-primary-rgb) / 0.30)',
        'gold-md': '0 8px 22px rgb(var(--theme-primary-rgb) / 0.38)',
        'gold-glow': '0 0 25px rgb(var(--theme-gold-rgb) / 0.30)',
        'card': '0 6px 24px rgb(var(--theme-text-rgb) / 0.10)',
        'modal': '0 20px 48px rgb(var(--theme-text-rgb) / 0.28)',
      },
      borderRadius: { 'card': '16px', 'badge': '9999px' }
    },
  },
  plugins: [],
}
