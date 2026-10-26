import { ArrowClockwise, EnvelopeSimple, MagnifyingGlass } from '@phosphor-icons/react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { TextField } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { Skeleton } from '../../components/ui/Skeleton'
import { formatDate, formatTime } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { ContactMessageRecord } from '../../types'

const REFERENCE_PATTERN = /^MSG-\d{6}$/

/** Trims, upper-cases, and accepts bare digits ("381630") as "MSG-381630". */
function normaliseReference(value: string): string {
  const text = value.trim().toUpperCase()
  return /^\d{6}$/.test(text) ? `MSG-${text}` : text
}

/** mailto: link that opens the admin's own mail app. The address is encoded, so odd characters cannot add headers. */
function replyHref(message: ContactMessageRecord): string {
  const address = encodeURIComponent(message.email).replace(/%40/g, '@')
  return `mailto:${address}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`
}

/**
 * Administrators' read-only inbox of Contact Us submissions, newest first, with an exact lookup by
 * reference. Access is enforced by the backend; the menu item and route guard only hide the page.
 * Message text is untrusted and is always rendered as plain text.
 */
export function MessagesPage() {
  usePageTitle('Messages · ClothRelay')

  const [reference, setReference] = useState('')
  const [lookup, setLookup] = useState<string | null>(null)
  const [lookupError, setLookupError] = useState<string | undefined>()
  // Tagged with the lookup that produced it, so a slow answer for an old lookup is never shown under a new one.
  const [loaded, setLoaded] = useState<{ lookup: string | null; messages: ContactMessageRecord[] } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(() => {
    api
      .listContactMessages(lookup ? { reference: lookup } : {})
      .then((messages) => {
        setLoadError(null)
        setLoaded({ lookup, messages })
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Could not load the messages.')
        setLoaded({ lookup, messages: [] })
      })
      .finally(() => setRefreshing(false))
  }, [lookup])

  useEffect(() => {
    load()
  }, [load])

  const result = loaded && loaded.lookup === lookup ? loaded.messages : null

  const find = (event: FormEvent) => {
    event.preventDefault()
    const normalised = normaliseReference(reference)
    if (!REFERENCE_PATTERN.test(normalised)) {
      setLookupError('Enter a reference such as MSG-123456.')
      return
    }
    setLookupError(undefined)
    setReference(normalised)
    setLookup(normalised)
  }

  const showAll = () => {
    setReference('')
    setLookupError(undefined)
    setLookup(null)
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Messages"
        description="Contact Us submissions, newest first. Open a sender's address to reply from your own email app."
        action={
          <Button
            variant="secondary"
            size="md"
            loading={refreshing}
            onClick={() => {
              setRefreshing(true)
              load()
            }}
            leadingIcon={<ArrowClockwise className="size-4" weight="regular" aria-hidden="true" />}
          >
            Refresh
          </Button>
        }
      />

      <form onSubmit={find} noValidate className="flex flex-wrap items-start gap-3">
        <TextField
          id="message-reference"
          label="Find by reference"
          placeholder="MSG-123456"
          value={reference}
          onChange={(event) => {
            setReference(event.target.value)
            setLookupError(undefined)
          }}
          error={lookupError}
          autoComplete="off"
          maxLength={20}
          className="w-full sm:w-64"
        />
        <div className="flex items-center gap-2 sm:mt-7">
          <Button type="submit" size="md" variant="secondary" leadingIcon={<MagnifyingGlass className="size-4" weight="regular" aria-hidden="true" />}>
            Find
          </Button>
          {lookup ? (
            <Button type="button" size="md" variant="ghost" onClick={showAll}>
              Show all messages
            </Button>
          ) : null}
        </div>
      </form>

      {loadError ? (
        <Alert tone="error" title="Could not load the messages">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </Alert>
      ) : null}

      {result === null ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      ) : result.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {result.map((message, index) => (
            <li key={message.reference} className="rb-item" style={listEntranceStyle(index)}>
              <Panel as="section" className="p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-mono text-sm text-zinc-900">{message.reference}</p>
                  <p className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-zinc-400">
                    Received <time dateTime={message.createdAt}>{formatDate(message.createdAt)} · {formatTime(message.createdAt)}</time>
                  </p>
                </div>
                <h2 className="mt-3 break-words text-base font-semibold tracking-tight text-zinc-900">{message.subject}</h2>
                <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">Name</dt>
                  <dd className="min-w-0 break-words text-zinc-800">{message.name}</dd>
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">Email</dt>
                  <dd className="min-w-0 break-all">
                    <a href={replyHref(message)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 underline-offset-4 hover:underline">
                      <EnvelopeSimple className="size-4 shrink-0" weight="regular" aria-hidden="true" />
                      {message.email}
                    </a>
                  </dd>
                </dl>
                <p className="mt-4 whitespace-pre-wrap break-words rounded-xl border border-sand/70 bg-paper px-4 py-3 text-sm leading-6 text-zinc-700">
                  {message.message}
                </p>
              </Panel>
            </li>
          ))}
        </ul>
      ) : loadError ? null : (
        <EmptyState
          size="page"
          title={lookup ? `No message has the reference ${lookup}` : 'No messages yet'}
          description={
            lookup
              ? 'Check the reference the visitor gave you, or return to the full list.'
              : 'Contact Us submissions appear here as soon as visitors send them.'
          }
          {...(lookup ? { actionLabel: 'Show all messages', onAction: showAll, actionVariant: 'secondary' as const } : {})}
        />
      )}
    </div>
  )
}
