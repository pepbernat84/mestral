import { themeColors, themePlugin } from './tailwind.theme.js';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Fons, lletra i vores passen per variables CSS: mode fosc (vegeu tailwind.theme.js)
      backgroundColor: themeColors.backgroundColor,
      gradientColorStops: themeColors.gradientColorStops,
      textColor: themeColors.textColor,
      borderColor: themeColors.borderColor,
      divideColor: themeColors.divideColor,
      // PALETA (regla única, vegeu design/PALETA.md):
      //   navy    → estructura: barra lateral, capçaleres, títols
      //   sky     → acció principal, selecció, enllaços, columnes calculades
      //   slate   → botons secundaris, fons, vores
      //   emerald → NOMÉS significat: AE, «desat», «sincronitzat». Mai decoració.
      //   amber   → NOMÉS significat: AS, avís.   rose → NOMÉS significat: NA, error.
      colors: {
        ...themeColors.colors,
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
          950: '#082f49',
        },
        navy: {
          950: '#081226',
          900: '#0c2440',
          850: '#0f1a33',
          800: '#132c4a',
          700: '#1e3a5f',
        },
      },
      boxShadow: {
        '2xs': '0 1px 2px 0 rgba(0, 0, 0, 0.04)',
        'xs': '0 1px 3px 0 rgba(0, 0, 0, 0.06), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
      },
      backdropBlur: {
        'xs': '2px',
      },
      fontFamily: {
        sans: [
          '"Mestral Punt Volat"', // només el «·» (vegeu src/index.css)
          '"Inter Variable"',
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [themePlugin],
}

