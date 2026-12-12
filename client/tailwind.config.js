/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', 'monospace'],
        retro: ['"VT323"', 'monospace']
      },
      colors: {
        felt: {
          DEFAULT: '#0f5132',
          dark: '#093420',
          light: '#166f45',
          edge: '#5c3317'
        },
        gold: {
          DEFAULT: '#f5c542',
          dark: '#b8860b',
          light: '#ffe484'
        }
      }
    }
  },
  plugins: []
};
