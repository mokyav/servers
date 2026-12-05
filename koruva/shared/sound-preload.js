const CORE_SOUND_PATHS = Object.freeze([
  "random/click.ogg",
  "random/pop.ogg",
  "random/break.ogg",
  "random/eat1.ogg",
  "random/eat2.ogg",
  "random/eat3.ogg",
  "random/drink.ogg",
  "random/burp.ogg",
  "random/orb.ogg",
  "random/levelup.ogg",
  "random/door_open.ogg",
  "random/door_close.ogg",
  "random/chestopen.ogg",
  "random/chestclosed.ogg",
  "damage/fallsmall.ogg",
  "damage/hit1.ogg",
]);

const MATERIALS = Object.freeze(["stone", "grass", "wood", "sand", "gravel"]);
const BLOCK_SOUND_DIRECTORIES = Object.freeze([
  "amethyst", "deepslate", "netherrack", "basalt", "mud", "copper", "tuff", "soul_sand",
]);

/**
 * Select a small, high-value subset of sound buffers to decode after the first
 * user gesture. Long-form music and the full sound archive remain lazy/streamed.
 */
export function selectSoundPreloadPaths(manifest, maxPaths = 80) {
  const files = Array.isArray(manifest) ? manifest : [...(manifest ?? [])];
  const available = new Set(files.filter((path) =>
    typeof path === "string" && path.endsWith(".ogg") && !path.startsWith("/") &&
    !path.split("/").some((part) => part === "..")
  ));
  const selected = [];
  const selectedSet = new Set();
  const add = (path) => {
    if (selected.length >= maxPaths || !available.has(path) || selectedSet.has(path)) return;
    selectedSet.add(path);
    selected.push(path);
  };
  const addMatches = (prefix, expression, count) => {
    const matches = [...available]
      .filter((path) => path.startsWith(prefix) && expression.test(path.slice(prefix.length)))
      .sort();
    for (const path of matches.slice(0, count)) add(path);
  };

  for (const path of CORE_SOUND_PATHS) add(path);
  for (const material of MATERIALS) {
    addMatches(`step/${material}`, /^\d+\.ogg$/i, 2);
    addMatches(`dig/${material}`, /^\d+\.ogg$/i, 2);
  }
  for (const directory of BLOCK_SOUND_DIRECTORIES) {
    for (const event of ["break", "place", "step"]) {
      addMatches(`block/${directory}/`, new RegExp(`^${event}\\d*\\.ogg$`, "i"), 1);
    }
  }
  return selected.slice(0, Math.max(0, Math.floor(maxPaths)));
}
