/** User-remappable keyboard controls. Mobile buttons keep using these built-in defaults. */
export const DEFAULT_KEYBINDS = Object.freeze({
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  sprint: "ShiftLeft",
  sneak: "KeyC",
  inventory: "KeyE",
  drop: "KeyQ",
  chat: "KeyT",
  perspective: "KeyV",
  hotbar1: "Digit1",
  hotbar2: "Digit2",
  hotbar3: "Digit3",
  hotbar4: "Digit4",
  hotbar5: "Digit5",
  hotbar6: "Digit6",
  hotbar7: "Digit7",
  hotbar8: "Digit8",
  hotbar9: "Digit9",
});

export const CONTROL_ACTIONS = Object.freeze([
  { id: "forward", label: "前進" },
  { id: "backward", label: "後退" },
  { id: "left", label: "左へ移動" },
  { id: "right", label: "右へ移動" },
  { id: "jump", label: "ジャンプ / 上昇" },
  { id: "sprint", label: "ダッシュ" },
  { id: "sneak", label: "スニーク / 下降" },
  { id: "inventory", label: "インベントリ" },
  { id: "drop", label: "アイテムを捨てる" },
  { id: "chat", label: "チャット" },
  { id: "perspective", label: "視点切り替え" },
  ...Array.from({ length: 9 }, (_, index) => ({ id: `hotbar${index + 1}`, label: `ホットバー ${index + 1}` })),
]);

const BINDABLE = /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(?:Up|Down|Left|Right)|Shift(?:Left|Right)|Space|Bracket(?:Left|Right)|Semicolon|Quote|Comma|Period|Slash|Backslash|Backquote|Minus|Equal)$/;

/** Avoid browser-reserved keys and codes that cannot safely be captured by the game. */
export function isBindableKeyCode(code) {
  return typeof code === "string" && BINDABLE.test(code);
}

export function normalizeKeybinds(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const normalized = {};
  const used = new Set();
  for (const [action, fallback] of Object.entries(DEFAULT_KEYBINDS)) {
    const candidate = source[action];
    const preferred = isBindableKeyCode(candidate) && !used.has(candidate) ? candidate : fallback;
    let selected = preferred;
    if (used.has(selected)) {
      selected = Object.keys(DEFAULT_KEYBINDS).map((key) => DEFAULT_KEYBINDS[key])
        .find((code) => !used.has(code) && isBindableKeyCode(code)) ?? fallback;
    }
    normalized[action] = selected;
    used.add(selected);
  }
  return normalized;
}

export function keybindLabel(code) {
  const labels = {
    Space: "Space",
    ShiftLeft: "Left Shift",
    ShiftRight: "Right Shift",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    BracketLeft: "[",
    BracketRight: "]",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backslash: "\\",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
  };
  if (labels[code]) return labels[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  return code.replace(/Left$/, " Left").replace(/Right$/, " Right");
}
