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
        red: {
          DEFAULT: "#D60002",
          50: "#FFF1F2",
          100: "#FFE4E6",
          500: "#EF4444",
          600: "#D60002",
          700: "#B90002",
        },
        ink: {
          DEFAULT: "#111111",
          light: "#222222",
        },
      },
      fontFamily: {
        headline: ["var(--font-archivo)", "system-ui", "sans-serif"],
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
