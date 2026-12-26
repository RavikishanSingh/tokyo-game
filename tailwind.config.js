/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', '"Noto Sans JP"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        jp: ['"Noto Sans JP"', 'system-ui', 'sans-serif'],
      },
      colors: {
        neon: {
          cyan: '#00f0ff',
          pink: '#ff2e7a',
          amber: '#fbbf24',
          violet: '#8b5cf6',
        },
      },
    },
  },
  plugins: [],
};
