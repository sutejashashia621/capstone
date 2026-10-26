import { ListChecks } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QueueSection } from '../../components/dashboard/QueueSection'
import { StatStrip } from '../../components/dashboard/StatStrip'
import { Alert } from '../../components/ui/Alert'
import { buttonClass } from '../../components/ui/buttonClass'
import { PageHeader } from '../../components/ui/PageHeader'
import { loadDashboard, type StaffDashboardData } from '../../lib/dashboard'
import { formatLongDate } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { api } from '../../services'

/** Pickup staff: what is waiting to be collected and delivered, soonest first, with the donor's contact. */
export function StaffDashboard() {
  usePageTitle('Dashboard · ClothRelay')

  const [data, setData] = useState<StaffDashboardData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const load = useCallback(() => {
    loadDashboard('staff', api)
      .then((result) => {
        setData(result)
        setLoadError(null)
      })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : 'Could not load the dashboard.'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const counts = data?.counts
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Pickups & deliveries"
        description="What is waiting to be collected and delivered, with the donor's contact details."
        meta={
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">{formatLongDate(now)}</p>
        }
        action={
          <Link to="/app/operations" className={buttonClass('primary', 'md')}>
            <ListChecks className="size-4" weight="regular" aria-hidden="true" />
            Open Operations
          </Link>
        }
      />

      {loadError ? (
        <Alert tone="error" title="Could not load the dashboard">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </Alert>
      ) : null}

      <StatStrip
        cells={[
          { label: 'To collect', icon: 'Box', value: counts ? counts['Pickup Assigned'] : null },
          { label: 'To deliver', icon: 'Hanger', value: counts ? counts['Picked Up'] : null },
          { label: 'Delivered', icon: 'Shirt', value: counts ? counts.Delivered : null },
          { label: 'Not yet assigned', icon: 'Other', value: counts ? counts.Submitted + counts.Verified : null },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <QueueSection
          id="to-collect"
          title="To collect · soonest first"
          list={data?.toCollect ?? null}
          emptyText="Nothing is waiting to be collected."
        />
        <QueueSection
          id="to-deliver"
          title="Awaiting delivery"
          list={data?.toDeliver ?? null}
          emptyText="Nothing is waiting to be delivered."
        />
      </div>
    </div>
  )
}
