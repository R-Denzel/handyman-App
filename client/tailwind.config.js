/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Amber brand colour from the Stitch design.
        primary: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        ink: '#121c2a',
        mint: {
          50: '#effaf6',
          100: '#d1fae5',
          200: '#c5ebdd',
          600: '#43655b',
          700: '#2b4d43',
        },
      },
      boxShadow: {
        glass: '0 8px 32px rgba(18, 28, 42, 0.06)',
        amber: '0 10px 24px rgba(245, 158, 11, 0.28)',
      },
    },
  },
  plugins: [],
}
