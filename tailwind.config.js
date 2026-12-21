/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0c0b09", // background
        coal: "#151310", // raised surfaces
        paper: "#ede6d6", // text
        dust: "#8f887a", // muted text
        signal: "#ff5a1f", // accent
        live: "#3ee08f", // realtime / healthy
        primary: "#ff5a1f", // legacy components (chatbot, cursor)
      },
      fontFamily: {
        sans: ['"Inter Tight"', "Inter", "system-ui", "sans-serif"],
        serif: ['"Instrument Serif"', "Georgia", "serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      borderColor: {
        line: "rgba(237,230,214,0.12)",
      },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        floatUp: {
          "0%": { transform: "translate(0,0) scale(.6)", opacity: 0 },
          "10%": { opacity: 1, transform: "translate(0,-20px) scale(1.15)" },
          "100%": { transform: "translate(var(--drift), -60vh) scale(1)", opacity: 0 },
        },
        fadeIn: { from: { opacity: 0, transform: "translateY(-4px)" }, to: { opacity: 1, transform: "none" } },
      },
      animation: {
        marquee: "marquee 40s linear infinite",
        floatUp: "floatUp 3.2s cubic-bezier(.2,.7,.3,1) forwards",
        fadeIn: "fadeIn .35s ease-out",
      },
    },
  },
  plugins: [],
};
