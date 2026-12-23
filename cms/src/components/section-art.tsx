import type { ReactNode, SVGProps } from "react"

import { cn } from "@/lib/utils"

/**
 * The small drawing in a section's header (PageHeader `art`): a miniature of what the section
 * holds, made of plain shapes in the theme's colors, so it follows the accent and dark mode.
 * Decorative: hidden from screen readers. A new one: a drawing of 220 × 96 from the shapes below
 * (paper, tint, solid, line), and it shows in the UI kit on its own.
 */
const paper = "fill-card stroke-primary/40"
const tint = "fill-primary/20"
const solid = "fill-primary"
const line = "fill-none stroke-primary/40"

/** A rounded box: x, y, width, height */
function Box({ at: [x, y, width, height], r = 3, ...props }: { at: [number, number, number, number]; r?: number } & SVGProps<SVGRectElement>) {
  return <rect x={x} y={y} width={width} height={height} rx={r} {...props} />
}

/** Lines of text: each its width, 8 apart */
function Text({ x, y, widths, className = tint }: { x: number; y: number; widths: number[]; className?: string }) {
  return widths.map((width, i) => <Box key={i} at={[x, y + i * 8, width, 3]} r={1.5} className={className} />)
}

function Person({ x, y, active }: { x: number; y: number; active?: boolean }) {
  return (
    <g>
      <Box at={[x, y, 56, 72]} r={6} className={paper} />
      <circle cx={x + 28} cy={y + 24} r={10} className={active ? solid : tint} />
      <path d={`M${x + 12} ${y + 52}a16 14 0 0 1 32 0z`} className={active ? solid : tint} />
      <Text x={x + 16} y={y + 60} widths={[24]} />
    </g>
  )
}

function Browser({ x, y, w = 92, children }: { x: number; y: number; w?: number; children?: ReactNode }) {
  return (
    <g>
      <Box at={[x, y, w, 70]} r={5} className={paper} />
      <path d={`M${x} ${y + 12}h${w}`} className={line} />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={x + 8 + i * 6} cy={y + 6} r={1.75} className={i ? tint : solid} />
      ))}
      {children}
    </g>
  )
}

const drawings = {
  dashboard: (
    <>
      <Box at={[22, 14, 92, 68]} r={5} className={paper} />
      {[18, 30, 24, 42, 34].map((height, i) => (
        <Box key={i} at={[33 + i * 15, 74 - height, 9, height]} r={2} className={i === 3 ? solid : tint} />
      ))}
      <Box at={[122, 14, 78, 30]} r={5} className={paper} />
      <circle cx={137} cy={29} r={7} className={solid} />
      <Text x={150} y={23} widths={[38, 24]} />
      <Box at={[122, 52, 78, 30]} r={5} className={paper} />
      <path d="M130 74l14-10 12 5 16-11 20 6" className="stroke-primary fill-none" strokeWidth={2} />
    </>
  ),
  pages: (
    <>
      <Box at={[122, 8, 66, 84]} r={5} className={paper} transform="rotate(8 155 50)" />
      <Box at={[98, 8, 66, 84]} r={5} className={paper} transform="rotate(3 131 50)" />
      <Box at={[66, 10, 68, 82]} r={5} className={paper} />
      <Box at={[74, 18, 24, 4]} r={2} className={solid} />
      <Box at={[74, 28, 52, 24]} className={tint} />
      <Text x={74} y={60} widths={[52, 44, 30]} />
    </>
  ),
  menus: (
    <>
      <path d="M62 26v50h22M62 46h22" className={line} />
      <Box at={[40, 10, 84, 18]} r={5} className={paper} />
      <Box at={[48, 17, 34, 4]} r={2} className={solid} />
      {[37, 67].map((y) => (
        <g key={y}>
          <Box at={[84, y, 84, 18]} r={5} className={paper} />
          <Text x={92} y={y + 7.5} widths={[y === 37 ? 46 : 32]} />
          <path d={`M154 ${y + 7}l4 4 4-4`} className={line} />
        </g>
      ))}
    </>
  ),
  globals: (
    <>
      <Box at={[54, 8, 118, 80]} r={5} className={paper} />
      <Box at={[60, 14, 106, 14]} className={solid} />
      <Box at={[66, 34, 94, 30]} className={line} strokeDasharray="4 3" />
      <Box at={[60, 70, 106, 12]} className={tint} />
      <circle cx={67} cy={21} r={3} className="fill-primary-foreground" />
      <Text x={128} y={19.5} widths={[32]} className="fill-primary-foreground/70" />
    </>
  ),
  documents: (
    <>
      {[
        [38, -7],
        [138, 7],
        [86, 0],
      ].map(([x, angle], i) => (
        <g key={x} transform={`rotate(${angle} ${x + 28} 50)`}>
          <path d={`M${x + 5} 12h34l16 16v58a5 5 0 0 1-5 5H${x + 5}a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z`} className={paper} />
          <path d={`M${x + 39} 12v11a5 5 0 0 0 5 5h11z`} className={i === 2 ? solid : tint} />
          <Text x={x + 9} y={40} widths={[36, 36, 28, 34, 18]} />
        </g>
      ))}
    </>
  ),
  table: (
    <>
      <Box at={[40, 12, 144, 72]} r={5} className={paper} />
      <path d="M40 17a5 5 0 0 1 5-5h134a5 5 0 0 1 5 5v13H40z" className={tint} />
      <path d="M40 30h144M40 48h144M40 66h144M88 12v72M136 12v72" className={line} />
      <Box at={[136, 48, 48, 18]} r={0} className={solid} />
      {[48, 96, 144].map((x) => (
        <Text key={x} x={x} y={20} widths={[26]} className="fill-primary/50" />
      ))}
      <Text x={48} y={37.5} widths={[30]} />
      <Text x={96} y={37.5} widths={[20]} />
      <Text x={144} y={37.5} widths={[24]} />
      <Text x={48} y={55.5} widths={[22]} />
      <Text x={96} y={55.5} widths={[28]} />
      <Text x={48} y={73.5} widths={[28]} />
      <Text x={96} y={73.5} widths={[16]} />
      <Text x={144} y={73.5} widths={[30]} />
    </>
  ),
  collection: [0, 1, 2].map((i) => (
    <g key={i}>
      <Box at={[24 + i * 60, 14, 52, 68]} r={5} className={paper} />
      <Box at={[30 + i * 60, 20, 40, 26]} className={i === 1 ? solid : tint} />
      <Text x={30 + i * 60} y={54} widths={[36, 40, 22]} />
    </g>
  )),
  blocks: (
    <>
      <Box at={[36, 60, 72, 26]} r={5} className={paper} />
      <Text x={46} y={68} widths={[40, 28]} />
      <Box at={[114, 60, 72, 26]} r={5} className={tint} />
      <Box at={[36, 28, 40, 26]} r={5} className={tint} />
      <Box at={[82, 28, 62, 26]} r={5} className={line} strokeDasharray="4 3" />
      <Box at={[150, 28, 36, 26]} r={5} className={paper} />
      <Box at={[90, 8, 62, 26]} r={5} className={solid} transform="rotate(-7 121 21)" />
    </>
  ),
  snapshots: (
    <>
      <path d="M20 74h180" className={line} />
      {[28, 88, 148].map((x, i) => (
        <g key={x}>
          <Box at={[x, 12 + (2 - i) * 4, 44, 40 - (2 - i) * 4]} r={5} className={paper} />
          <Box at={[x + 6, 18 + (2 - i) * 4, 32, 14]} r={2} className={tint} />
          <Text x={x + 6} y={42} widths={[20]} />
          <path d={`M${x + 22} 52v16`} className={line} />
          <circle cx={x + 22} cy={74} r={6} className={i === 2 ? solid : paper} />
        </g>
      ))}
    </>
  ),
  settings: [
    [22, 118],
    [48, 74],
    [74, 146],
  ].map(([y, knob], i) => (
    <g key={y}>
      <Box at={[36, y - 3, 148, 6]} className={paper} />
      <Box at={[36, y - 3, knob - 36, 6]} className={tint} />
      <circle cx={knob} cy={y} r={9} className={i === 1 ? solid : paper} />
    </g>
  )),
  people: (
    <>
      <Person x={20} y={18} />
      <Person x={144} y={18} />
      <Person x={82} y={10} active />
    </>
  ),
  websites: (
    <>
      <Browser x={24} y={8}>
        <Box at={[32, 28, 76, 20]} className={tint} />
      </Browser>
      <Browser x={104} y={18}>
        <Box at={[112, 38, 34, 42]} className={solid} />
        <Text x={152} y={40} widths={[36, 30, 36, 20]} />
      </Browser>
    </>
  ),
  inbox: (
    <>
      <g transform="rotate(8 158 44)">
        <Box at={[112, 16, 84, 54]} r={5} className={paper} />
        <path d="M113 19l41 28 41-28" className={line} />
      </g>
      <Box at={[52, 24, 96, 62]} r={5} className={paper} />
      <path d="M54 26l46 32 46-32" className="stroke-primary fill-none" strokeWidth={2} />
      <circle cx={148} cy={24} r={8} className={solid} />
    </>
  ),
  account: (
    <>
      <Box at={[46, 14, 128, 68]} r={7} className={paper} />
      <path d="M46 28v-7a7 7 0 0 1 7-7h114a7 7 0 0 1 7 7v7z" className={tint} />
      <circle cx={74} cy={48} r={9} className={solid} />
      <path d="M59 74a15 13 0 0 1 30 0z" className={solid} />
      <Text x={102} y={42} widths={[56, 40]} />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={104 + i * 9} cy={68} r={2.5} className="fill-primary/50" />
      ))}
    </>
  ),
  kit: (
    <>
      <Box at={[30, 14, 64, 26]} r={6} className={solid} />
      <Text x={46} y={25.5} widths={[32]} className="fill-primary-foreground/80" />
      <Box at={[102, 14, 88, 26]} r={6} className={paper} />
      <Text x={112} y={25.5} widths={[40]} />
      <Box at={[30, 50, 44, 24]} r={12} className={tint} />
      <circle cx={62} cy={62} r={9} className={solid} />
      <Box at={[84, 50, 24, 24]} r={6} className={paper} />
      <path d="M90 62l5 5 8-10" className="stroke-primary fill-none" strokeWidth={2} />
      <Box at={[118, 48, 72, 40]} r={6} className={paper} />
      <Text x={128} y={58} widths={[30, 50, 40]} />
    </>
  ),
} satisfies Record<string, ReactNode>

export type SectionArtName = keyof typeof drawings
export const sectionArtNames = Object.keys(drawings) as SectionArtName[]

export function SectionArt({ name, className }: { name: SectionArtName; className?: string }) {
  return (
    <svg viewBox="0 0 220 96" aria-hidden="true" className={cn("h-24 w-55 shrink-0", className)}>
      {drawings[name]}
    </svg>
  )
}
