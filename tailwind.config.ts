import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        subtle: "hsl(var(--subtle))",
        divider: "hsl(var(--divider))",
        muted: "hsl(var(--muted))",
        "muted-foreground": "hsl(var(--muted-foreground))",
        "tertiary-foreground": "hsl(var(--tertiary-foreground))",
        panel: "hsl(var(--panel))",
        rail: "hsl(var(--rail))",
        purple: "hsl(var(--purple))",
        "diff-add": "hsl(var(--diff-add))",
        "diff-delete": "hsl(var(--diff-delete))",
        selected: "hsl(var(--selected))",
        accent: "hsl(var(--accent))",
        "accent-foreground": "hsl(var(--accent-foreground))",
        teal: "hsl(var(--teal))",
        "teal-foreground": "hsl(var(--teal-foreground))",
        amber: "hsl(var(--amber))",
        "amber-foreground": "hsl(var(--amber-foreground))",
        primary: "hsl(var(--accent))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        danger: "hsl(var(--danger))",
        "accent-soft": "var(--accent-soft)",
        "success-soft": "var(--success-soft)",
        "warning-soft": "var(--warning-soft)",
        "danger-soft": "var(--danger-soft)",
        "purple-soft": "var(--purple-soft)",
        "amber-soft": "var(--warning-soft)",
        "diff-add-soft": "var(--diff-add-soft)",
        "diff-delete-soft": "var(--diff-delete-soft)",
      },
      fontFamily: {
        sans: ["Segoe UI", "Microsoft YaHei UI", "system-ui", "sans-serif"],
        mono: ["Cascadia Code", "Consolas", "Microsoft YaHei UI", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
