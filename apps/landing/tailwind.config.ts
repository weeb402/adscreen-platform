import type { Config } from "tailwindcss";
import path from "node:path";

const config: Config = {
  content: [
    path.join(__dirname, "src/**/*.{js,ts,jsx,tsx,mdx}").replace(/\\/g, "/"),
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        red: {
          DEFAULT: "var(--red)",
          dark: "var(--red-dark)",
          light: "var(--red-on-dark)",
        },
        white: "rgb(var(--white-rgb) / <alpha-value>)",
        paper: "var(--paper)",
        mist: "var(--mist)",
        black: "var(--black)",
        ink: "rgb(var(--ink-rgb) / <alpha-value>)",
      },
      fontFamily: {
        headline: ["var(--font-archivo)", "sans-serif"],
        body: ["var(--font-dm-sans)", "sans-serif"],
      },
      animation: {
        marquee: "marquee 25s linear infinite",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
