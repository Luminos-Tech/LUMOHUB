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
        "on-accent": "var(--color-on-accent)",
        "accent-bright": "var(--color-accent-bright)",
        "accent-sky": "var(--color-accent-sky)",
        "accent-ink": "var(--color-accent-ink)",
        safe: "var(--color-safe)",
        "safe-soft": "var(--color-safe-soft)",
        "safe-ink": "var(--color-safe-ink)",
        warn: "var(--color-warn)",
        "warn-soft": "var(--color-warn-soft)",
        "warn-ink": "var(--color-warn-ink)",
        danger: "var(--color-danger)",
        "danger-soft": "var(--color-danger-soft)",
        "danger-ink": "var(--color-danger-ink)",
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
