// 콜렉션 장소의 배경 그림(350×245). 아이가 고른 물건은 SPOTS의 자리에 놓인다.
// x, y: 그림 안의 자리(%), s: 물건 크기(1 = 보통)

export const SPOTS = {
  room: {
    window: { x: 50, y: 27, s: 1 },
    lamp: { x: 84, y: 39, s: 0.95 },
    bed: { x: 18, y: 65, s: 1.4 },
    toy: { x: 51, y: 80, s: 1 },
    plant: { x: 86, y: 78, s: 1.15 },
  },
  spaceship: {
    planet: { x: 66, y: 25, s: 1.2 },
    porthole: { x: 26, y: 27, s: 1 },
    robot: { x: 15, y: 74, s: 1.2 },
    console: { x: 50, y: 69, s: 1 },
    booster: { x: 85, y: 73, s: 1.15 },
  },
  castle: {
    flag: { x: 83, y: 23, s: 1 },
    torch: { x: 17, y: 34, s: 1 },
    throne: { x: 50, y: 53, s: 1.35 },
    pet: { x: 18, y: 77, s: 1.2 },
    gem: { x: 83, y: 68, s: 1 },
  },
};

const dots = (list, fill, o = 1) =>
  `<g fill="${fill}" opacity="${o}">${list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>`;
const spark = (x, y, r, fill = "#FFE9A8") =>
  `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}"/>`;

const room = `
  <defs>
    <linearGradient id="scRw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE3D2"/><stop offset="1" stop-color="#FFD0BC"/></linearGradient>
    <linearGradient id="scRf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9B78F"/><stop offset="1" stop-color="#D79B70"/></linearGradient>
    <linearGradient id="scRl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="350" height="160" fill="url(#scRw)"/>
  <g fill="#fff" opacity=".2">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${i * 54 - 8}" width="26" height="160"/>`).join("")}</g>
  <path d="M0 0 H350 V6 H0Z" fill="#F6B79E" opacity=".6"/>
  <path d="M0 12 Q58 40 116 14 Q175 42 234 14 Q292 40 350 12" fill="none" stroke="#C98B74" stroke-width="1.6"/>
  ${[[24, 22, "#A585E0"], [58, 27, "#FFC247"], [92, 22, "#7FC8B4"], [258, 23, "#FFC247"], [292, 27, "#A585E0"], [326, 22, "#F58FA6"]].map(([x, y, c]) => `<path d="M${x - 9} ${y - 2} H${x + 9} L${x} ${y + 14}Z" fill="${c}"/>`).join("")}
  <rect x="131" y="29" width="88" height="80" rx="12" fill="#B98466"/>
  <rect x="131" y="26" width="88" height="80" rx="12" fill="#fff"/>
  <rect x="138" y="33" width="74" height="66" rx="8" fill="#CBE6FA"/>
  <path d="M138 82 Q158 68 176 82 T212 78 V91 Q212 99 204 99 H146 Q138 99 138 91Z" fill="#A9DBB4"/>
  <path d="M138 58 L163 33 H184 L138 79Z" fill="#fff" opacity=".45"/>
  <path d="M131 109 L219 109 L272 245 H98Z" fill="url(#scRl)" opacity=".55"/>
  <rect y="154" width="350" height="9" fill="#FFF3EA"/><rect y="162" width="350" height="2" fill="#C98B66" opacity=".5"/>
  <rect y="163" width="350" height="82" fill="url(#scRf)"/>
  <g stroke="#C68A60" stroke-width="1.4" opacity=".55"><path d="M0 184 H350 M0 209 H350 M46 163 V184 M150 163 V184 M262 163 V184 M92 184 V209 M212 184 V209 M320 184 V209 M34 209 V245 M168 209 V245 M282 209 V245"/></g>
  <ellipse cx="178" cy="207" rx="98" ry="29" fill="#8F69C6" opacity=".25"/>
  <ellipse cx="178" cy="204" rx="98" ry="29" fill="#C3A6EC"/><ellipse cx="178" cy="204" rx="80" ry="22" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="7 7" opacity=".75"/>
  <rect x="262" y="118" width="66" height="8" rx="4" fill="#fff"/><rect x="262" y="123" width="66" height="3" rx="1.5" fill="#D8A182"/>
  <path d="M272 126 V136 M318 126 V136" stroke="#D8A182" stroke-width="4" stroke-linecap="round"/>`;

const spaceship = `
  <defs>
    <linearGradient id="scSw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9DCFA"/><stop offset="1" stop-color="#AEB4EC"/></linearGradient>
    <linearGradient id="scSs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B2566"/><stop offset=".6" stop-color="#4A3A92"/><stop offset="1" stop-color="#8558B8"/></linearGradient>
    <linearGradient id="scSd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F3FF"/><stop offset="1" stop-color="#BFC3F0"/></linearGradient>
    <linearGradient id="scSf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8388D0"/><stop offset="1" stop-color="#6A6DB8"/></linearGradient>
  </defs>
  <rect width="350" height="245" fill="url(#scSw)"/>
  <path d="M0 40 H16 M334 40 H350 M0 150 H20 M330 150 H350" stroke="#8E94DA" stroke-width="3"/>
  <path d="M24 34 Q28 12 60 12 H290 Q322 12 326 34 L332 112 Q332 132 310 134 H40 Q18 132 18 112Z" fill="#8488D2"/>
  <path d="M24 30 Q28 8 60 8 H290 Q322 8 326 30 L332 108 Q332 128 310 130 H40 Q18 128 18 108Z" fill="#fff"/>
  <path d="M34 34 Q36 18 62 18 H288 Q314 18 316 34 L321 104 Q321 119 304 120 H46 Q29 119 29 104Z" fill="url(#scSs)"/>
  ${dots([[52, 40, 1.4], [130, 30, 1.8], [150, 62, 1.2], [180, 34, 1.3], [292, 38, 1.8], [302, 76, 1.3], [124, 92, 1.6], [178, 98, 1.3], [62, 104, 1.5], [280, 104, 1.4], [40, 74, 1.3]], "#fff", 0.9)}
  ${spark(158, 44, 8)}${spark(296, 58, 6)}${spark(138, 74, 5, "#C9F3FF")}
  <path d="M29 104 Q110 78 180 104 T321 96 V104 Q321 119 304 120 H46 Q29 119 29 104Z" fill="#B58BE6" opacity=".4"/>
  <circle cx="91" cy="66" r="35" fill="none" stroke="#C9CCF6" stroke-width="7"/><circle cx="91" cy="66" r="31" fill="#1F1A4E" opacity=".45"/>
  <path d="M240 18 L200 120 H222 L262 18Z" fill="#fff" opacity=".09"/>
  <rect y="190" width="350" height="55" fill="url(#scSf)"/>
  <path d="M0 208 H350 M0 226 H350 M70 190 L40 245 M280 190 L310 245 M175 190 V245" stroke="#5A5DA6" stroke-width="1.6" opacity=".7"/>
  <path d="M98 214 L112 150 Q114 142 124 142 H226 Q236 142 238 150 L252 214Z" fill="#6E72C2"/>
  <path d="M98 208 L112 145 Q114 137 124 137 H226 Q236 137 238 145 L252 208Z" fill="url(#scSd)"/>
  <rect x="140" y="146" width="70" height="46" rx="10" fill="#5E54B0" opacity=".28"/>
  ${dots([[124, 158, 4.5]], "#FF8FA8")}${dots([[122, 174, 4.5]], "#FFC247")}${dots([[120, 190, 4.5]], "#7FD6B8")}
  <rect x="219" y="152" width="12" height="5" rx="2.5" fill="#A585E0"/><rect x="221" y="163" width="12" height="5" rx="2.5" fill="#A585E0"/><rect x="223" y="174" width="12" height="5" rx="2.5" fill="#7FC8F0"/>`;

const castle = `
  <defs>
    <linearGradient id="scCw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CDB4EE"/><stop offset="1" stop-color="#E8D3F8"/></linearGradient>
    <linearGradient id="scCs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5B45A6"/><stop offset=".6" stop-color="#B376CF"/><stop offset="1" stop-color="#FFC2B4"/></linearGradient>
    <linearGradient id="scCr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9527A"/><stop offset="1" stop-color="#B93A66"/></linearGradient>
    <radialGradient id="scCg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="350" height="245" fill="url(#scCw)"/>
  <g fill="none" stroke="#B296DC" stroke-width="1.6" opacity=".55"><path d="M0 30 H350 M0 60 H350 M0 90 H350 M0 120 H350 M0 150 H350 M40 0 V30 M100 0 V30 M250 0 V30 M310 0 V30 M20 30 V60 M76 30 V60 M276 30 V60 M334 30 V60 M46 60 V90 M96 60 V90 M256 60 V90 M310 60 V90 M22 90 V120 M74 90 V120 M280 90 V120 M332 90 V120 M46 120 V150 M98 120 V150 M254 120 V150 M308 120 V150"/></g>
  <path d="M112 172 V84 Q112 18 175 12 Q238 18 238 84 V172Z" fill="#A98AD8"/>
  <path d="M119 172 V86 Q120 26 175 20 Q230 26 231 86 V172Z" fill="#F7EEFF"/>
  <path d="M126 172 V88 Q127 34 175 28 Q223 34 224 88 V172Z" fill="url(#scCs)"/>
  <circle cx="198" cy="62" r="11" fill="#FFF3C4"/><circle cx="203" cy="58" r="10" fill="#8259B8"/>
  ${dots([[146, 70, 1.5], [160, 50, 1.8], [182, 84, 1.3], [208, 88, 1.5], [138, 96, 1.4]], "#fff", 0.95)}${spark(152, 88, 6)}${spark(180, 46, 5)}
  <path d="M126 152 L140 138 L150 148 L160 128 L170 146 H182 L192 130 L202 148 L212 138 L224 152 V172 H126Z" fill="#6E4FAE" opacity=".6"/>
  <rect y="168" width="350" height="77" fill="#CDAFE9"/>
  <path d="M0 168 H350 V174 H0Z" fill="#fff" opacity=".5"/>
  <g fill="#fff" opacity=".22"><path d="M20 174 H70 L46 196 H-10Z M282 174 H330 L360 196 H306Z M-20 220 H28 L4 245 H-50Z M322 220 H372 L400 245 H346Z M46 196 H92 L74 220 H28Z M258 196 H306 L322 220 H276Z"/></g>
  <path d="M136 180 H214 L252 245 H98Z" fill="url(#scCr)"/><path d="M143 180 L112 245 M207 180 L238 245" stroke="#FFD98A" stroke-width="3"/>
  <path d="M116 166 H234 V178 H116Z" fill="#F7EEFF"/><path d="M106 177 H244 V188 H106Z" fill="#E3D0F6"/><path d="M106 186 H244 V190 H106Z" fill="#A98AD8" opacity=".5"/>
  <circle cx="60" cy="80" r="52" fill="url(#scCg)"/>
  <path d="M48 106 H72 L66 122 H54Z" fill="#9A73CB"/><path d="M44 102 H76 V108 H44Z" fill="#7C59BA"/>
  <path d="M262 22 H318" stroke="#7C59BA" stroke-width="6" stroke-linecap="round"/><circle cx="260" cy="22" r="5" fill="#FFC247"/><circle cx="320" cy="22" r="5" fill="#FFC247"/>
  <path d="M268 192 H314 L308 222 H274Z" fill="#F7EEFF"/><path d="M262 186 H320 V195 H262Z" fill="#fff"/><path d="M262 195 H320 V198 H262Z" fill="#A98AD8" opacity=".5"/><path d="M264 220 H318 V228 H264Z" fill="#E3D0F6"/>`;

const ART = { room, spaceship, castle };

export const sceneArt = (id) =>
  `<svg viewBox="0 0 350 245" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[id] || ART.room}</svg>`;
