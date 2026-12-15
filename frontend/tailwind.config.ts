import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--bg-primary)",
        surface: "var(--bg-surface)",
        elevated: "var(--bg-elevated)",
        foreground: "var(--text-primary)",
        muted: {
          DEFAULT: "var(--bg-muted)",
          foreground: "var(--text-secondary)",
        },
        accent: {
          DEFAULT: "var(--brand-accent)",
          foreground: "#FFFFFF",
          soft: "var(--brand-accent-soft)",
        },
        amber: {
          brand: "var(--brand-secondary)",
        },
        success: {
          DEFAULT: "var(--status-success)",
          soft: "var(--status-success-soft)",
        },
        danger: {
          DEFAULT: "var(--status-danger)",
          soft: "var(--status-danger-soft)",
        },
        border: "var(--border-subtle)",
        ring: "var(--brand-accent)",
      },
      fontFamily: {
        sans: ["Manrope", "Inter", "system-ui", "sans-serif"],
        serif: ["DM Serif Display", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "10px",
        xl: "12px",
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(23, 26, 33, 0.04), 0 6px 20px rgba(23, 26, 33, 0.04)",
        elevated: "0 4px 16px rgba(23, 26, 33, 0.08), 0 1px 3px rgba(23, 26, 33, 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;
