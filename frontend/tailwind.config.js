/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ivory: 'rgb(var(--shop-ivory-rgb) / <alpha-value>)',
        secondary: 'var(--shop-secondary)',
        muted: 'var(--shop-muted)',
        success: 'var(--shop-success)',
        error: 'rgb(var(--shop-error-rgb) / <alpha-value>)',
        line: 'var(--shop-line)',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
