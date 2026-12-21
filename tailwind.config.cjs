module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        studio: {
          950: '#090b10',
          900: '#0f1219',
          850: '#141821',
          800: '#1b202c',
          700: '#272e3f',
          600: '#374157',
        },
      },
    },
  },
  plugins: [],
};
