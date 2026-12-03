const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        surface2: token('surface2'),
        line: token('line'),
        ink: token('ink'),
        muted: token('muted'),
        lime: token('lime'),
        'on-lime': token('on-lime'),
        'on-sun': token('on-sun'),
        coral: token('coral'),
        sky: token('sky'),
        sun: token('sun'),
        orchid: token('orchid'),
        accent: token('accent'),
        'card-deep': token('card-deep'),
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Hind Siliguri"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', '"Hind Siliguri"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      borderRadius: {
        bento: '28px',
      },
    },
  },
  plugins: [],
}
