// Small hand-drawn objects live in both the gift tray and the broadcast.
const drawings = {
  love: `<path d="M11 24Q3 32 9 48L15 55H49L56 43Q62 28 51 22Z" fill="url(#gold)" stroke="#bf6429"/>
    <path d="M13 24Q2 12 12 9Q18 6 22 15M43 18Q47 6 55 11Q62 15 51 26" fill="#ffce5b" stroke="#bc6d35"/>
    <path d="M32 23C19 3 2 27 31 44C62 27 45 2 32 23Z" fill="url(#berry)" stroke="#ce3060"/>
    <path d="M15 37Q32 45 44 34M48 40Q38 50 27 49" stroke="#fff0b0" fill="none" stroke-width="4"/>
    <path d="M20 26Q20 21 25 22" stroke="#fff" fill="none" stroke-width="3"/>`,
  shades: `<g transform="rotate(-12 32 31)"><path d="M5 16L26 24M57 18L40 26" stroke="#343055" stroke-width="4"/>
    <path d="M4 23Q16 20 29 24H36Q49 20 60 24L58 30Q57 47 44 46Q36 45 34 31Q32 27 30 31Q29 45 20 46Q6 46 6 30Z" fill="url(#night)" stroke="#282142"/>
    <path d="M9 26H25M39 26H55" stroke="#69c8f8" stroke-width="3"/><path d="M13 34L19 28M17 38L25 30M41 35L49 27" stroke="#d0edff" opacity=".75"/></g>`,
  ticket: `<g transform="rotate(-16 32 32)"><path d="M6 16Q6 12 10 12H54Q58 12 58 16V25Q49 31 58 37V46Q58 50 54 50H10Q6 50 6 46V37Q15 31 6 25Z" fill="url(#berry)" stroke="#cd526c"/>
    <path d="M11 18H52M11 44H52" stroke="#ffefa7" stroke-width="2.5"/><path d="M43 20V42" stroke="#ffe8e3" stroke-dasharray="3 4"/>
    <path d="M27 40C5 28 24 19 27 26C34 16 46 30 27 40Z" fill="#fff4be"/></g>`,
  belly: `<path d="M31 54C-19 25 20 -3 31 19C50 -2 80 25 31 54Z" fill="url(#berry)" stroke="#ce335c"/>
    <path d="M13 28Q13 17 23 18" stroke="#fff7f2" stroke-width="5" fill="none"/>
    <path d="M12 45Q26 56 51 35Q61 27 58 39Q43 58 15 50" stroke="#835deb" fill="#f6c9ff"/>`,
  swap: `<path d="M42 23C64 15 64 53 40 50V43C52 43 56 25 42 31" stroke="#bd813f" fill="#fff3c0"/>
    <path d="M12 20H45L43 53Q28 60 14 53Z" stroke="#cc7535" fill="url(#gold)"/>
    <path d="M21 28L22 48M32 26L32 49" stroke-width="4" stroke="#ffef9d"/>
    <path d="M9 15Q6 7 17 8Q24 -1 32 8Q44 3 46 14Q53 22 42 24Q36 22 33 30Q25 39 23 24Q8 29 9 15Z" fill="#fffef0" stroke="#d7ad72"/>`,
  magic: `<g transform="rotate(-34 32 32)"><path d="M32 33V60" stroke="#905653" stroke-width="7"/><path d="M32 33V60" stroke="#ffefd5" stroke-width="3"/>
    <circle cx="32" cy="23" r="19" fill="url(#berry)" stroke="#bc3f77"/>
    <path d="M33 23C26 20 25 30 34 30C46 30 46 12 31 12C12 12 12 36 29 40" stroke="#fff2c4" stroke-width="4" fill="none"/>
    <path d="M30 44Q15 32 19 49L32 46Q47 56 45 39Z" fill="#8da5ff" stroke="#5e64b7"/></g>`,
  banana: `<path d="M35 32Q28 52 12 58" stroke="#458555" stroke-width="5"/><path d="M24 52Q27 33 9 38Q10 51 24 52M26 49Q41 32 48 43Q41 57 26 49" fill="#66bb56" stroke="#35784b"/>
    <path d="M15 19Q9 9 24 9Q31 0 41 7Q55 5 52 17Q63 27 47 33Q38 44 26 35Q12 36 15 19Z" fill="url(#rose)" stroke="#a72344"/>
    <path d="M15 18Q26 21 31 27Q39 15 51 16M20 11Q35 6 41 16Q30 23 27 15" stroke="#ff9f92" fill="none"/>`,
  outfit: `<path d="M12 57L39 26" stroke="#7c4975" stroke-width="7"/><path d="M12 57L39 26" stroke="#ffc0de" stroke-width="3.8"/>
    <path d="M40 4L45 15L58 18L48 27L50 40L38 34L26 39L29 26L20 16L34 15Z" fill="url(#gold)" stroke="#de774d"/>
    <path d="M39 9L39 24L24 17M39 24L48 35" stroke="#fff2a6" fill="none"/>
    <path d="M15 23L17 29L24 31L17 33L15 39L13 33L6 31L13 29Z" fill="#f270ab"/>`,
  solo: `<path d="M17 28Q3 27 5 13Q12 13 17 19Q14 7 31 5Q32 21 17 28Z" fill="#ff95bf" stroke="#c04e7a"/>
    <circle cx="34" cy="35" r="21" fill="url(#gold)" stroke="#cf7a32"/>
    <path d="M18 28Q35 32 52 26L49 39H38L34 33L30 39H21Z" fill="url(#night)" stroke="#49304c"/>
    <path d="M33 46Q38 49 41 44" stroke="#744022" fill="none"/><path d="M24 33L29 31M40 33L45 31" stroke="white"/>`,
  lead: `<path d="M9 32Q-1 16 14 13Q25 11 27 27M37 28Q38 12 49 13Q65 17 54 32" fill="url(#berry)" stroke="#d95a7c"/>
    <path d="M13 29Q17 10 35 19Q59 18 53 44Q51 56 32 56Q7 57 13 29Z" fill="#ffb5c8" stroke="#db7182"/>
    <path d="M16 17L9 7L22 11L28 2L33 14L44 12L37 22Z" fill="url(#gold)" stroke="#bd7830"/>
    <circle cx="24" cy="34" r="2.5" fill="#52253d"/><circle cx="43" cy="34" r="2.5" fill="#52253d"/>
    <path d="M31 39L35 42L31 46" stroke="#cf4360" fill="none" stroke-width="3"/>`,
  hook: `<path d="M24 17C24 2 45 4 41 17Q39 22 32 24V30L7 44Q2 51 11 52H53Q61 51 57 44L32 30" fill="none" stroke="#ac5d2a" stroke-width="7"/>
    <path d="M24 16C24 3 45 4 41 17Q39 21 32 24V29L7 44Q2 50 11 50H53Q61 50 57 44L32 29" fill="none" stroke="#ffcb75" stroke-width="3"/>`,
  save: `<path d="M32 54C-18 24 19 -2 32 19C49 -4 82 24 32 54Z" fill="url(#berry)" stroke="#b33f62"/>
    <path d="M4 29H19L25 21L32 43L39 27L44 34H60" stroke="white" stroke-width="4" fill="none"/>`,
};
const defs = `<defs>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffffaa"/><stop offset="1" stop-color="#ff9f23"/></linearGradient>
<linearGradient id="rose" x2=".4" y2="1"><stop stop-color="#ff584e"/><stop offset="1" stop-color="#bd1042"/></linearGradient>
<linearGradient id="berry" x2=".3" y2="1"><stop stop-color="#ffb6da"/><stop offset=".54" stop-color="#ff6291"/><stop offset="1" stop-color="#f2315b"/></linearGradient>
<linearGradient id="night" x2=".3" y2="1"><stop stop-color="#202344"/><stop offset=".6" stop-color="#4839a0"/><stop offset="1" stop-color="#4da8e2"/></linearGradient></defs>`;
export const giftSrc = Object.fromEntries(
  Object.entries(drawings).map(([id, art]) => [
    id,
    'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">' +
          defs +
          '<g stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
          art +
          '</g></svg>',
      ),
  ]),
);
export async function loadArt() {
  const result = {};
  await Promise.all(
    Object.entries({ ...giftSrc, room: '/art/room.png', field: '/art/field.png', logo: '/art/logo.svg' }).map(
      async ([k, src]) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        result[k] = image;
      },
    ),
  );
  return result;
}
