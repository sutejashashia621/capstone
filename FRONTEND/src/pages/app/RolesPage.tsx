import { ArrowClockwise, MagnifyingGlass } from '@phosphor-icons/react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { inputClass, TextField } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { PasswordField } from '../../components/ui/PasswordField'
import { Skeleton } from '../../components/ui/Skeleton'
import { useAuth } from '../../context/auth-context'
import { formatDate } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { AssignableRole, ManagedUser, Role } from '../../types'

const ROLE_LABEL: Record<Role, string> = {
  donor: 'Donor',
  pickup_staff: 'Pickup staff',
  admin: 'Administrator',
  recipient_org: 'Recipient organisation',
  owner: 'Owner',
}

const ASSIGNABLE: AssignableRole[] = ['donor', 'pickup_staff', 'admin']

const isAssignable = (role: Role): role is AssignableRole => (ASSIGNABLE as Role[]).includes(role)

/**
 * The owner's screen for assigning roles. Only the owner reaches it (the menu item and route guard hide it
 * from everyone else; the backend independently refuses every request from anyone else). Each change asks
 * for the owner's password again. The owner's own row and the owner account are never changeable.
 */
export function RolesPage() {
  usePageTitle('Roles · ClothRelay')
  const { user: me } = useAuth()

  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  // Tagged with the search that produced it, so a slow answer for an old search is never shown for a new one.
  const [loaded, setLoaded] = useState<{ query: string; users: ManagedUser[] } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [choices, setChoices] = useState<Record<string, AssignableRole>>({})
  const [notice, setNotice] = useState<string | null>(null)

  const [pending, setPending] = useState<{ user: ManagedUser; role: AssignableRole } | null>(null)
  const [password, setPassword] = useState('')
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api
      .listUsers(query ? { q: query } : {})
      .then((users) => {
        setLoadError(null)
        setLoaded({ query, users })
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Could not load the people.')
        setLoaded({ query, users: [] })
      })
  }, [query])

  useEffect(() => {
    load()
  }, [load])

  const result = loaded && loaded.query === query ? loaded.users : null

  const onSearch = (event: FormEvent) => {
    event.preventDefault()
    setNotice(null)
    setQuery(search.trim())
  }

  const closeDialog = useCallback(() => {
    setPending(null)
    setPassword('')
    setDialogError(null)
  }, [])

  const confirm = async () => {
    if (!pending) return
    if (!password) {
      setDialogError('Enter your password to confirm.')
      return
    }
    setBusy(true)
    setDialogError(null)
    try {
      const updated = await api.changeUserRole(pending.user.id, { role: pending.role, password })
      setLoaded((prev) => (prev ? { ...prev, users: prev.users.map((u) => (u.id === updated.id ? updated : u)) } : prev))
      setChoices((prev) => {
        const { [updated.id]: _done, ...rest } = prev
        return rest
      })
      setNotice(`${updated.fullName} is now ${ROLE_LABEL[updated.role]}. They have been signed out and will see the new role when they sign in again.`)
      closeDialog()
    } catch (error) {
      setDialogError(error instanceof Error ? error.message : 'Could not change the role.')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Roles"
        description="Everyone who has signed up. Only you can assign roles: promote a donor to pickup staff or administrator, or change them back."
        action={
          <Button
            variant="secondary"
            size="md"
            onClick={load}
            leadingIcon={<ArrowClockwise className="size-4" weight="regular" aria-hidden="true" />}
          >
            Refresh
          </Button>
        }
      />

      <form onSubmit={onSearch} className="flex flex-wrap items-start gap-3">
        <TextField
          id="roles-search"
          label="Find a person"
          placeholder="Name or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          autoComplete="off"
          maxLength={100}
          className="w-full sm:w-72"
        />
        <div className="flex items-center gap-2 sm:mt-7">
          <Button type="submit" size="md" variant="secondary" leadingIcon={<MagnifyingGlass className="size-4" weight="regular" aria-hidden="true" />}>
            Search
          </Button>
          {query ? (
            <Button
              type="button"
              size="md"
              variant="ghost"
              onClick={() => {
                setSearch('')
                setQuery('')
              }}
            >
              Show everyone
            </Button>
          ) : null}
        </div>
      </form>

      {notice ? (
        <Alert tone="success" title="Role changed" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      ) : null}

      {loadError ? (
        <Alert tone="error" title="Could not load the people">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </Alert>
      ) : null}

      {result === null ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : result.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {result.map((person, index) => {
            const changeable = person.role !== 'owner' && person.id !== me?.id
            const choice = choices[person.id] ?? (isAssignable(person.role) ? person.role : 'donor')
            return (
              <li key={person.id} className="rb-item" style={listEntranceStyle(index)}>
                <Panel className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words text-base font-semibold tracking-tight text-zinc-900">
                      {person.fullName}
                      {person.id === me?.id ? <span className="ml-2 font-normal text-zinc-400">(you)</span> : null}
                    </p>
                    <p className="break-all text-sm text-zinc-600">{person.email}</p>
                    <p className="mt-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-zinc-400">
                      {ROLE_LABEL[person.role]} · joined {formatDate(person.createdAt)}
                    </p>
                  </div>
                  {changeable ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <select
                        aria-label={`Role for ${person.fullName}`}
                        className={`${inputClass} w-auto`}
                        value={choice}
                        onChange={(event) => setChoices((prev) => ({ ...prev, [person.id]: event.target.value as AssignableRole }))}
                      >
                        {ASSIGNABLE.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="secondary"
                        size="md"
                        disabled={choice === person.role}
                        onClick={() => {
                          setNotice(null)
                          setPending({ user: person, role: choice })
                        }}
                      >
                        Change role
                      </Button>
                    </div>
                  ) : (
                    <p className="shrink-0 text-xs text-zinc-400">
                      {person.role === 'owner' ? 'The owner account cannot be changed.' : 'You cannot change your own role.'}
                    </p>
                  )}
                </Panel>
              </li>
            )
          })}
        </ul>
      ) : loadError ? null : (
        <EmptyState
          size="page"
          title={query ? 'Nobody matches that search' : 'No one here yet'}
          description={query ? 'Try a different name or email, or show everyone.' : 'People appear here once they have signed up.'}
        />
      )}

      <ConfirmDialog
        open={pending !== null}
        title="Change this person's role?"
        confirmLabel={pending ? `Make ${ROLE_LABEL[pending.role]}` : 'Change role'}
        busy={busy}
        onConfirm={confirm}
        onCancel={closeDialog}
      >
        {pending ? (
          <>
            <p>
              <span className="font-medium text-zinc-800">{pending.user.fullName}</span> will change from{' '}
              <span className="font-medium text-zinc-800">{ROLE_LABEL[pending.user.role]}</span> to{' '}
              <span className="font-medium text-zinc-800">{ROLE_LABEL[pending.role]}</span>.
            </p>
            <p className="mt-2">
              They are signed out straight away and see the new role when they sign in again.
              {pending.user.role === 'donor' ? ' Staff and administrators cannot donate, so they lose the donor screens; their earlier donations stay on record.' : ''}
            </p>
            {dialogError ? (
              <Alert tone="error" className="mt-3">
                {dialogError}
              </Alert>
            ) : null}
            <div className="mt-4">
              <PasswordField
                label="Your password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                hint="Required for every role change."
              />
            </div>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}
