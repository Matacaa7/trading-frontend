/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        t: {
          bg: '#0d1117',
          surface: '#161b22',
          surface2: '#1c2333',
          border: '#30363d',
          text: '#e6edf3',
          muted: '#8b949e',
          dim: '#484f58',
          green: '#2ea043',
          red: '#f85149',
          blue: '#58a6ff',
          amber: '#d29922',
        },
        l: {
          bg: '#ffffff',
          surface: '#f6f8fa',
          surface2: '#f0f2f5',
          border: '#d0d7de',
          text: '#1f2328',
          muted: '#656d76',
          dim: '#8b949e',
          green: '#1a7f37',
          red: '#cf222e',
          blue: '#0969da',
          amber: '#9a6700',
        }
      },
      fontFamily: {
        mono: ['SF Mono', 'SFMono-Regular', 'Consolas', 'Liberation Mono', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
}
