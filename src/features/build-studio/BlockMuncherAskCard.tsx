/**
 * "Ask for a change" — a second control on the Block Muncher card
 * (LOCAL-VISION-005 C / LOCAL-VISION-007 slice 5).
 *
 * Play stays exactly what it was. This sits beneath it, and only where BOTH the
 * build switch is on and this tablet holds a staff enrolment for this child; with
 * the switch off (every ordinary deployment) it renders nothing at all and reads
 * nothing.
 *
 * ── The flow a child sees ───────────────────────────────────────────────
 * Two fixed questions (*What do you want to change?* / *How will you know it
 * worked?*), typed or dictated with the browser's own dictation. Dictation is the
 * browser's speech recognition (which the browser, not this app, runs and may
 * serve from its vendor); this app records no audio and only the resulting TEXT
 * is passed to this app's endpoint. Then a REVIEW step shows exactly the two lines that
 * would be posted and says, in plain words, that everyone can read them. Nothing
 * leaves the tablet until the child taps **Send to public GitHub**. The review
 * lines are their own fields: editing them never touches the child's own words,
 * which are kept privately.
 *
 * ── Honest state ────────────────────────────────────────────────────────
 * The card draws what the server actually says — saved, waiting, sending,
 * building, held, failed, ready — and an idea that is already public but cannot
 * build has its own held / failed wording that promises nothing: no automatic
 * rebuild, no queue. Words survive every error, a reload and a profile switch.
 *
 * It writes no hours, no mastery and no usage of any kind.
 */

import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'

import {
  ASK_PROMPT_HOW,
  ASK_PROMPT_WANT,
  ORIGINAL_MAX,
  PUBLIC_PROBLEM_LINES,
  checkPublicLine,
  normalizePublicLine,
  type AskView,
  type PublicTextProblem,
} from '../../../functions/src/shared/blockMuncherAskText'
import { blockMuncherAskEnabled, readPending, type AskOwner } from './blockMuncherAskClient'
import { keepWords, useBlockMuncherAsk } from './useBlockMuncherAsk'

// Loaded only when the mic is first drawn, so a card that never opens the form
// (and every deployment with the switch off) never pulls the voice module in.
const VoiceInput = lazy(() => import('../../components/VoiceInput'))

export interface BlockMuncherAskCardProps {
  familyId: string
  childId: string
}

export default function BlockMuncherAskCard({ familyId, childId }: BlockMuncherAskCardProps) {
  if (!blockMuncherAskEnabled()) return null
  // Keyed by owner: a different family or child is a different card with fresh
  // state, so words typed for one can never be shown or sent for another.
  return <AskInner key={`${familyId}\u0000${childId}`} familyId={familyId} childId={childId} />
}

const buttonSx = { textTransform: 'none', fontWeight: 700, minHeight: 56 } as const

/** The four pieces of text the card holds: the child's own words, and the separate public lines. */
type Field = 'want' | 'how' | 'publicWant' | 'publicHow'
type Words = Record<Field, string>

/** What the server holds privately for this owner's idea, for one field. */
function serverDraftOf(view: AskView | null, field: Field): string {
  if (!view) return ''
  switch (field) {
    case 'want':
      return view.originals?.want ?? ''
    case 'how':
      return view.originals?.how ?? ''
    case 'publicWant':
      return view.publicLines?.want ?? ''
    case 'publicHow':
      return view.publicLines?.how ?? ''
  }
}

/** What the retry button says, by what the idea is waiting on. */
function retryLabel(view: AskView): string {
  switch (view.state) {
    case 'waiting':
      return 'Send to public GitHub'
    case 'held':
      return 'Try sending again'
    case 'failed':
      return 'Try again'
    case 'sending':
      return 'Check again'
    case 'sent-failed':
      return 'Try the same idea again'
    case 'sent-held':
      return 'Try starting the build'
    default:
      return 'Try again'
  }
}

function AskInner({ familyId, childId }: BlockMuncherAskCardProps) {
  const owner = useMemo<AskOwner>(() => ({ familyId, childId }), [familyId, childId])
  const { entry, actions } = useBlockMuncherAsk(owner)
  const view = entry.view

  // ── The words ─────────────────────────────────────────────────────────
  // Each field's value is DERIVED, never copied into state on arrival:
  //
  //   a local edit (typing, dictation or an explicit clear)
  //     else what this tablet last stored for this owner
  //     else the private copy the server holds for this owner
  //     else nothing.
  //
  // So the server's copy can arrive late (a cleared browser, another visit) and
  // fill an untouched field without ever overwriting a word the child has typed,
  // and an explicit clear — an empty string — is an edit that stays cleared. The
  // card is keyed by owner, so switching family or child starts from no edits.
  const kept = useMemo(() => readPending(owner), [owner])
  const [edits, setEdits] = useState<Partial<Words>>({})
  const draft = (field: Field): string =>
    edits[field] ?? (kept ? kept[field] : serverDraftOf(view, field))
  const want = draft('want')
  const how = draft('how')
  const publicWant = draft('publicWant')
  const publicHow = draft('publicHow')
  const edit = (patch: Partial<Words>) => setEdits((prev) => ({ ...prev, ...patch }))

  const [step, setStep] = useState<'write' | 'review'>(kept?.publicWant ? 'review' : 'write')
  const [open, setOpen] = useState(false)
  /** The grown-up setup panel is its own thing, so finishing setup never opens the form. */
  const [setupOpen, setSetupOpen] = useState(false)
  const [code, setCode] = useState('')
  /** The exact public lines last sent, so a refusal is shown against them only. */
  const [sent, setSent] = useState<{ want: string; how: string } | null>(null)
  /** The public text the review step last filled in on its own (so edits are noticed). */
  const derived = useRef({ want: '', how: '' })

  const words = (next: Partial<Words> = {}): Words => ({
    want,
    how,
    publicWant,
    publicHow,
    ...next,
  })

  /** Keep every keystroke where a reload can find it. */
  const remember = (next: Partial<Words>) => {
    const w = words(next)
    // An explicit clear is stored too, but only under an id that already exists:
    // opening untouched blank UI never mints one.
    if (w.want || w.how || w.publicWant || w.publicHow || readPending(owner)) keepWords(owner, w)
  }

  const voiceProfile = useMemo(
    // Always the browser's own dictation: the recording (Whisper) route is never
    // selected here. That is the browser's speech recognition, which may itself be
    // served by the browser vendor's service — this app does not control that and
    // does not claim it stays on the device. Only the resulting TEXT is passed to
    // this app's endpoint; no audio is recorded, kept or sent by the app.
    () => ({ id: childId, voiceInputEnhanced: false }),
    [childId],
  )

  // ── Not set up on this tablet ───────────────────────────────────────────
  if (!entry.enrolled) {
    return (
      <Stack spacing={1}>
        {entry.message && <Alert severity="warning">{entry.message}</Alert>}
        {!setupOpen ? (
          <Button size="small" onClick={() => setSetupOpen(true)} sx={{ textTransform: 'none', alignSelf: 'flex-start' }}>
            Set up asking (grown-up)
          </Button>
        ) : (
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              A grown-up types the setup code once. It only works on this tablet.
            </Typography>
            <TextField
              label="Setup code"
              size="small"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              slotProps={{ htmlInput: { maxLength: 128, autoCapitalize: 'none', spellCheck: false } }}
            />
            <Button
              variant="outlined"
              disabled={entry.busy || code.trim().length < 32}
              onClick={() => void actions.enroll(code)}
              sx={buttonSx}
            >
              Set up this tablet
            </Button>
          </Stack>
        )}
      </Stack>
    )
  }

  // ── Owner lookup with no local draft ────────────────────────────────────
  // The owner's request is unknown until the first lookup answers, so no empty form
  // (which could mint a new id) is offered. A local draft already binds a known id.
  const hasLocalDraft =
    kept !== null || readPending(owner) !== null || Object.keys(edits).length > 0
  if (!view && !hasLocalDraft && (!entry.loaded || entry.lookupFailed)) {
    if (!entry.loaded) {
      return (
        <Alert severity="info" aria-live="polite">
          Looking for your change…
        </Alert>
      )
    }
    return (
      <Stack spacing={1} aria-live="polite">
        <Alert severity="warning">We could not check on your change just now.</Alert>
        <Button variant="outlined" size="large" fullWidth onClick={() => void actions.refresh()} sx={buttonSx}>
          Check again
        </Button>
      </Stack>
    )
  }

  // ── An idea already in hand: say what is actually true of it ────────────
  if (view && entry.checking) {
    // Hold the submitted state: no play link, no fresh-build claim, no edit form.
    return (
      <Stack spacing={1.5} aria-live="polite">
        <Alert severity="info">Checking on your change. It will show up here again when we can reach it.</Alert>
        {view.publicLines && (
          <Stack spacing={0.5} sx={{ pl: 1, borderLeft: 3, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">
              What was posted for everyone to read
            </Typography>
            <Typography variant="body2">{view.publicLines.want}</Typography>
            <Typography variant="body2">{view.publicLines.how}</Typography>
          </Stack>
        )}
      </Stack>
    )
  }
  if (view && view.state !== 'saved') {
    return (
      <Stack spacing={1.5} aria-live="polite">
        <Alert severity={view.state === 'ready' ? 'success' : view.state === 'building' || view.state === 'sending' || view.state === 'waiting' ? 'info' : 'warning'}>
          {view.line}
        </Alert>
        {entry.message && <Alert severity="warning">{entry.message}</Alert>}
        {view.publicLines && (
          <Stack spacing={0.5} sx={{ pl: 1, borderLeft: 3, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">
              What was posted for everyone to read
            </Typography>
            <Typography variant="body2">{view.publicLines.want}</Typography>
            <Typography variant="body2">{view.publicLines.how}</Typography>
            {view.issueUrl && (
              <Link href={view.issueUrl} target="_blank" rel="noopener noreferrer" variant="body2">
                See it on GitHub
              </Link>
            )}
          </Stack>
        )}
        {view.state === 'ready' && view.previewUrl && (
          <Button
            component="a"
            href={view.previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="contained"
            size="large"
            fullWidth
            sx={buttonSx}
          >
            Play my change
          </Button>
        )}
        {view.canSend && (
          <Button
            variant="contained"
            size="large"
            fullWidth
            disabled={entry.busy}
            onClick={() => void actions.retry()}
            sx={buttonSx}
          >
            {retryLabel(view)}
          </Button>
        )}
        {(view.state === 'ready' || view.state === 'sent-failed') && (
          <Button
            variant="outlined"
            size="large"
            fullWidth
            onClick={() => {
              actions.startNew()
              // An explicit clear: empty edits that outrank the old stored/server draft.
              edit({ want: '', how: '', publicWant: '', publicHow: '' })
              setStep('write')
            }}
            sx={buttonSx}
          >
            Ask for another change
          </Button>
        )}
      </Stack>
    )
  }

  // ── Closed ──────────────────────────────────────────────────────────────
  if (!open && !want && !how) {
    return (
      <Button variant="outlined" size="large" fullWidth onClick={() => setOpen(true)} sx={buttonSx}>
        Ask for a change
      </Button>
    )
  }

  // ── Review: exactly what would be public ────────────────────────────────
  if (step === 'review') {
    const wantCheck = checkPublicLine(publicWant)
    const howCheck = checkPublicLine(publicHow)
    // The server's refusal belongs to the exact text it refused: the moment a
    // line is edited, the old refusal no longer applies and the line is re-checked.
    const refused = {
      want: sent && sent.want === publicWant ? entry.problems?.want : undefined,
      how: sent && sent.how === publicHow ? entry.problems?.how : undefined,
    }
    const problems: { want?: PublicTextProblem; how?: PublicTextProblem } = {
      ...(wantCheck.ok ? {} : { want: wantCheck.problem }),
      ...(howCheck.ok ? {} : { how: howCheck.problem }),
      ...(refused.want ? { want: refused.want } : {}),
      ...(refused.how ? { how: refused.how } : {}),
    }
    const canSend = wantCheck.ok && howCheck.ok && !refused.want && !refused.how && !entry.busy
    return (
      <Stack spacing={1.5}>
        <Alert severity="warning">
          Everyone can read these lines on public GitHub. Check them before you send. Leave out names,
          ages, phone numbers and places.
        </Alert>
        {entry.message && <Alert severity="error">{entry.message}</Alert>}
        <TextField
          label={ASK_PROMPT_WANT}
          value={publicWant}
          onChange={(e) => {
            edit({ publicWant: e.target.value })
            remember({ publicWant: e.target.value })
          }}
          multiline
          minRows={2}
          fullWidth
          error={Boolean(problems.want)}
          helperText={problems.want ? PUBLIC_PROBLEM_LINES[problems.want] : ' '}
          slotProps={{ htmlInput: { maxLength: 400 } }}
        />
        <TextField
          label={ASK_PROMPT_HOW}
          value={publicHow}
          onChange={(e) => {
            edit({ publicHow: e.target.value })
            remember({ publicHow: e.target.value })
          }}
          multiline
          minRows={2}
          fullWidth
          error={Boolean(problems.how)}
          helperText={problems.how ? PUBLIC_PROBLEM_LINES[problems.how] : ' '}
          slotProps={{ htmlInput: { maxLength: 400 } }}
        />
        <Button
          variant="contained"
          size="large"
          fullWidth
          disabled={!canSend}
          onClick={() => {
            setSent({ want: publicWant, how: publicHow })
            void actions.send(words())
          }}
          sx={buttonSx}
        >
          Send to public GitHub
        </Button>
        <Button
          size="large"
          fullWidth
          onClick={() => {
            // Leaving the review keeps the edited public lines AND the originals.
            remember({})
            setStep('write')
          }}
          sx={buttonSx}
        >
          Back to my words
        </Button>
      </Stack>
    )
  }

  // ── Write ───────────────────────────────────────────────────────────────
  const ready = want.trim().length > 0 && how.trim().length > 0
  return (
    <Stack spacing={1.5}>
      {entry.message && <Alert severity="warning">{entry.message}</Alert>}
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField
          label={ASK_PROMPT_WANT}
          value={want}
          onChange={(e) => {
            edit({ want: e.target.value })
            remember({ want: e.target.value })
          }}
          multiline
          minRows={2}
          fullWidth
          slotProps={{ htmlInput: { maxLength: ORIGINAL_MAX } }}
        />
        <Suspense fallback={null}>
          <VoiceInput
            profile={voiceProfile}
            sourceSurface="block-muncher-ask-want"
            size="large"
            onTranscript={(text) => {
              const next = `${want} ${text}`.trim()
              edit({ want: next })
              remember({ want: next })
            }}
          />
        </Suspense>
      </Stack>
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField
          label={ASK_PROMPT_HOW}
          value={how}
          onChange={(e) => {
            edit({ how: e.target.value })
            remember({ how: e.target.value })
          }}
          multiline
          minRows={2}
          fullWidth
          slotProps={{ htmlInput: { maxLength: ORIGINAL_MAX } }}
        />
        <Suspense fallback={null}>
          <VoiceInput
            profile={voiceProfile}
            sourceSurface="block-muncher-ask-how"
            size="large"
            onTranscript={(text) => {
              const next = `${how} ${text}`.trim()
              edit({ how: next })
              remember({ how: next })
            }}
          />
        </Suspense>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        Nothing is public yet. Next you will see exactly what would be posted.
      </Typography>
      <Button
        variant="contained"
        size="large"
        fullWidth
        disabled={!ready || entry.busy}
        onClick={() => {
          // Fill the review from the originals only where the child has not
          // already edited the public lines themselves.
          const nextWant = normalizePublicLine(want)
          const nextHow = normalizePublicLine(how)
          const wantUnedited = !publicWant || publicWant === derived.current.want
          const howUnedited = !publicHow || publicHow === derived.current.how
          const w = wantUnedited ? nextWant : publicWant
          const h = howUnedited ? nextHow : publicHow
          derived.current = { want: nextWant, how: nextHow }
          edit({ publicWant: w, publicHow: h })
          remember({ publicWant: w, publicHow: h })
          setStep('review')
          // Keep the child's own words privately; a failed save loses nothing.
          void actions.save(words({ publicWant: w, publicHow: h }))
        }}
        sx={buttonSx}
      >
        Look at what would be posted
      </Button>
    </Stack>
  )
}
