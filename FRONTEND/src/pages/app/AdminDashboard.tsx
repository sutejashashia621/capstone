import { ListChecks } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QueueSection } from '../../components/dashboard/QueueSection'
import { StatStrip } from '../../components/dashboard/StatStrip'
import { Alert } from '../../components/ui/Alert'
import { buttonClass } from '../../components/ui/buttonClass'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { loadDashboard, type AdminDashboardData } from '../../lib/dashboard'
import { formatLongDate } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { api } from '../../services'
import { DONATION_STATUSES } from '../../types'

/** Administrators: where every donation stands, and what needs attention, with a clear route to Operations. */
export function AdminDashboard() {
  usePageTitle('Dashboard · ClothRelay')

  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const load = useCallback(() => {
    loadDashboard('admin', api)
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
        title="Operations overview"
        description="Where every donation stands, and what needs your attention."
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
          { label: 'Total donations', icon: 'Other', value: data ? data.total : null },
          { label: 'To verify', icon: 'Hanger', value: counts ? counts.Submitted : null },
          { label: 'To assign pickup', icon: 'Box', value: counts ? counts.Verified : null },
          { label: 'Delivered', icon: 'Shirt', value: counts ? counts.Delivered : null },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-6">
          <QueueSection
            id="to-verify"
            title="Awaiting verification · oldest first"
            list={data?.toVerify ?? null}
            emptyText="No donations are waiting to be verified."
          />
          <QueueSection
            id="to-assign"
            title="Ready for a pickup to be assigned"
            list={data?.toAssign ?? null}
            emptyText="No donations are waiting for a pickup to be assigned."
          />
        </div>

        <section aria-labelledby="stage-breakdown">
          <h2 id="stage-breakdown" className="mb-3 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
            By stage
          </h2>
          <Panel className="p-5 sm:p-6">
            <dl className="divide-y divide-dashed divide-sand/70">
              {DONATION_STATUSES.map((status) => (
                <div key={status} className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <dt className="text-sm text-zinc-700">{status}</dt>
                  <dd className="font-mono text-sm text-zinc-900">{counts ? counts[status] : '—'}</dd>
                </div>
              ))}
            </dl>
            <Link
              to="/app/operations"
              className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Review the full queue in Operations
            </Link>
          </Panel>
        </section>
      </div>
    </div>
  )
}
