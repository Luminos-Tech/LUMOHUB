import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--color-bg)",
        "bg-muted": "var(--color-bg-muted)",
        surface: "var(--color-surface)",
        "surface-elevated": "var(--color-surface-elevated)",
        border: "var(--color-border)",
        "border-strong": "var(--color-border-strong)",
        ink: "var(--color-text)",
        "ink-secondary": "var(--color-text-secondary)",
        "ink-muted": "var(--color-text-muted)",
        accent: "var(--color-accent)",
        "accent-hover": "var(--color-accent-hover)",
        "accent-soft": "var(--color-accent-soft)",
        safe: "var(--color-safe)",
        "safe-soft": "var(--color-safe-soft)",
        warn: "var(--color-warn)",
        "warn-soft": "var(--color-warn-soft)",
        danger: "var(--color-danger)",
        "danger-soft": "var(--color-danger-soft)",
        offline: "var(--color-offline)",
        "offline-soft": "var(--color-offline-soft)",
      },
      borderRadius: {
        card: "var(--radius-card)",
        subcard: "var(--radius-subcard)",
        btn: "var(--radius-button)",
      },
      boxShadow: {
        "lumo-card": "var(--shadow-card)",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        num: ["var(--font-num)"],
      },
    },
  },
  plugins: [],
};

export default config;
