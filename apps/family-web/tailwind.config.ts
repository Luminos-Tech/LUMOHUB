import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--color-bg-rgb) / <alpha-value>)",
        "bg-muted": "rgb(var(--color-bg-muted-rgb) / <alpha-value>)",
        surface: "rgb(var(--color-surface-rgb) / <alpha-value>)",
        "surface-elevated": "rgb(var(--color-surface-elevated-rgb) / <alpha-value>)",
        border: "var(--color-border)",
        "border-strong": "var(--color-border-strong)",
        ink: "rgb(var(--color-text-rgb) / <alpha-value>)",
        "ink-secondary": "rgb(var(--color-text-secondary-rgb) / <alpha-value>)",
        "ink-muted": "rgb(var(--color-text-muted-rgb) / <alpha-value>)",
        accent: "rgb(var(--color-accent-rgb) / <alpha-value>)",
        "accent-hover": "var(--color-accent-hover)",
        "accent-soft": "rgb(var(--color-accent-soft-rgb) / <alpha-value>)",
        "on-accent": "rgb(var(--color-on-accent-rgb) / <alpha-value>)",
        "accent-bright": "var(--color-accent-bright)",
        "accent-sky": "var(--color-accent-sky)",
        "accent-ink": "rgb(var(--color-accent-ink-rgb) / <alpha-value>)",
        safe: "rgb(var(--color-safe-rgb) / <alpha-value>)",
        "safe-soft": "var(--color-safe-soft)",
        "safe-ink": "rgb(var(--color-safe-ink-rgb) / <alpha-value>)",
        warn: "rgb(var(--color-warn-rgb) / <alpha-value>)",
        "warn-soft": "var(--color-warn-soft)",
        "warn-ink": "rgb(var(--color-warn-ink-rgb) / <alpha-value>)",
        danger: "rgb(var(--color-danger-rgb) / <alpha-value>)",
        "danger-soft": "var(--color-danger-soft)",
        "danger-ink": "rgb(var(--color-danger-ink-rgb) / <alpha-value>)",
        power: "rgb(var(--color-power-rgb) / <alpha-value>)",
        "power-soft": "var(--color-power-soft)",
        "power-ink": "rgb(var(--color-power-ink-rgb) / <alpha-value>)",
        offline: "rgb(var(--color-offline-rgb) / <alpha-value>)",
        "offline-soft": "var(--color-offline-soft)",
        "offline-badge-bg": "var(--color-offline-badge-bg)",
        "offline-badge-fg": "var(--color-offline-badge-fg)",
        "offline-badge-dot": "var(--color-offline-badge-dot)",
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
