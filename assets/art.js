/* =========================================================
   이상형 도감 — 통일 톤 일러스트 시스템 (자체 제작 SVG)
   ========================================================= */
(function (global) {
  "use strict";

  let uid = 0;
  const nid = () => "a" + ++uid;

  function skinShade(hex) {
    return shade(hex, -0.09);
  }
  function shade(hex, amt) {
    const h = hex.replace("#", "");
    const n = parseInt(
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h,
      16
    );
    let r = (n >> 16) & 255,
      g = (n >> 8) & 255,
      b = n & 255;
    const f = (v) =>
      Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    r = f(r);
    g = f(g);
    b = f(b);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  /* ---------- hair ---------- */
  function hairBack(style, color, dark) {
    switch (style) {
      case "long":
        return `<path d="M150 44c-40 0-62 27-62 66v78c0 13 9 19 19 14 6-3 8-11 8-21v-44h70v44c0 10 2 18 8 21 10 5 19-1 19-14V110c0-39-22-66-62-66z" fill="${dark}"/>`;
      case "wave":
        return `<path d="M150 44c-40 0-62 27-62 66v66c-6 6-6 14 0 20 6 6 16 4 18-4v-12h88v12c2 8 12 10 18 4 6-6 6-14 0-20v-66c0-39-22-66-62-66z" fill="${dark}"/>`;
      case "bun":
        return `<circle cx="150" cy="52" r="23" fill="${dark}"/><path d="M150 46c-36 0-56 25-56 62v34c0 11 7 16 15 13 5-2 7-8 7-16v-14h68v14c0 8 2 14 7 16 8 3 15-2 15-13V108c0-37-20-62-56-62z" fill="${dark}"/>`;
      case "perm":
        return `<circle cx="150" cy="52" r="23" fill="${dark}"/><circle cx="118" cy="66" r="17" fill="${dark}"/><circle cx="182" cy="66" r="17" fill="${dark}"/><path d="M150 46c-36 0-56 25-56 62v34c0 11 7 16 15 13 5-2 7-8 7-16v-14h68v14c0 8 2 14 7 16 8 3 15-2 15-13V108c0-37-20-62-56-62z" fill="${dark}"/>`;
      case "bob":
        return `<path d="M150 44c-37 0-58 26-58 64v46c0 11 8 16 16 13 5-2 7-9 7-17v-24h70v24c0 8 2 15 7 17 8 3 16-2 16-13v-46c0-38-21-64-58-64z" fill="${dark}"/>`;
      case "short":
      default:
        return `<path d="M150 46c-34 0-55 24-55 60v14c0 10 6 14 13 11 5-2 6-8 7-15l1-10h68l1 10c1 7 2 13 7 15 7 3 13-1 13-11V106c0-36-21-60-55-60z" fill="${dark}"/>`;
    }
  }

  function hairFront(style, color, dark) {
    const base = `<path d="M96 124c0-42 22-70 54-70s54 28 54 70c-3-16-9-27-17-34-11 9-24 13-37 13s-26-4-37-13c-8 7-14 18-17 34z" fill="${color}"/>`;
    switch (style) {
      case "long":
      case "wave":
      case "bob":
        return (
          base +
          `<path d="M100 118c10-10 22-16 34-16 7 0 11 2 16 5-6 6-14 9-24 9-10 0-18 1-26 2z" fill="${dark}" opacity=".55"/>`
        );
      case "bun":
        return base;
      case "perm":
        return `<path d="M99 118c4-26 20-44 40-48-6 10-6 20 0 28 8-10 20-16 32-15-8 6-12 14-11 22 8-6 18-8 26-4-14 4-24 10-30 19-16 4-38 2-57-2z" fill="${color}"/>`;
      case "short":
        return `<path d="M99 116c6-30 26-48 51-48 26 0 44 16 50 44-8-13-20-21-32-23-6 8-16 13-28 14-14 1-28 3-41 13z" fill="${color}"/>`;
      default:
        return base;
    }
  }

  /* ---------- face ---------- */
  function eyes(kind, color) {
    if (kind === "smile")
      return `<path d="M126 132c4-6 12-6 16 0" stroke="${color}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
              <path d="M158 132c4-6 12-6 16 0" stroke="${color}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
    if (kind === "sleepy")
      return `<path d="M124 133c5 4 12 4 17 0" stroke="${color}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
              <path d="M159 133c5 4 12 4 17 0" stroke="${color}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
    return `<ellipse cx="133" cy="132" rx="4.4" ry="5.2" fill="${color}"/>
            <ellipse cx="167" cy="132" rx="4.4" ry="5.2" fill="${color}"/>
            <circle cx="134.6" cy="130.2" r="1.6" fill="#fff"/>
            <circle cx="168.6" cy="130.2" r="1.6" fill="#fff"/>`;
  }

  function mouth(kind, color) {
    if (kind === "smirk")
      return `<path d="M144 152c5 4 11 4 15-1" stroke="${color}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
    if (kind === "open")
      return `<path d="M142 150c3 8 13 8 16 0z" fill="${color}"/>`;
    return `<path d="M143 149c4 6 10 6 14 0" stroke="${color}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  }

  /* ---------- main ---------- */
  function charArt(o) {
    o = Object.assign(
      {
        skin: "#f4cfba",
        hair: "#3a2b2a",
        style: "bob",
        top: "#e2617b",
        top2: null,
        bg1: "#ffe6ec",
        bg2: "#fff6ee",
        bg3: "#ffd9c2",
        eye: "dot",
        mouth: "smile",
        acc: [],
        crop: false,
        flip: false,
      },
      o
    );
    const id = nid();
    const dark = shade(o.hair, -0.22);
    const topDark = shade(o.top, -0.16);
    const top2 = o.top2 || shade(o.top, 0.32);
    const faceColor = "#2a2226";
    const acc = o.acc || [];
    const spark = (x, y, s, c, op) =>
      `<path d="M${x} ${y - s}q${s * 0.18} ${s * 0.82} ${s} ${s}q-${s * 0.82} ${s * 0.18}-${s} ${s}q-${s * 0.18}-${s * 0.82}-${s}-${s}q${s * 0.82}-${s * 0.18} ${s}-${s}z" fill="${c}" opacity="${op}"/>`;

    const viewBox = o.crop ? "64 46 172 172" : "0 0 300 300";

    let extras = "";
    if (acc.includes("glasses"))
      extras += `<g stroke="${shade(o.hair, 0.1)}" stroke-width="3" fill="none" opacity=".92">
        <rect x="117" y="121" width="30" height="24" rx="10"/><rect x="153" y="121" width="30" height="24" rx="10"/>
        <path d="M147 131h6"/></g>`;
    if (acc.includes("earring"))
      extras += `<circle cx="101" cy="150" r="3.4" fill="${o.bg3}"/><circle cx="199" cy="150" r="3.4" fill="${o.bg3}"/>`;
    if (acc.includes("pin"))
      extras += `<path d="M186 96l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="${o.bg2}" opacity=".95"/>`;
    if (acc.includes("freckle"))
      extras += `<g fill="${shade(o.skin, -0.2)}" opacity=".5"><circle cx="122" cy="144" r="1.6"/><circle cx="128" cy="147" r="1.4"/><circle cx="176" cy="144" r="1.6"/><circle cx="170" cy="147" r="1.4"/></g>`;

    return `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
<defs>
  <linearGradient id="bg${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${o.bg1}"/><stop offset=".55" stop-color="${o.bg2}"/><stop offset="1" stop-color="${o.bg3}"/>
  </linearGradient>
  <linearGradient id="tp${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${o.top}"/><stop offset="1" stop-color="${topDark}"/>
  </linearGradient>
  <radialGradient id="gl${id}" cx=".5" cy=".42" r=".6">
    <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="cl${id}"><rect width="300" height="300" rx="0"/></clipPath>
</defs>
<g clip-path="url(#cl${id})">
  <rect width="300" height="300" fill="url(#bg${id})"/>
  <circle cx="248" cy="66" r="58" fill="#fff" opacity=".34"/>
  <circle cx="44" cy="238" r="70" fill="#fff" opacity=".26"/>
  <circle cx="150" cy="150" r="120" fill="url(#gl${id})"/>
  ${spark(56, 76, 9, "#fff", ".85")}${spark(238, 196, 7, "#fff", ".7")}${spark(214, 44, 5, "#fff", ".6")}
  <g transform="${o.flip ? "translate(300,0) scale(-1,1)" : ""}">
    ${hairBack(o.style, o.hair, dark)}
    <rect x="136" y="164" width="28" height="52" rx="13" fill="${skinShade(o.skin)}"/>
    <path d="M52 300c8-58 48-104 98-104s90 46 98 104z" fill="url(#tp${id})"/>
    <path d="M122 206c9 13 17 18 28 18s19-5 28-18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".3"/>
    <ellipse cx="150" cy="132" rx="47" ry="51" fill="${o.skin}"/>
    <ellipse cx="103" cy="136" rx="8" ry="10" fill="${skinShade(o.skin)}"/>
    <ellipse cx="197" cy="136" rx="8" ry="10" fill="${skinShade(o.skin)}"/>
    <ellipse cx="150" cy="184" rx="15" ry="6" fill="${skinShade(o.skin)}" opacity=".85"/>
    <ellipse cx="122" cy="146" rx="8" ry="5" fill="${o.top}" opacity=".22"/>
    <ellipse cx="178" cy="146" rx="8" ry="5" fill="${o.top}" opacity=".22"/>
    ${eyes(o.eye, faceColor)}
    ${mouth(o.mouth, faceColor)}
    ${hairFront(o.style, o.hair, dark)}
    ${acc.includes("catear") ? `<path d="M112 72l6 22 18-12z" fill="${o.hair}"/><path d="M188 72l-6 22-18-12z" fill="${o.hair}"/>` : ""}
    ${extras}
  </g>
</g>
</svg>`;
  }

  global.Illust = { charArt, shade };
})(window);
