/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Keep `pixel`/`retro` keys mapped to crisp luxury casino fonts so all components stay consistent
        display: ['"Cinzel"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        pixel: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        retro: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      },
      colors: {
        felt: {
          DEFAULT: '#0d5a37',
          dark: '#06321e',
          light: '#147a4b',
          edge: '#472110'
        },
        gold: {
          DEFAULT: '#eab308',
          dark: '#a16207',
          light: '#fef08a'
        }
      }
    }
  },
  plugins: []
};
