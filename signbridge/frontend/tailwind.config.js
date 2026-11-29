/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0b0d10',
          900: '#12161c',
          800: '#181d25',
          700: '#1f2630',
          600: '#2a323e',
        },
        surface: '#12161c',
        line: '#262d38',
        electric: {
          blue: '#3b82f6',
          500: '#2563eb',
          400: '#60a5fa',
          300: '#93c5fd',
        },
        cyan: {
          accent: '#38bdf8',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'grid-pattern': "linear-gradient(rgba(0,102,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,102,255,0.03) 1px, transparent 1px)",
      },
      backgroundSize: {
        'grid': '40px 40px',
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(0,102,255,0.3), 0 0 40px rgba(0,102,255,0.1)',
        'glow-cyan': '0 0 20px rgba(6,182,212,0.3), 0 0 40px rgba(6,182,212,0.1)',
        'glow-green': '0 0 20px rgba(34,197,94,0.3)',
        'glow-sm': '0 0 10px rgba(0,102,255,0.2)',
        'inner-glow': 'inset 0 0 20px rgba(0,102,255,0.1)',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 10px rgba(0,102,255,0.3)' },
          '50%': { boxShadow: '0 0 25px rgba(0,102,255,0.7), 0 0 50px rgba(0,102,255,0.3)' },
        },
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-in-left': {
          '0%': { opacity: '0', transform: 'translateX(-20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'waveform': {
          '0%, 100%': { transform: 'scaleY(0.3)' },
          '50%': { transform: 'scaleY(1)' },
        },
        'spin-slow': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        'word-appear': {
          '0%': { opacity: '0', transform: 'translateY(5px) scale(0.95)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'scanner': {
          '0%, 100%': { opacity: '0.3' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'fade-in-up': 'fade-in-up 0.4s ease-out',
        'slide-in-right': 'slide-in-right 0.3s ease-out',
        'slide-in-left': 'slide-in-left 0.3s ease-out',
        'waveform': 'waveform 0.8s ease-in-out infinite',
        'spin-slow': 'spin-slow 3s linear infinite',
        'word-appear': 'word-appear 0.3s ease-out',
        'scanner': 'scanner 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
