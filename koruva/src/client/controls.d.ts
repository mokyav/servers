export type ControlAction =
  | "forward" | "backward" | "left" | "right" | "jump" | "sprint" | "sneak"
  | "inventory" | "drop" | "chat" | "perspective"
  | "hotbar1" | "hotbar2" | "hotbar3" | "hotbar4" | "hotbar5"
  | "hotbar6" | "hotbar7" | "hotbar8" | "hotbar9";
export type Keybinds = Record<ControlAction, string>;
export const DEFAULT_KEYBINDS: Readonly<Keybinds>;
export const CONTROL_ACTIONS: readonly { id: ControlAction; label: string }[];
export function isBindableKeyCode(code: unknown): code is string;
export function normalizeKeybinds(raw: unknown): Keybinds;
export function keybindLabel(code: string): string;
