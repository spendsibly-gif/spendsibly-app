// Category colours are stored as Tailwind classes (e.g. "bg-pink-100 text-pink-700 ...").
// Charts need a real colour, so map the colour name to a bright shade that reads well
// on the dark theme.
const HEX = {
  red: "#F87171", orange: "#FB923C", amber: "#FBBF24", yellow: "#FACC15", lime: "#A3E635",
  green: "#4ADE80", emerald: "#34D399", teal: "#2DD4BF", cyan: "#22D3EE", sky: "#38BDF8",
  blue: "#60A5FA", indigo: "#818CF8", violet: "#A78BFA", purple: "#C084FC", fuchsia: "#E879F9",
  pink: "#F472B6", rose: "#FB7185", slate: "#8A9C90", gray: "#8A9C90",
};
const FALLBACK = ["#7BD88F", "#F59E6B", "#7AA7E8", "#C4A5F0", "#FBBF24", "#2DD4BF", "#F472B6", "#A3E635"];

export function categoryHex(colorClasses, index = 0) {
  const m = /bg-([a-z]+)-\d+/.exec(colorClasses || "");
  return (m && HEX[m[1]]) || FALLBACK[index % FALLBACK.length];
}

export const money = (n, opts = {}) =>
  `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2, ...opts })}`;
