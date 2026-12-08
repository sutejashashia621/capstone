import { CheckCircle, Clock, EnvelopeSimple, MapPin, Phone } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextField, TextareaField } from '../../components/ui/Field'
import { api, isMockApi } from '../../services'
import { usePageTitle } from '../../lib/hooks'
import { hasErrors, validateContact, type Errors } from '../../lib/validation'
import type { ContactInput } from '../../types'

const INITIAL: ContactInput = { name: '', email: '', subject: '', message: '' }

const CHANNELS = [
  { icon: EnvelopeSimple, label: 'Email', value: 'Contact email not yet available.', note: 'Please use the form on this page' },
  { icon: Phone, label: 'Phone', value: 'Phone number not yet available.', note: 'Please use the form on this page' },
  { icon: Clock, label: 'Hours', value: 'Mon – Fri, 9:00 – 18:00', note: 'Indicative only' },
  { icon: MapPin, label: 'Project', value: 'CSET400C Capstone', note: 'Student prototype' },
]

export function ContactPage() {
  usePageTitle('Contact · ClothRelay')

  const [form, setForm] = useState<ContactInput>(INITIAL)
  const [errors, setErrors] = useState<Errors<ContactInput>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reference, setReference] = useState<string | null>(null)

  const set = <K extends keyof ContactInput>(key: K, value: ContactInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const found = validateContact(form)
    setErrors(found)
    if (hasErrors(found)) {
      setFormError('Please correct the highlighted fields.')
      return
    }

    setSubmitting(true)
    try {
      const result = await api.submitContact(form)
      setReference(result.reference)
      setForm(INITIAL)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'We could not send your message.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <section className="border-b border-sand/70 bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
            <div>
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
                Contact
              </p>
              <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-zinc-950 sm:text-5xl">
                Tell us what you need.
              </h1>
            </div>
            <p className="text-base leading-7 text-zinc-600 lg:pb-2">
              Questions about the project, the process or a donation you have listed — send a
              message and it will show up with a reference number.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
            <div>
              {reference ? (
                <div className="rounded-2xl border border-brand-200 bg-brand-50 p-7 sm:p-9">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-white text-brand-700">
                    <CheckCircle className="size-6" weight="regular" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 text-2xl font-semibold tracking-tighter text-zinc-900">
                    Message received.
                  </h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-zinc-600">
                    {isMockApi
                      ? 'Your message is logged under the reference below. In this prototype nothing is emailed — the confirmation demonstrates what a real submission would return.'
                      : 'Your message has been saved under the reference below. Please quote it if you follow up.'}
                  </p>
                  <p className="mt-5 inline-block rounded-xl border border-brand-200 bg-white px-4 py-2.5 font-mono text-sm text-brand-800">
                    {reference}
                  </p>
                  <div className="mt-6">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        setReference(null)
                        setErrors({})
                      }}
                    >
                      Send another message
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                  {formError ? (
                    <Alert tone="error" title="Message not sent" onDismiss={() => setFormError(null)}>
                      {formError}
                    </Alert>
                  ) : null}

                  <div className="grid gap-5 sm:grid-cols-2">
                    <TextField
                      id="contact-name"
                      label="Name"
                      autoComplete="name"
                      placeholder="Your name"
                      required
                      value={form.name}
                      onChange={(event) => set('name', event.target.value)}
                      error={errors.name}
                    />
                    <TextField
                      id="contact-email"
                      label="Email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      required
                      value={form.email}
                      onChange={(event) => set('email', event.target.value)}
                      error={errors.email}
                    />
                  </div>

                  <TextField
                    id="contact-subject"
                    label="Subject"
                    placeholder="What is this about?"
                    required
                    value={form.subject}
                    onChange={(event) => set('subject', event.target.value)}
                    error={errors.subject}
                  />

                  <TextareaField
                    id="contact-message"
                    label="Message"
                    placeholder="Write your message here…"
                    required
                    rows={7}
                    value={form.message}
                    onChange={(event) => set('message', event.target.value)}
                    error={errors.message}
                    hint="Please do not include passwords or payment details."
                  />

                  <div>
                    <Button type="submit" size="lg" loading={submitting}>
                      {submitting ? 'Sending…' : 'Submit'}
                    </Button>
                  </div>
                </form>
              )}
            </div>

            <aside className="rounded-2xl border border-sand bg-cream p-6 sm:p-7">
              <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Other channels
              </h2>
              <ul className="mt-5 divide-y divide-sand/70">
                {CHANNELS.map((channel) => (
                  <li key={channel.label} className="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-sand bg-paper text-brand-700">
                      <channel.icon className="size-4.5" weight="regular" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-wider text-zinc-400">{channel.label}</p>
                      <p className="mt-0.5 break-words text-sm font-medium text-zinc-900">{channel.value}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">{channel.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-sand pt-5 text-xs leading-5 text-zinc-500">
                Contact details above are placeholders for the prototype and are not monitored.
              </p>
            </aside>
          </div>
        </div>
      </section>
    </>
  )
}
