import { cn } from '../../lib/format'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton rounded-lg', className)} />
}

export function StatSkeleton() {
  return (
    <div className="space-y-3 px-5 py-6">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-7 w-14" />
    </div>
  )
}

export function DonationRowSkeleton() {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="hidden h-4 flex-1 sm:block" />
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
  )
}
