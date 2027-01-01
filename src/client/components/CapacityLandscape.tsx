import { useId } from 'react'

const FIR = 'M0 0l-2.2 9h1.3L-4 16l2-.6-4 8 3.4-.7-4.7 8.5h6.4v4h1.8v-4h6.4l-4.7-8.5 3.4.7-4-8 2 .6L.9 9h1.3Z'
const TREES = [
  [391, 138.54, 0.34], [404, 132.45, 0.45], [411, 133.97, 0.37], [425, 123.32, 0.72],
  [431, 128.02, 0.42], [444, 118.46, 0.66], [452, 122.5, 0.5], [466, 109, 1],
  [477, 114.36, 0.56], [484, 96.82, 1.22], [502, 104.56, 0.76], [515, 85.35, 1.35],
  [101, 91.45, 1.45], [129, 100.52, 0.92], [147, 117.17, 0.57], [163, 107.1, 1.1],
  [189, 119.99, 0.79], [202, 130.98, 0.58], [227, 144.02, 0.42],
] as const

/** 渐变和蒙版均为实例私有，多个工作台或同页图表之间不会串色。 */
export function CapacityLandscape(): JSX.Element {
  const id = useId()
  return (
    <svg className="wb-land" viewBox="0 0 520 184" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-mist`} x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="white" stopOpacity="0"/>
          <stop offset=".4" stopColor="white"/>
        </linearGradient>
        <mask id={`${id}-fade`}>
          <rect width="520" height="184" fill={`url(#${id}-mist)`}/>
        </mask>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2=".2" y2="1">
          <stop stopColor="var(--wb-sky-top)"/>
          <stop offset=".72" stopColor="var(--wb-sky-mist)"/>
          <stop offset="1" stopColor="var(--wb-sky-glow)"/>
        </linearGradient>
        <linearGradient id={`${id}-sun`} x2=".15" y2="1">
          <stop stopColor="#fff4c9"/>
          <stop offset="1" stopColor="#fcd584"/>
        </linearGradient>
        <linearGradient id={`${id}-river`} x1="0" y1="0" x2=".25" y2="1">
          <stop stopColor="#ffe9b4"/>
          <stop offset="1" stopColor="var(--wb-sky-mist)"/>
        </linearGradient>
      </defs>
      <g mask={`url(#${id}-fade)`}>
        <rect width="520" height="184" fill={`url(#${id}-sky)`}/>
        <g fill="none" stroke="#ffeba7" opacity=".16">
          <circle cx="361" cy="76" r="53"/>
          <circle cx="361" cy="76" r="70"/>
          <circle cx="361" cy="76" r="91"/>
        </g>
        <circle cx="361" cy="76" r="36" fill={`url(#${id}-sun)`}/>
        <path fill="#fff4e2" opacity=".36" d="M212 74q12-4 21-3 20-10 36-6 17 6 48 7ZM378 48q24-1 39-7 10-4 28 1 11 3 42 4Z"/>
        <path fill="var(--wb-ridge1)" d="M0 124 138 69 177 84 232 62 253 73 263 72 308 94 327 89 353 100 380 89 427 68 449 70 520 34V184H0Z"/>
        <path fill="var(--wb-ridge2)" d="M0 104 82 89 136 109 184 93 195 94 216 83 267 101 292 96 345 116 388 134H0ZM340 113 413 85 432 87 465 69 477 68 520 45V139H340Z"/>
        <path fill="var(--wb-ridge3)" d="M0 107 148 86 166 91 185 88 205 99 248 106 292 121 342 125 385 115 411 107 450 104 501 77 520 73V176H0Z"/>
        <path fill={`url(#${id}-river)`} d="M201 129Q350 124 406 129C424 131 338 135 355 138Q386 144 465 151L520 184H25Z"/>
        <path fill="var(--wb-ridge4)" d="M0 108Q126 83 264 116L350 130Q246 134 335 138L354 140Q226 151 303 157L417 184H0ZM520 73 472 87 409 116 362 125Q452 126 383 131L426 136H520Z"/>
        <path fill="var(--wb-ridge5)" d="M0 63Q117 96 168 117T278 145Q214 151 342 165L391 184H0ZM520 99Q497 97 468 116Q443 133 372 141L520 168Z"/>
        <path fill="var(--wb-ridge6)" d="M0 114q110-28 198 22 36 27 118 35l54 13H0ZM520 123q-45 16-105 26l-70 9q54 14 66 26h109Z"/>
        <g fill="var(--wb-ridge6)">
          {TREES.map(([x, y, scale]) => (
            <path key={x} d={FIR} transform={`translate(${x} ${y}) scale(${scale})`} />
          ))}
        </g>
        <path fill="var(--wb-ridge7)" d="M0 125q156 2 272 59H0ZM520 139q-54 10-99 45h99Z"/>
        <g stroke="var(--wb-ridge5)" strokeWidth="1.7" fill="none" strokeLinecap="round">
          <path d="M255 43q7-.5 10 5 2-7 9-8M283 29q4 .6 6 4 2-4 6-5M294 48q3 0 5 3 1-4 4-4"/>
        </g>
      </g>
    </svg>
  )
}
