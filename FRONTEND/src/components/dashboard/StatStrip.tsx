import { CountUp } from '../bits/CountUp'
import { GarmentIcon, type GarmentIconName } from '../brand/GarmentIcon'
import { Skeleton } from '../ui/Skeleton'
import { listEntranceStyle } from '../../lib/style'

export interface StatCell {
  label: string
  icon: GarmentIconName
  /** `null` while loading. */
  value: number | null
}

/** The dashboard's garment-tag stat cards (same look as the donor dashboard). */
export function StatStrip({ cells }: { cells: StatCell[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cells.map((cell, index) => (
        <div
          key={cell.label}
          className="rb-item rounded-2xl border border-sand/70 bg-cream px-5 py-5"
          style={listEntranceStyle(index)}
        >
          <div className="flex items-start justify-between gap-2">
            {cell.value === null ? (
              <Skeleton className="h-9 w-14" />
            ) : (
              <p className="font-display text-[2.5rem] font-semibold leading-none tracking-tight text-zinc-900">
                <CountUp value={cell.value} format={(n) => String(n).padStart(2, '0')} duration={900} />
              </p>
            )}
            <GarmentIcon name={cell.icon} className="mt-1 size-6 text-brand-700/70" />
          </div>
          <p className="mt-2.5 font-mono text-[0.625rem] uppercase leading-4 tracking-[0.14em] text-zinc-500">
            {cell.label}
          </p>
        </div>
      ))}
    </div>
  )
}
