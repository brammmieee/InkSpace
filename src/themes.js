// Surface, inset, base, divider, accent, active, muted, canvas glow.
export const themes = {
  InkSpace: [
    "#231f30",
    "#1d1928",
    "#191622",
    "#393448",
    "#bb96ff",
    "#493567",
    "#aaa2be",
    "#554b6a",
  ],
  "Tokyo Night": [
    "#1a1b26",
    "#16161e",
    "#101119",
    "#333a55",
    "#7aa2f7",
    "#293e69",
    "#a9b1d6",
    "#374566",
  ],
  Dracula: [
    "#282a36",
    "#21222c",
    "#191a21",
    "#44475a",
    "#ff79c6",
    "#604068",
    "#b5b6d2",
    "#514860",
  ],
  Nord: [
    "#2e3440",
    "#272d37",
    "#20252e",
    "#434c5e",
    "#88c0d0",
    "#405e72",
    "#c2ccdf",
    "#4c6074",
  ],
  Gruvbox: [
    "#282828",
    "#242321",
    "#1d2021",
    "#504945",
    "#fabd2f",
    "#674d26",
    "#bdae93",
    "#655846",
  ],
  Catppuccin: [
    "#1e1e2e",
    "#181825",
    "#11111b",
    "#45475a",
    "#f5c2e7",
    "#57426c",
    "#bac2de",
    "#51496d",
  ],
};
const properties = [
  "panel",
  "inset",
  "deep",
  "line",
  "accent",
  "active",
  "muted",
  "glow",
];
export function applyTheme(name = localStorage.getItem("InkSpace.theme")) {
  const root = document.documentElement;
  if (!Object.hasOwn(themes, name)) name = "InkSpace";
  root.dataset.theme = name;
  themes[name].forEach((value, i) =>
    root.style.setProperty(`--${properties[i]}`, value),
  );
  localStorage.setItem("InkSpace.theme", name);
  document.querySelector('meta[name="theme-color"]').content = themes[name][0];
}
