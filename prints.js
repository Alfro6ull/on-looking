// Reuse a single set of paths across the palette plates, textile and book jacket.
(() => {
  "use strict";
  const sheet = document.createElement("div");
  sheet.setAttribute("aria-hidden", "true");
  sheet.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" style="width:0;height:0;position:absolute;overflow:hidden">
    <defs>
      <g id="print-blade">
        <path fill="var(--print-ink)" d="M0 0C-28-24-25-78 0-122C8-94 46-68 0 0Z"/>
        <path fill="none" stroke="var(--print-ground)" stroke-width="1.55" d="M0 1Q5-67-1-113M1-17Q-14-30-17-51M2-37Q-11-50-15-68M2-55Q-9-68-10-83M2-71Q-7-82-7-94M2-22Q17-41 19-56M2-43Q16-59 16-75M2-61Q12-75 10-84M2-79L6-92"/>
      </g>
      <g id="print-spray">
        <path d="M0 8Q-16-108 10-208" fill="none" stroke="var(--print-ink)" stroke-width="3"/>
        <use href="#print-blade" transform="translate(7 -191) rotate(18) scale(.7 .67)"/>
        <use href="#print-blade" transform="translate(1 -162) rotate(-28) scale(.77 .78)"/>
        <use href="#print-blade" transform="translate(-3 -137) rotate(40) scale(.87 .92)"/>
        <use href="#print-blade" transform="translate(-6 -105) rotate(-46) scale(1 .96)"/>
        <use href="#print-blade" transform="translate(-6 -75) rotate(56) scale(1.04 1.03)"/>
        <use href="#print-blade" transform="translate(-5 -45) rotate(-64) scale(1.12 1.11)"/>
        <use href="#print-blade" transform="translate(-1 -10) rotate(72) scale(1.2 1.15)"/>
      </g>
      <g id="print-side" fill="var(--print-ink)">
        <path d="M1 4C6-23 56-65 85-64C95-63 87-25 72-9C66-2 50 2 44 3C78 11 43 58 26 55C10 53 3 29 1 4Z"/>
        <g fill="var(--print-ground)">
          <path d="M7-3Q45-52 82-60Q64-43 7-3M10-2L73-44Q69-23 10-2M11 1Q61-22 70-22Q57-2 11 1M10 6Q27 10 38 44Q13 36 10 6M15 5Q37 4 47 32Q38 34 15 5"/>
          <circle cx="82" cy="-39" r="2.5"/><circle cx="77" cy="-29" r="2.5"/><circle cx="67" cy="-12" r="2.3"/><circle cx="34" cy="48" r="2.3"/><circle cx="25" cy="46" r="2.5"/>
        </g>
        <path fill="var(--print-spot)" d="M7 11Q13 31 31 42Q13 43 7 11M23 5Q45-1 50 20Q43 10 23 5"/>
        <path fill="none" stroke="var(--print-ink)" stroke-width="1.45" d="M0-6Q6-29 14-35"/>
        <circle cx="14" cy="-35" r="2"/>
      </g>
      <g id="print-moth">
        <use href="#print-side"/><use href="#print-side" transform="scale(-1 1)"/>
        <ellipse fill="var(--print-ink)" rx="4.5" ry="22" cy="8"/>
        <ellipse fill="var(--print-spot)" rx="1.8" ry="12" cy="14"/>
      </g>
      <g id="print-garden">
        <circle cx="168" cy="64" r="36" fill="var(--print-spot)"/>
        <use href="#print-moth" transform="translate(77 83) rotate(-21) scale(.67)"/>
        <use href="#print-spray" transform="translate(18 347) rotate(-15) scale(.83)"/>
        <use href="#print-spray" transform="translate(127 348) rotate(28) scale(1.06)"/>
        <use href="#print-spray" transform="translate(255 373) rotate(-12) scale(.64)"/>
        <g fill="var(--print-spot)"><circle cx="109" cy="168" r="8"/><circle cx="99" cy="155" r="5"/><circle cx="115" cy="150" r="6"/></g>
      </g>
      <g id="print-medallion">
        <use href="#print-moth" transform="scale(.48)"/>
        <g fill="var(--print-spot)"><path d="M0 32Q4 46 14 50Q3 54 0 68Q-3 54-14 50Q-4 46 0 32Z"/><circle cx="53" cy="0" r="3"/><circle cx="-53" cy="0" r="3"/></g>
        <use href="#print-blade" transform="translate(17 47) rotate(51) scale(.55 .42)"/>
        <use href="#print-blade" transform="translate(-17 47) rotate(-51) scale(-.55 .42)"/>
      </g>
      <g id="print-repeat">
        <use href="#print-medallion" x="-120"/><use href="#print-medallion"/><use href="#print-medallion" x="120"/><use href="#print-medallion" x="240"/>
      </g>
      <g id="print-textile">
        <use href="#print-repeat" x="60" y="-55"/><use href="#print-repeat" y="20"/>
        <use href="#print-repeat" x="60" y="95"/><use href="#print-repeat" y="170"/>
        <use href="#print-repeat" x="60" y="245"/><use href="#print-repeat" y="320"/>
      </g>
      <g id="print-cover">
        <rect x="10" y="10" width="220" height="280" fill="none" stroke="var(--print-ink)" stroke-width="1.5"/>
        <g fill="var(--print-ink)" text-anchor="middle" font-family="Baskerville,Georgia,serif">
          <text x="120" y="70" font-size="66" letter-spacing="-2">Imago</text>
          <text x="120" y="271" font-size="22" letter-spacing="7">蝶 变</text>
        </g>
        <path d="M29 91H211M29 237H211" stroke="var(--print-ink)" stroke-width="1.4"/>
        <circle cx="120" cy="164" r="58" fill="var(--print-spot)"/>
        <use href="#print-moth" transform="translate(120 168) scale(1.06)"/>
      </g>
    </defs>
    </svg>`;
  document.body.append(sheet);
  const scenes = {garden:"植物插画",textile:"织物纹样",cover:"书籍封面"};
  function print(colors, scene = "garden", wide = false) {
    const [a,b=a,c=b] = colors;
    const variables = "--print-ground:"+a.hex+";--print-ink:"+b.hex+";--print-spot:"+c.hex;
    return `<svg class="colour-print" style="${variables};background:${a.hex}" viewBox="0 0 240 300"
      preserveAspectRatio="xMidYMid ${wide ? "slice" : "meet"}" role="img" aria-label="${scenes[scene]}"><use href="#print-${scene}"/></svg>`;
  }
  window.MuseumPrints = Object.freeze({scenes,print});
})();
