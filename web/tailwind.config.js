/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#2E9E6A', dark: '#1F6E4A', light: '#E6F4EC', leaf: '#7CC24E' },
        danger: { DEFAULT: '#D9534F', bg: '#FBE9E8' },
        warn: { DEFAULT: '#E0A100', bg: '#FFF5DA', ink: '#8A6400' },
        info: { DEFAULT: '#3B7DD8', bg: '#E8F1FC' },
        page: '#F5F8F6',
        line: '#DDE5E0',
        ink: '#1E2A24',
        muted: '#6B7A72',
      },
      fontFamily: { sans: ['"Be Vietnam Pro"', 'Roboto', 'system-ui', 'sans-serif'] },
      fontSize: { title: ['19px', '26px'], card: ['15px', '22px'], body: ['14px', '20px'], cap: ['12px', '16px'] },
      borderRadius: { card: '14px', btn: '10px' },
    },
  },
  plugins: [],
}
