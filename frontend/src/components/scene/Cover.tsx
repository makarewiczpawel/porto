/** Okładki czytanek: dwanaście małych obrazków z jednego miasta. */
import type { ReactNode } from "react";

import type { Scene } from "@/api/types";

const WINDOW = (x: number, y: number, lit = false) => <rect key={`${x}-${y}`} x={x} y={y} width="8" height="11" rx="1" fill={lit ? "#ffe680" : "#28405e"} stroke="#fff" strokeWidth="1.2" />;

const SCENES: Record<Scene, { bg: string; art: ReactNode }> = {
  cafe: {
    bg: "#f4b62c",
    art: (
      <>
        <rect y="86" width="160" height="34" fill="#8a2f50" />
        <ellipse cx="66" cy="92" rx="42" ry="7" fill="#fff" />
        <path d="M40 48h52v18c0 14-10 24-26 24S40 80 40 66Z" fill="#fff" />
        <path d="M92 54h6a9 9 0 0 1 0 18h-7" fill="none" stroke="#fff" strokeWidth="6" />
        <ellipse cx="66" cy="49" rx="26" ry="6" fill="#4a2c1a" />
        <path d="M56 36c-5-7 5-10 0-18M72 36c-5-7 5-10 0-18" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        <ellipse cx="126" cy="92" rx="20" ry="5" fill="#fff" />
        <path d="M112 80h28l-4 11h-20Z" fill="#e2a24a" />
        <ellipse cx="126" cy="80" rx="14" ry="5" fill="#ffe08a" />
        <path d="M120 79l5 2M129 78l4 2" stroke="#8c4a12" strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  eletrico: {
    bg: "#9fd0ee",
    art: (
      <>
        <path d="M0 120V74l26-14 22 12 30-20 26 16 26-10 30 14v48Z" fill="#b9cfdc" />
        <path d="M0 20h160" stroke="#13243c" strokeWidth="1.5" />
        <path d="M84 38 96 20" stroke="#13243c" strokeWidth="2.5" />
        <rect x="30" y="40" width="104" height="58" rx="9" fill="#f4b62c" />
        <rect x="26" y="36" width="112" height="8" rx="4" fill="#8c5a08" />
        <rect x="30" y="74" width="104" height="24" rx="6" fill="#fff6dc" />
        {[38, 57, 76, 95, 114].map((x) => <rect key={x} x={x} y="50" width="14" height="18" rx="2" fill="#28405e" />)}
        <circle cx="82" cy="86" r="5" fill="#f4b62c" stroke="#13243c" strokeWidth="2" />
        <circle cx="54" cy="100" r="8" fill="#13243c" />
        <circle cx="110" cy="100" r="8" fill="#13243c" />
        <path d="M0 109h160" stroke="#13243c" strokeWidth="3" />
      </>
    ),
  },
  mercado: {
    bg: "#8fc7ad",
    art: (
      <>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${i * 20} 14h20v20a10 10 0 0 1-20 0Z`} fill={i % 2 ? "#fff" : "#cb4526"} />)}
        <path d="M10 44v76M150 44v76" stroke="#4a2c1a" strokeWidth="5" />
        <path d="M14 82h132v38H14Z" fill="#a8683a" />
        <path d="M14 92h132M14 106h132" stroke="#7d4a25" strokeWidth="2" />
        {[26, 42, 58, 34, 50].map((x, i) => <circle key={i} cx={x} cy={i < 3 ? 76 : 64} r="9" fill="#ef8a1e" />)}
        {[80, 94].map((x) => <circle key={x} cx={x} cy="75" r="9" fill="#cb4526" />)}
        <path d="M110 78q14-14 30 0q-16 12-30 0ZM136 78l9-6v12Z" fill="#4c86ba" />
        <circle cx="117" cy="76" r="1.5" fill="#13243c" />
      </>
    ),
  },
  praia: {
    bg: "#a9daf0",
    art: (
      <>
        <circle cx="126" cy="26" r="14" fill="#f4b62c" />
        <path d="M0 58h160v26H0Z" fill="#17457f" />
        <path d="M0 80q20-9 40 0t40 0 40 0 40 0v40H0Z" fill="#fff" />
        <path d="M0 86q20-9 40 0t40 0 40 0 40 0v34H0Z" fill="#f1d9a4" />
        <path d="M62 108 48 48" stroke="#4a2c1a" strokeWidth="3" />
        <path d="M14 62A36 36 0 0 1 82 46Z" fill="#cb4526" />
        <path d="M30 58A36 36 0 0 1 47 27 34 34 0 0 1 64 50Z" fill="#fff" />
        <rect x="84" y="102" width="46" height="9" rx="2" fill="#8a2f50" transform="rotate(-5 107 106)" />
      </>
    ),
  },
  chuva: {
    bg: "#8fa9c4",
    art: (
      <>
        <path d="M18 12 12 26M46 6 40 20M78 14l-6 14M112 6l-6 14M142 14l-6 14M30 44l-6 14M140 48l-6 14" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".75" />
        <path d="M80 36v62a9 9 0 0 1-18 0" fill="none" stroke="#4a2c1a" strokeWidth="4" strokeLinecap="round" />
        <path d="M28 74a52 46 0 0 1 104 0q-9-9-17 0-9-9-18 0-9-9-17 0-9-9-18 0-9-9-17 0-8-9-17 0Z" fill="#cb4526" />
        <path d="M62 74q2-28 18-46 16 18 17 46-9-9-17 0-9-9-18 0Z" fill="#e2745b" />
        <path d="M0 112h160v8H0Z" fill="#17457f" />
        <path d="M20 112h24M100 112h34" stroke="#fff" strokeWidth="2" opacity=".6" />
      </>
    ),
  },
  ponte: {
    bg: "#ffcfa8",
    art: (
      <>
        <circle cx="112" cy="40" r="13" fill="#fff0c4" />
        <path d="M0 96V62h14V50h16v12h10v34ZM160 96V58h-14V46h-14v18h-10v32Z" fill="#cf8a78" />
        <path d="M0 50h160" stroke="#28405e" strokeWidth="7" />
        <path d="M16 100C34 40 126 40 144 100" fill="none" stroke="#28405e" strokeWidth="6" />
        <path d="M34 50v28M52 50v13M108 50v13M126 50v28M80 50v6" stroke="#28405e" strokeWidth="3" />
        <path d="M14 82h132" stroke="#28405e" strokeWidth="4" />
        <path d="M0 96h160v24H0Z" fill="#17457f" />
        <path d="M18 106h22M66 112h30M116 105h26" stroke="#ffcfa8" strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  comboio: {
    bg: "#8fc7ad",
    art: (
      <>
        <path d="M0 84q40-32 80-10t80-10v56H0Z" fill="#5fa588" />
        <path d="M-6 44h112q30 0 42 34v16H-6Z" fill="#fff" />
        <path d="M-6 74h152l2 8v12H-6Z" fill="#cb4526" />
        <path d="M108 52q18 4 26 20h-26Z" fill="#28405e" />
        {[6, 38, 70].map((x) => <rect key={x} x={x} y="53" width="24" height="16" rx="3" fill="#28405e" />)}
        <path d="M0 100h160" stroke="#13243c" strokeWidth="4" />
        {[10, 34, 58, 82, 106, 130].map((x) => <path key={x} d={`M${x} 102v9`} stroke="#4a2c1a" strokeWidth="5" />)}
      </>
    ),
  },
  cozinha: {
    bg: "#ee9a86",
    art: (
      <>
        <rect y="90" width="160" height="30" fill="#fff" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${i * 20 + 10} 96l8 9-8 9-8-9Z`} fill="#4c86ba" />)}
        <path d="M34 50h80v28a14 14 0 0 1-14 14H48a14 14 0 0 1-14-14Z" fill="#17457f" />
        <path d="M34 60H22M114 60h12" stroke="#17457f" strokeWidth="8" strokeLinecap="round" />
        <ellipse cx="74" cy="50" rx="40" ry="8" fill="#5fa055" />
        <circle cx="58" cy="49" r="4" fill="#8a2f50" />
        <circle cx="84" cy="51" r="4" fill="#8a2f50" />
        <path d="M60 34c-5-7 5-10 0-18M78 34c-5-7 5-10 0-18" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M96 48 118 12" stroke="#a8683a" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
  casa: {
    bg: "#a9daf0",
    art: (
      <>
        <path d="M34 48 44 24h72l10 24Z" fill="#c4502f" />
        <rect x="38" y="48" width="84" height="72" fill="#f0c04b" />
        <path d="M98 26V12h10v14" fill="#d8b89a" />
        {[48, 76, 104].map((x) => WINDOW(x, 56, x === 76))}
        {[48, 104].map((x) => WINDOW(x, 78))}
        <path d="M70 120V94a10 10 0 0 1 20 0v26Z" fill="#1b7458" />
        <circle cx="86" cy="107" r="1.5" fill="#f4b62c" />
        <path d="M44 92h16M100 92h16" stroke="#13243c" strokeWidth="2" />
        <circle cx="18" cy="96" r="14" fill="#5fa588" />
        <path d="M18 98v22" stroke="#4a2c1a" strokeWidth="4" />
      </>
    ),
  },
  festa: {
    bg: "#7c2145",
    art: (
      <>
        <path d="M0 22q40 22 80 0t80 0" fill="none" stroke="#fff" strokeWidth="2" />
        {[10, 30, 50, 70, 94, 114, 134].map((x, i) => <path key={x} d={`M${x} ${27 + (i % 3) * 3}h12l-6 12Z`} fill={["#f4b62c", "#cb4526", "#8fc7ad"][i % 3]} />)}
        {([[36, 74, 1.3, "#cb4526"], [84, 60, 1.7, "#f4b62c"], [130, 82, 1.1, "#ee9a86"]] as const).map(([x, y, s, fill]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M-12-10Q0-24 12-10L7 12H-7Z" fill={fill} />
            <path d="M-4-15-3 12M4-15 3 12" stroke="#fff" strokeWidth="1.2" opacity=".6" />
            <path d="M-4 12h8l-2 6h-4Z" fill="#fff0a8" />
          </g>
        ))}
        <path d="M0 120v-14h18v-10h20v14h24V98h18v12h26V96h20v12h34v12Z" fill="#4d1029" />
      </>
    ),
  },
  noite: {
    bg: "#3c5a94",
    art: (
      <>
        <path d="M128 14a18 18 0 1 0 14 28 15 15 0 0 1-14-28Z" fill="#fff0c4" />
        {[[20, 18], [52, 30], [88, 14], [104, 40]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" fill="#fff" />)}
        <path d="M8 58h46v62H8Z" fill="#8a2f50" />
        <path d="M54 44h50v76H54Z" fill="#2f7f8f" />
        <path d="M104 62h48v58h-48Z" fill="#e2745b" />
        <path d="M4 58l8-10h38l8 10ZM100 62l8-10h40l8 10Z" fill="#b8472a" />
        {[18, 36].map((x) => WINDOW(x, 68))}
        {[62, 76, 90].map((x) => WINDOW(x, 54, x === 76))}
        {[62, 76, 90].map((x) => WINDOW(x, 74))}
        {[114, 134].map((x) => WINDOW(x, 72))}
        <path d="M70 120V98h18v22Z" fill="#f4b62c" />
        <circle cx="84" cy="110" r="1.8" fill="#13243c" />
      </>
    ),
  },
  cidade: {
    bg: "#ffe3c4",
    art: (
      <>
        <circle cx="30" cy="28" r="13" fill="#f4b62c" />
        <path d="M66 120V34h6V20h4l6-14 6 14h4v14h6v86Z" fill="#c9a88f" />
        <circle cx="82" cy="46" r="7" fill="#fff" />
        <path d="M82 41v5l4 2" stroke="#13243c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M4 66h40v54H4Z" fill="#c9482a" />
        <path d="M44 80h26v40H44Z" fill="#8fc7ad" />
        <path d="M96 72h30v48H96Z" fill="#4c86ba" />
        <path d="M126 58h32v62h-32Z" fill="#e9a02c" />
        {[12, 28].map((x) => WINDOW(x, 74))}
        {[12, 28].map((x) => WINDOW(x, 94, x === 12))}
        {[53, 102, 116].map((x) => WINDOW(x > 100 ? x - 1 : x, 88, x === 53))}
        {[132, 146].map((x) => WINDOW(x, 68, x === 146))}
        {[132, 146].map((x) => WINDOW(x, 90))}
      </>
    ),
  },
};

export function Cover({ scene, className }: { scene: Scene; className?: string }) {
  const picture = SCENES[scene] ?? SCENES.cidade;
  return (
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" className={className} style={{ background: picture.bg }} aria-hidden="true">
      {picture.art}
    </svg>
  );
}
