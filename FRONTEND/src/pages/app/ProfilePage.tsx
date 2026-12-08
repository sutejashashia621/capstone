import { LockKey, ShieldCheck } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { PasswordField } from '../../components/ui/PasswordField'
import { SelectField, TextField } from '../../components/ui/Field'
import { useAuth } from '../../context/auth-context'
import { accountLabel } from '../../lib/navigation'
import { formatDate } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { INDIAN_STATES } from '../../lib/options'
import { NAME_MESSAGE, NAME_PATTERN, hasErrors, isValidEmail, validateAddress } from '../../lib/validation'
import { ApiError, api, isMockApi } from '../../services'
import type { Address, ProfileInput } from '../../types'

const EMPTY_ADDRESS: Address = { house: '', area: '', city: '', state: '', pincode: '' }

function addressFrom(input: Address | null): Address {
  return input ?? EMPTY_ADDRESS
}

export function ProfilePage() {
  usePageTitle('Profile · ClothRelay')
  const { user, updateProfile } = useAuth()

  const [profile, setProfile] = useState<ProfileInput>({
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    defaultAddress: addressFrom(user?.defaultAddress ?? null),
  })
  const [profileErrors, setProfileErrors] = useState<Record<string, string | undefined>>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  // Asked for only when the email is being changed: that change needs the current password.
  const [emailPassword, setEmailPassword] = useState('')
  const emailChanged = profile.email.trim().toLowerCase() !== (user?.email ?? '').toLowerCase()

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string | undefined>>({})
  const [changing, setChanging] = useState(false)
  const [passwordChanged, setPasswordChanged] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const setAddress = (patch: Partial<Address>) => {
    setProfile((prev) => ({
      ...prev,
      defaultAddress: { ...(prev.defaultAddress ?? EMPTY_ADDRESS), ...patch },
    }))
    setProfileErrors((prev) => ({ ...prev, defaultAddress: undefined }))
    setSaved(false)
  }

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setProfileError(null)
    setSaved(false)

    const errors: Record<string, string | undefined> = {}
    if (profile.fullName.trim().length < 2) errors.fullName = 'Enter your full name.'
    else if (!NAME_PATTERN.test(profile.fullName.trim())) errors.fullName = NAME_MESSAGE
    if (!isValidEmail(profile.email)) errors.email = 'Enter a valid email address.'
    else if (emailChanged && !emailPassword) errors.currentPassword = 'Enter your current password to change your email.'
    const address = profile.defaultAddress ?? EMPTY_ADDRESS
    // A completely empty address means "no saved address" and is sent as null; it also clears a saved one.
    const hasAddress = [address.house, address.area, address.city, address.state, address.pincode].some((part) => part.trim() !== '')
    if (hasAddress) {
      const addressErrors = validateAddress(address)
      if (hasErrors(addressErrors)) {
        errors.defaultAddress = 'Check the saved address fields.'
        setProfileErrors({ ...errors, ...addressErrors })
        setProfileError('Please correct the highlighted fields.')
        return
      }
    }
    setProfileErrors(errors)
    if (hasErrors(errors)) {
      setProfileError('Please correct the highlighted fields.')
      return
    }

    setSaving(true)
    try {
      await updateProfile({
        ...profile,
        defaultAddress: hasAddress ? address : null,
        ...(emailChanged ? { currentPassword: emailPassword } : {}),
      })
      setEmailPassword('')
      setSaved(true)
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not save your profile.')
      if (error instanceof ApiError && (error.code === 'invalid_credentials' || error.fieldErrors?.currentPassword)) {
        setProfileErrors((prev) => ({ ...prev, currentPassword: error.fieldErrors?.currentPassword ?? error.message }))
      }
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setPasswordError(null)
    setPasswordChanged(false)

    const errors: Record<string, string | undefined> = {}
    if (!passwords.current) errors.current = 'Enter your current password.'
    if (passwords.next.length < 8) {
      errors.next = 'Use at least 8 characters.'
    } else if (!/[a-zA-Z]/.test(passwords.next) || !/\d/.test(passwords.next)) {
      errors.next = 'Include at least one letter and one number.'
    }
    if (passwords.confirm !== passwords.next) errors.confirm = 'Passwords do not match.'
    setPasswordErrors(errors)
    if (hasErrors(errors)) return

    setChanging(true)
    try {
      await api.changePassword({
        currentPassword: passwords.current,
        newPassword: passwords.next,
      })
      setPasswords({ current: '', next: '', confirm: '' })
      setPasswordChanged(true)
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Could not change the password.')
    } finally {
      setChanging(false)
    }
  }

  const address = profile.defaultAddress ?? EMPTY_ADDRESS

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Profile"
        description="Your contact details and default pickup address. See Privacy below for who else can see them."
        meta={
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
            {accountLabel(user?.role)} · joined {user ? formatDate(user.createdAt) : '—'}
          </p>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-5 sm:p-7">
          <div className="flex items-center gap-4 border-b border-sand/70 pb-5">
            <Avatar name={profile.fullName || 'ClothRelay'} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold tracking-tight text-zinc-900">
                {profile.fullName || 'Your name'}
              </p>
              <p className="truncate text-sm text-zinc-500">{profile.email}</p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} noValidate className="mt-6 flex flex-col gap-5">
            {saved ? (
              <Alert tone="success" title="Profile saved" onDismiss={() => setSaved(false)}>
                {isMockApi ? 'Your details have been updated in this browser.' : 'Your details have been updated.'}
              </Alert>
            ) : null}
            {profileError ? (
              <Alert tone="error" title="Could not save" onDismiss={() => setProfileError(null)}>
                {profileError}
              </Alert>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                id="profile-name"
                label="Full name"
                autoComplete="name"
                required
                value={profile.fullName}
                onChange={(event) => {
                  setProfile((prev) => ({ ...prev, fullName: event.target.value }))
                  setProfileErrors((prev) => ({ ...prev, fullName: undefined }))
                  setSaved(false)
                }}
                error={profileErrors.fullName}
              />
              <TextField
                id="profile-email"
                label="Email"
                type="email"
                autoComplete="email"
                required
                value={profile.email}
                onChange={(event) => {
                  setProfile((prev) => ({ ...prev, email: event.target.value }))
                  setProfileErrors((prev) => ({ ...prev, email: undefined }))
                  setSaved(false)
                }}
                error={profileErrors.email}
              />
            </div>

            {emailChanged ? (
              <PasswordField
                label="Current password"
                autoComplete="current-password"
                required
                value={emailPassword}
                onChange={(event) => {
                  setEmailPassword(event.target.value)
                  setProfileErrors((prev) => ({ ...prev, currentPassword: undefined }))
                }}
                error={profileErrors.currentPassword}
                hint="Needed to change your email. We will also let your current address know about the change."
              />
            ) : null}

            <TextField
              id="profile-phone"
              label="Phone number"
              type="tel"
              autoComplete="tel"
              required
              value={profile.phone}
              onChange={(event) => {
                setProfile((prev) => ({ ...prev, phone: event.target.value }))
                setProfileErrors((prev) => ({ ...prev, phone: undefined }))
                setSaved(false)
              }}
              error={profileErrors.phone}
              hint="Used for pickup coordination only."
            />

            <fieldset className="flex flex-col gap-4 border-t border-sand/70 pt-5">
              <legend className="pr-3 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Default pickup address
              </legend>

              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  id="profile-house"
                  label="House / building / apartment"
                  autoComplete="address-line1"
                  value={address.house}
                  onChange={(event) => setAddress({ house: event.target.value })}
                  error={profileErrors.house}
                />
                <TextField
                  id="profile-area"
                  label="Area / locality"
                  autoComplete="address-line2"
                  value={address.area}
                  onChange={(event) => setAddress({ area: event.target.value })}
                  error={profileErrors.area}
                />
                <TextField
                  id="profile-city"
                  label="City"
                  autoComplete="address-level2"
                  value={address.city}
                  onChange={(event) => setAddress({ city: event.target.value })}
                  error={profileErrors.city}
                />
                <SelectField
                  id="profile-state"
                  label="State"
                  autoComplete="address-level1"
                  placeholder="Select a state"
                  value={address.state}
                  onChange={(event) => setAddress({ state: event.target.value })}
                  error={profileErrors.state}
                >
                  {INDIAN_STATES.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  id="profile-pincode"
                  label="PIN code"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  value={address.pincode}
                  onChange={(event) =>
                    setAddress({ pincode: event.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  error={profileErrors.pincode}
                />
              </div>

              {profileErrors.defaultAddress ? (
                <p role="alert" className="text-[0.8125rem] text-red-600">
                  {profileErrors.defaultAddress}
                </p>
              ) : null}

              {[address.house, address.area, address.city, address.state, address.pincode].some((part) => part !== '') ? (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setProfile((prev) => ({ ...prev, defaultAddress: EMPTY_ADDRESS }))
                      setProfileErrors((prev) => ({ ...prev, defaultAddress: undefined, house: undefined, area: undefined, city: undefined, state: undefined, pincode: undefined }))
                      setSaved(false)
                    }}
                  >
                    Clear address
                  </Button>
                  <p className="mt-1 text-xs text-zinc-500">Empties every address field. Save changes to remove the saved address.</p>
                </div>
              ) : null}
            </fieldset>

            <div className="border-t border-sand/70 pt-5">
              <Button type="submit" size="md" loading={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              <LockKey className="size-4 text-brand-600" weight="regular" aria-hidden="true" />
              Change password
            </h2>

            <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 flex flex-col gap-5">
              {passwordChanged ? (
                <Alert tone="success" title="Password updated" onDismiss={() => setPasswordChanged(false)}>
                  {isMockApi
                    ? 'Your new password is active.'
                    : 'Your new password is active. Any other devices signed in to this account have been signed out.'}
                </Alert>
              ) : null}
              {passwordError ? (
                <Alert tone="error" title="Could not change password" onDismiss={() => setPasswordError(null)}>
                  {passwordError}
                </Alert>
              ) : null}

              <PasswordField
                label="Current password"
                autoComplete="current-password"
                required
                value={passwords.current}
                onChange={(event) => {
                  setPasswords((prev) => ({ ...prev, current: event.target.value }))
                  setPasswordErrors((prev) => ({ ...prev, current: undefined }))
                }}
                error={passwordErrors.current}
              />
              <PasswordField
                label="New password"
                autoComplete="new-password"
                required
                value={passwords.next}
                onChange={(event) => {
                  setPasswords((prev) => ({ ...prev, next: event.target.value }))
                  setPasswordErrors((prev) => ({ ...prev, next: undefined }))
                }}
                error={passwordErrors.next}
                hint="8+ characters with a letter and a number."
              />
              <PasswordField
                label="Confirm new password"
                autoComplete="new-password"
                required
                value={passwords.confirm}
                onChange={(event) => {
                  setPasswords((prev) => ({ ...prev, confirm: event.target.value }))
                  setPasswordErrors((prev) => ({ ...prev, confirm: undefined }))
                }}
                error={passwordErrors.confirm}
              />

              <div>
                <Button type="submit" size="md" variant="secondary" loading={changing}>
                  {changing ? 'Updating…' : 'Update password'}
                </Button>
              </div>
            </form>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              <ShieldCheck className="size-4 text-brand-600" weight="regular" aria-hidden="true" />
              Privacy
            </h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              Your name, phone number and pickup addresses are shown to ClothRelay’s pickup staff and administrators so they can
              arrange pickups. Your email address is shown to the account owner, who manages roles. None of these
              details are shown to other donors or to recipient organisations.
            </p>
            <p className="mt-3 rounded-xl border border-sand/70 bg-paper px-3.5 py-3 text-xs leading-5 text-zinc-500">
              {isMockApi
                ? "In this prototype, profile data and the mock password are stored in this browser's local storage. Nothing is transmitted anywhere."
                : 'Your profile is stored on the ClothRelay server. Your password is kept only as a salted hash and cannot be read back.'}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}
