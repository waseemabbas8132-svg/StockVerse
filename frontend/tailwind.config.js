export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      // Exact type scale from the reference design tokens (--fs-xs..--fs-xxl)
      // — named separately from Tailwind's own text-* scale since several of
      // these sizes (fs-md 18px, fs-lg 22px, fs-xl 28px) don't line up with
      // any default Tailwind step and need to match to the pixel.
      fontSize: {
        'fs-xs': '0.75rem',
        'fs-sm': '0.875rem',
        'fs-base': '1rem',
        'fs-md': '1.125rem',
        'fs-lg': '1.375rem',
        'fs-xl': '1.75rem',
        'fs-xxl': '2.25rem',
      },
      colors: {
        primary: '#2563eb',
        secondary: '#111827',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95) translateY(4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        routeBar: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(250%)' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 0.15s ease-out',
        scaleIn: 'scaleIn 0.18s ease-out',
        slideDown: 'slideDown 0.2s ease-out',
        routeBar: 'routeBar 1s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
