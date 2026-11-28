// Minecraft switched from LWJGL 2 key codes to named inputs in Java 1.13.
// Keep names in the shared store and translate at the options.txt boundary.
const legacyNames = new Map<number, string>([
  [0,'unknown'], [1,'escape'], [12,'minus'], [13,'equal'], [14,'backspace'], [15,'tab'],
  [26,'left.bracket'], [27,'right.bracket'], [28,'enter'], [29,'left.control'],
  [39,'semicolon'], [40,'apostrophe'], [41,'grave.accent'], [42,'left.shift'], [43,'backslash'],
  [51,'comma'], [52,'period'], [53,'slash'], [54,'right.shift'], [55,'keypad.multiply'],
  [56,'left.alt'], [57,'space'], [58,'caps.lock'], [69,'num.lock'], [70,'scroll.lock'],
  [74,'keypad.subtract'], [78,'keypad.add'], [83,'keypad.decimal'], [87,'f11'], [88,'f12'],
  [113,'f19'], [141,'keypad.equal'], [156,'keypad.enter'], [157,'right.control'],
  [181,'keypad.divide'], [183,'print.screen'], [184,'right.alt'], [197,'pause'],
  [199,'home'], [200,'up'], [201,'page.up'], [203,'left'], [205,'right'], [207,'end'],
  [208,'down'], [209,'page.down'], [210,'insert'], [211,'delete'],
  [219,'left.win'], [220,'right.win'], [221,'menu'],
]);
for (const [first, names] of [[2,'1234567890'], [16,'qwertyuiop'], [30,'asdfghjkl'], [44,'zxcvbnm']] as const) {
  [...names].forEach((name, offset) => legacyNames.set(first + offset, name));
}
for (let number = 1; number <= 10; number++) legacyNames.set(58 + number, `f${number}`);
for (let number = 13; number <= 18; number++) legacyNames.set(87 + number, `f${number}`);
for (const [number, code] of [82,79,80,81,75,76,77,71,72,73].entries()) legacyNames.set(code, `keypad.${number}`);
const legacyCodes = new Map([...legacyNames].map(([code, name]) => [`key.keyboard.${name}`, code]));

export const isBinding = (name:string) => name.startsWith('key_');

export function legacyBindingFormat(version:string|undefined, text:string) {
  const release = /^1\.(\d+)(?:[.\- ]|$)/.exec(version ?? '');
  if (release) return Number(release[1]) < 13;
  if (/^[abc]\d|^(?:inf|rd)-/i.test(version ?? '')) return true;
  // The external linked folder can also be used by another launcher. Keep its
  // current encoding, since it does not have a single known Minecraft version.
  return /^key_key\.forward:-?\d+(?::[A-Z]+)?\r?$/m.test(text);
}

export function readBinding(value:string):string|undefined {
  const [key, modifier, extra] = value.split(':');
  if (extra !== undefined || modifier && !/^(?:SHIFT|CONTROL|ALT|NONE)$/.test(modifier)) return;
  const suffix = modifier && modifier !== 'NONE' ? `:${modifier}` : '';
  if (/^(?:key\.(?:keyboard|mouse)\.[a-z0-9.]+|scancode\.\d+)$/.test(key)) return key + suffix;
  if (!/^-?\d+$/.test(key)) return;
  const code = Number(key), keyboard = legacyNames.get(code);
  if (keyboard) return `key.keyboard.${keyboard}${suffix}`;
  if (code >= -100 && code < -84) {
    const button = ['left','right','middle'][code + 100] ?? String(code + 101);
    return `key.mouse.${button}${suffix}`;
  }
}

export function writeBinding(binding:string, legacy:boolean, allowModifiers:boolean) {
  const [key, modifier] = binding.split(':');
  const suffix = allowModifiers && modifier ? `:${modifier}` : '';
  if (!legacy) return key + suffix;
  const keyboard = legacyCodes.get(key);
  if (keyboard !== undefined) return String(keyboard) + suffix;
  const mouse = /^key\.mouse\.(left|right|middle|\d+)$/.exec(key)?.[1];
  if (!mouse) return;
  const index = ['left','right','middle'].indexOf(mouse);
  const button = index >= 0 ? index : Number(mouse) - 1;
  if (button >= 0 && button < 16) return String(button - 100) + suffix;
}
