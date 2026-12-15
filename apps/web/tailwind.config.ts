import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F2FBF5',
          100: '#E2F6E9',
          200: '#C3EBD0',
          300: '#92DDA9',
          400: '#55C67A',
          500: '#2AA854',
          600: '#1E8E3E',
          700: '#177532',
          800: '#145C29',
          900: '#114A22',
          950: '#082912',
          DEFAULT: '#1E8E3E',
        },
        sun: {
          50: '#FEFDF2',
          100: '#FEF9C3',
          200: '#FEF08A',
          300: '#FDE047',
          400: '#EAB308',
          500: '#CA8A04',
          700: '#854D0E',
          800: '#713F12',
          DEFAULT: '#FEF08A',
        },
      },
      fontFamily: {
        sans: [
          'var(--font-be-vietnam-pro)',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;
