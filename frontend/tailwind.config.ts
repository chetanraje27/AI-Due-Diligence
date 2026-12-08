import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ['"DM Sans"', "sans-serif"],
      },
      colors: {
        "doc-teal": "var(--teal)",
        "doc-teal-soft": "var(--teal-soft)",
        "doc-cream": "var(--cream)",
        "doc-amber": "var(--amber)",
        "doc-text": "var(--text-primary)",
        "doc-text-secondary": "var(--text-secondary)",
        "doc-text-muted": "var(--text-muted)",
        border: "rgba(128,203,196,0.28)",
        input: "rgba(128,203,196,0.28)",
        ring: "var(--teal)",
        background: "var(--cream)",
        foreground: "var(--text-primary)",
        primary: {
          DEFAULT: "var(--teal)",
          foreground: "var(--cream)",
        },
        secondary: {
          DEFAULT: "var(--teal-soft)",
          foreground: "var(--text-primary)",
        },
        destructive: {
          DEFAULT: "hsl(0 65% 51%)",
          foreground: "var(--cream)",
        },
        muted: {
          DEFAULT: "var(--teal-soft)",
          foreground: "var(--text-secondary)",
        },
        accent: {
          DEFAULT: "var(--amber)",
          foreground: "var(--cream)",
        },
        popover: {
          DEFAULT: "var(--glass-bg)",
          foreground: "var(--text-primary)",
        },
        card: {
          DEFAULT: "var(--glass-bg)",
          foreground: "var(--text-primary)",
        },
      },
      borderRadius: {
        lg: "0.75rem",
        md: "calc(0.75rem - 2px)",
        sm: "calc(0.75rem - 4px)",
        pill: "999px",
        card: "20px",
      },
      boxShadow: {
        glass: "var(--shadow-md)",
        float: "var(--shadow-lg)",
        lift: "var(--shadow-xl)",
        amber: "var(--shadow-amber)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
