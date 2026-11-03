import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ivory: {
          50: "#FDFAF6",
          100: "#FAF7F2", // Default Warm Ivory Background
          200: "#F3EDE3",
          300: "#EAE0CF",
          400: "#DDD0B8",
          500: "#C9B89B",
        },
        teal: {
          50: "#F0FDFB",
          100: "#CCFBF1",
          200: "#99F6E4",
          700: "#0F766E",
          800: "#115E59",
          900: "#0D4744",
          950: "#0B3B39", // Deep Teal Green Primary
        },
        coral: {
          50: "#FFF5F2",
          100: "#FFE8E2",
          200: "#FFD0C5",
          400: "#FF7B5E",
          500: "#FF5A36", // Coral Orange CTA Accent
          600: "#E54824",
          700: "#C43615",
        },
      },
    },
  },
  plugins: [],
};

export default config;
