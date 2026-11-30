import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * "Ask for a change" on the tablet (LOCAL-VISION-007 slice 5), against a SYNTHETIC
 * transport: no Firebase, no GitHub, no network.
 *
 * What is pinned: the feature is off unless the build switch says so; a tablet
 * without an enrolment offers only setup; a child sees exactly the lines that
 * would be public and nothing is sent until the explicit button; their own words
 * and the edited public lines are separate; every error keeps the words; a reload,
 * a retry and a profile switch behave; a stale or foreign answer is never drawn;
 * and a link appears only if it is exactly a preview.
 */

const h = vi.hoisted(() => ({
  voice: [] as Array<{ profile: { id: string; voiceInputEnhanced?: boolean }; sourceSurface: string }>,
}))

vi.mock('../../components/VoiceInput', async () => {
  const React = await import('react')
  return {
    default: (props: {
      profile: { id: string; voiceInputEnhanced?: boolean }
      sourceSurface: string
      onTranscript: (text: string) => void
    }) => {
      h.voice.push({ profile: props.profile, sourceSurface: props.sourceSurface })
      return React.createElement(
        'button',
        { type: 'button', onClick: () => props.onTranscript('and make it shiny') },
        `Pretend mic ${props.sourceSurface}`,
      )
    },
  }
})

import {
  ASK_PROMPT_HOW,
  ASK_PROMPT_WANT,
  ASK_STATE_LINES,
  PUBLIC_PROBLEM_LINES,
  type AskResponse,
  type AskView,
} from '../../../functions/src/shared/blockMuncherAskText'
import { askServer, readPending, setAskTransportForTests } from './blockMuncherAskClient'
import BlockMuncherAskCard from './BlockMuncherAskCard'
import BlockMuncherReadyCard from './BlockMuncherReadyCard'
import { refreshAsk, resetBlockMuncherAskStoreForTests } from './useBlockMuncherAsk'

const FAMILY = 'fam1'
const GRANT_1 = 'a'.repeat(64)
const GRANT_2 = 'c'.repeat(64)
const DEVICE = 'b'.repeat(64)
const COMMIT_60 = 'd'.repeat(40)
const COMMIT_70 = 'e'.repeat(40)
const DIGEST_60 = '1'.repeat(64)
const DIGEST_70 = '2'.repeat(64)
// The one canonical preview shape the game publishes: fixed origin and path, the
// two query keys in this order, a 40-hex commit and a 64-hex SHA-256.
const PREVIEW_60 = `https://barnes-ngb.github.io/block-muncher/preview/?commit=${COMMIT_60}&sha256=${DIGEST_60}`
const PREVIEW_70 = `https://barnes-ngb.github.io/block-muncher/preview/?commit=${COMMIT_70}&sha256=${DIGEST_70}`

const enrolKey = (child: string) => `fpe.bmAsk.enroll.v1:${FAMILY}:${child}`
const pendingKey = (child: string) => `fpe.bmAsk.pending.v1:${FAMILY}:${child}`
const redeemKey = (child: string) => `fpe.bmAsk.redeem.v1:${FAMILY}:${child}`

function enrol(child = 'c1', grant = GRANT_1) {
  localStorage.setItem(enrolKey(child), JSON.stringify({ grantId: grant, deviceCredential: DEVICE }))
}

function view(over: Partial<AskView> = {}): AskView {
  return {
    requestId: '1'.repeat(32),
    childId: 'c1',
    state: 'saved',
    line: ASK_STATE_LINES.saved,
    canSend: false,
    originals: null,
    publicLines: null,
    issueUrl: null,
    previewUrl: null,
    ...over,
  }
}

type Data = Record<string, unknown>
type Handler = (data: Data) => AskResponse | Promise<AskResponse>

function transport(handler: Handler) {
  const calls: Data[] = []
  setAskTransportForTests(async (data) => {
    calls.push(data)
    return handler(data)
  })
  const of = (action: string) => calls.filter((c) => c.action === action)
  return { calls, of }
}

const none: AskResponse = { ok: true, view: null }

beforeAll(async () => {
  if (!globalThis.crypto?.getRandomValues) {
    // A jsdom build without webcrypto: use Node's.
    const { webcrypto } = await import('node:crypto')
    vi.stubGlobal('crypto', webcrypto)
  }
})

beforeEach(() => {
  localStorage.clear()
  h.voice.length = 0
  resetBlockMuncherAskStoreForTests()
  vi.stubEnv('VITE_BLOCK_MUNCHER_ASK', 'true')
})

afterEach(() => {
  cleanup()
  setAskTransportForTests(null)
  vi.unstubAllEnvs()
})

const card = (child = 'c1') => <BlockMuncherAskCard familyId={FAMILY} childId={child} />

async function fillAndReview(user: ReturnType<typeof userEvent.setup>, want: string, how: string) {
  await user.click(await screen.findByRole('button', { name: 'Ask for a change' }))
  await user.type(screen.getByLabelText(ASK_PROMPT_WANT), want)
  await user.type(screen.getByLabelText(ASK_PROMPT_HOW), how)
  await user.click(screen.getByRole('button', { name: 'Look at what would be posted' }))
}

describe('the switch and the enrolment', () => {
  it('is off unless the build says so: nothing drawn, nothing read, nothing called', () => {
    vi.unstubAllEnvs()
    enrol()
    const t = transport(() => none)
    const { container } = render(card())
    expect(container).toBeEmptyDOMElement()
    render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    expect(t.calls).toHaveLength(0)
  })

  it('offers only a grown-up setup on a tablet with no enrolment, and no way to ask', async () => {
    const t = transport(() => none)
    render(card())
    expect(await screen.findByRole('button', { name: 'Set up asking (grown-up)' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
    expect(t.of('submit')).toHaveLength(0)
    expect(t.of('load')).toHaveLength(0)
  })

  it('enrols with a credential made BEFORE the call, and repeats it unchanged after a lost answer', async () => {
    const user = userEvent.setup()
    let attempt = 0
    const t = transport((data) => {
      if (data.action === 'redeem') {
        attempt += 1
        if (attempt === 1) throw new Error('the answer never arrived')
        return { ok: true, view: null, enrollment: { grantId: GRANT_1, childId: 'c1' } }
      }
      return none
    })
    render(card())
    await user.click(await screen.findByRole('button', { name: 'Set up asking (grown-up)' }))
    await user.type(screen.getByLabelText('Setup code'), 'k'.repeat(40))
    await user.click(screen.getByRole('button', { name: 'Set up this tablet' }))
    await screen.findByText(/Could not reach the build helper/)
    const first = t.of('redeem')[0].deviceCredential as string
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(localStorage.getItem(redeemKey('c1'))).toBe(first)

    await user.click(screen.getByRole('button', { name: 'Set up this tablet' }))
    expect(await screen.findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
    expect(t.of('redeem')[1].deviceCredential).toBe(first)
    expect(JSON.parse(localStorage.getItem(enrolKey('c1')) as string)).toEqual({
      grantId: GRANT_1,
      deviceCredential: first,
    })
    expect(localStorage.getItem(redeemKey('c1'))).toBeNull()
    // The code is sent to the server and never kept on the tablet.
    const everythingKept = JSON.stringify(Object.keys(localStorage).map((k) => localStorage.getItem(k)))
    expect(everythingKept).not.toContain('k'.repeat(40))
  })

  it('forgets the enrolment and says so when the server stops accepting it', async () => {
    enrol()
    transport(() => ({ ok: false, code: 'denied', message: 'ignored' }))
    render(card())
    expect(await screen.findByText('This tablet is not set up to ask for changes.')).toBeInTheDocument()
    expect(localStorage.getItem(enrolKey('c1'))).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
  })
})

describe('asking: exactly what would be public, then an explicit send', () => {
  it('asks the two fixed questions, shows the public lines with the warning, and sends only on the button', async () => {
    enrol()
    const user = userEvent.setup()
    const t = transport((data) => {
      if (data.action === 'save') {
        return { ok: true, view: view({ requestId: data.requestId as string }) }
      }
      if (data.action === 'submit') {
        return {
          ok: true,
          view: view({
            requestId: data.requestId as string,
            state: 'building',
            line: ASK_STATE_LINES.building,
            publicLines: { want: data.publicWant as string, how: data.publicHow as string },
            issueUrl: 'https://github.com/barnes-ngb/block-muncher/issues/101',
          }),
        }
      }
      return none
    })
    render(card())
    await fillAndReview(user, 'make blocks faster', 'they move quick')

    // The review: warning in plain words, and the lines exactly as they would post.
    expect(await screen.findByText(/Everyone can read these lines on public GitHub/)).toBeInTheDocument()
    const want = screen.getByLabelText(ASK_PROMPT_WANT) as HTMLTextAreaElement
    const how = screen.getByLabelText(ASK_PROMPT_HOW) as HTMLTextAreaElement
    expect(want.value).toBe('make blocks faster')
    expect(how.value).toBe('they move quick')
    // Saving the private words is not sending anything public.
    expect(t.of('save')).toHaveLength(1)
    expect(t.of('submit')).toHaveLength(0)

    // Editing the PUBLIC line is its own field: the child's own words stay as typed.
    await user.clear(want)
    await user.type(want, 'Make the blocks faster.')
    await user.click(screen.getByRole('button', { name: 'Send to public GitHub' }))

    await screen.findByText(ASK_STATE_LINES.building)
    expect(t.of('submit')).toHaveLength(1)
    expect(t.of('submit')[0]).toMatchObject({
      action: 'submit',
      want: 'make blocks faster',
      how: 'they move quick',
      publicWant: 'Make the blocks faster.',
      publicHow: 'they move quick',
    })
    expect(screen.getByText('What was posted for everyone to read')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See it on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/barnes-ngb/block-muncher/issues/101',
    )
  })

  it('refuses a public line that could not be posted before anything leaves the tablet', async () => {
    enrol()
    const user = userEvent.setup()
    const t = transport((data) => (data.action === 'save' ? { ok: true, view: view({ requestId: data.requestId as string }) } : none))
    render(card())
    await fillAndReview(user, 'call me on 555 123 4567', 'it will be fun')
    await screen.findByText(PUBLIC_PROBLEM_LINES.contact)
    expect(screen.getByRole('button', { name: 'Send to public GitHub' })).toBeDisabled()
    expect(t.of('submit')).toHaveLength(0)
  })

  it('keeps every word through a server refusal and a lost connection, and lets a fix go through', async () => {
    enrol()
    const user = userEvent.setup()
    let submits = 0
    const t = transport((data) => {
      if (data.action === 'save') return { ok: true, view: view({ requestId: data.requestId as string }) }
      if (data.action === 'submit') {
        submits += 1
        if (submits === 1) {
          // A name term only the grant knew about: refused by the server.
          return { ok: false, code: 'bad-request', message: 'x', problems: { want: 'name' } }
        }
        if (submits === 2) throw new Error('connection dropped with private details')
        return { ok: true, view: view({ requestId: data.requestId as string, state: 'building', line: ASK_STATE_LINES.building }) }
      }
      return none
    })
    render(card())
    await fillAndReview(user, 'zebediah wants a faster game', 'we play it')
    const send = await screen.findByRole('button', { name: 'Send to public GitHub' })
    await user.click(send)
    await screen.findByText(PUBLIC_PROBLEM_LINES.name)
    expect(screen.getByRole('button', { name: 'Send to public GitHub' })).toBeDisabled()
    // The words are still there, and an edit lifts the refusal for the edited line only.
    const want = screen.getByLabelText(ASK_PROMPT_WANT) as HTMLTextAreaElement
    expect(want.value).toBe('zebediah wants a faster game')
    await user.clear(want)
    await user.type(want, 'a faster game please')
    await user.click(screen.getByRole('button', { name: 'Send to public GitHub' }))
    // Lost connection: a fixed sentence — never the thrown text — and the words stay.
    await screen.findByText(/Could not reach the build helper/)
    expect(screen.queryByText(/private details/)).not.toBeInTheDocument()
    expect((screen.getByLabelText(ASK_PROMPT_WANT) as HTMLTextAreaElement).value).toBe('a faster game please')
    expect(readPending({ familyId: FAMILY, childId: 'c1' })?.publicWant).toBe('a faster game please')
    // The same idea, the same id, sent again.
    await user.click(screen.getByRole('button', { name: 'Send to public GitHub' }))
    await screen.findByText(ASK_STATE_LINES.building)
    const ids = new Set(t.of('submit').map((c) => c.requestId))
    expect(ids.size).toBe(1)
  })

  it('uses the browser dictation only, appends the words, and never selects the recording route', async () => {
    enrol()
    const user = userEvent.setup()
    transport(() => none)
    render(card())
    await user.click(await screen.findByRole('button', { name: 'Ask for a change' }))
    await user.type(screen.getByLabelText(ASK_PROMPT_WANT), 'more speed')
    await user.click(await screen.findByRole('button', { name: 'Pretend mic block-muncher-ask-want' }))
    expect((screen.getByLabelText(ASK_PROMPT_WANT) as HTMLTextAreaElement).value).toBe('more speed and make it shiny')
    expect(h.voice.length).toBeGreaterThan(0)
    for (const seen of h.voice) {
      expect(seen.profile).toEqual({ id: 'c1', voiceInputEnhanced: false })
    }
  })

  it('survives a reload: the review comes back with the same idea id and the same lines', async () => {
    enrol()
    const user = userEvent.setup()
    const t = transport((data) => (data.action === 'save' ? { ok: true, view: view({ requestId: data.requestId as string }) } : none))
    const first = render(card())
    await fillAndReview(user, 'make blocks faster', 'they move quick')
    await screen.findByText(/Everyone can read these lines/)
    const id = readPending({ familyId: FAMILY, childId: 'c1' })?.requestId
    expect(id).toMatch(/^[0-9a-f]{32}$/)
    first.unmount()
    resetBlockMuncherAskStoreForTests() // a real reload loses memory, not storage

    render(card())
    expect(await screen.findByText(/Everyone can read these lines/)).toBeInTheDocument()
    expect((screen.getByLabelText(ASK_PROMPT_WANT) as HTMLTextAreaElement).value).toBe('make blocks faster')
    expect(readPending({ familyId: FAMILY, childId: 'c1' })?.requestId).toBe(id)
    expect(t.of('submit')).toHaveLength(0)
  })
})

describe('honest state, and the explicit button for each', () => {
  const SENT = { want: 'Make it faster.', how: 'It moves faster.' }
  const asking = (over: Partial<AskView>) => (data: Data): AskResponse =>
    data.action === 'retry' || data.action === 'status' || data.action === 'load'
      ? { ok: true, view: view({ requestId: '2'.repeat(32), publicLines: SENT, ...over }) }
      : none

  const cases: Array<[Partial<AskView>, string, string | null]> = [
    [{ state: 'waiting', line: ASK_STATE_LINES.waiting, canSend: true }, ASK_STATE_LINES.waiting, 'Send to public GitHub'],
    [{ state: 'sending', line: ASK_STATE_LINES.sending }, ASK_STATE_LINES.sending, null],
    [{ state: 'sending', line: ASK_STATE_LINES.checking, canSend: true }, ASK_STATE_LINES.checking, 'Check again'],
    [{ state: 'building', line: ASK_STATE_LINES.building }, ASK_STATE_LINES.building, null],
    [{ state: 'held', line: ASK_STATE_LINES.held, canSend: true }, ASK_STATE_LINES.held, 'Try sending again'],
    [{ state: 'failed', line: ASK_STATE_LINES.failed, canSend: true }, ASK_STATE_LINES.failed, 'Try again'],
    [{ state: 'sent-held', line: ASK_STATE_LINES['sent-held'], canSend: true }, ASK_STATE_LINES['sent-held'], 'Try starting the build'],
    [{ state: 'sent-failed', line: ASK_STATE_LINES['sent-failed'] }, ASK_STATE_LINES['sent-failed'], null],
  ]
  for (const [over, line, button] of cases) {
    it(`draws "${over.state}" as the server says it, with ${button ?? 'no send button'}`, async () => {
      enrol()
      transport(asking(over))
      render(card())
      expect(await screen.findByText(line)).toBeInTheDocument()
      if (button) expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
      else {
        for (const name of ['Send to public GitHub', 'Try again', 'Check again', 'Try sending again']) {
          expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
        }
      }
      // Never a promise it cannot keep.
      expect(screen.queryByText(/we will (rebuild|retry)|automatic(ally)? (rebuild|retry)|in (the|a) queue/i)).not.toBeInTheDocument()
    })
  }

  it('retries the SAME idea with an explicit tap, and never re-sends the words', async () => {
    enrol()
    const user = userEvent.setup()
    let phase: 'failed' | 'building' = 'failed'
    const t = transport((data) => {
      if (data.action === 'retry') phase = 'building'
      return {
        ok: true,
        view: view({
          requestId: '2'.repeat(32),
          publicLines: SENT,
          state: phase,
          line: ASK_STATE_LINES[phase],
          canSend: phase === 'failed',
        }),
      }
    })
    render(card())
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await screen.findByText(ASK_STATE_LINES.building)
    expect(t.of('retry')).toHaveLength(1)
    expect(t.of('retry')[0].requestId).toBe('2'.repeat(32))
    expect(t.of('submit')).toHaveLength(0)
  })

  it('shows exactly one verified preview, and lets the child start another idea', async () => {
    enrol()
    const user = userEvent.setup()
    transport(() => ({
      ok: true,
      view: view({
        requestId: '3'.repeat(32),
        state: 'ready',
        line: ASK_STATE_LINES.ready,
        publicLines: SENT,
        previewUrl: PREVIEW_60,
      }),
    }))
    render(card())
    const play = await screen.findByRole('link', { name: 'Play my change' })
    expect(play).toHaveAttribute('href', PREVIEW_60)
    expect(play).toHaveAttribute('target', '_blank')
    expect(play.getAttribute('rel')).toContain('noopener')
    expect(screen.getAllByRole('link', { name: 'Play my change' })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Ask for another change' }))
    expect(await screen.findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument()
    // The old idea's words are gone from this tablet's pending slot.
    expect(localStorage.getItem(pendingKey('c1'))).toBeNull()
  })
})

describe('stale identity: another child, another idea, another link', () => {
  it('clears rendered state on a profile switch and drops the slow answer about the old child', async () => {
    enrol('c1', GRANT_1)
    enrol('c2', GRANT_2)
    let release: (r: AskResponse) => void = () => undefined
    const t = transport((data) => {
      if (data.grantId === GRANT_1) return new Promise<AskResponse>((resolve) => (release = resolve))
      return none
    })
    const { rerender } = render(card('c1'))
    // The first child's question is in flight when the profile changes.
    expect(t.of('load')).toHaveLength(1)
    rerender(card('c2'))
    expect(await screen.findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
    await act(async () => {
      release({
        ok: true,
        view: view({ childId: 'c1', state: 'ready', line: ASK_STATE_LINES.ready, previewUrl: PREVIEW_60, requestId: '4'.repeat(32) }),
      })
    })
    expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
  })

  it('never draws an answer that is about a different child, or a link that is not a preview', async () => {
    enrol('c1')
    transport(() => ({
      ok: true,
      view: view({ childId: 'someone-else', state: 'ready', line: ASK_STATE_LINES.ready, previewUrl: PREVIEW_60 }),
    }))
    render(card('c1'))
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeInTheDocument()
    expect(screen.queryByLabelText(ASK_PROMPT_WANT)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument()

    // And at the transport boundary: a foreign link is stripped before anything sees it.
    const spoofed = (url: string) => {
      setAskTransportForTests(async () => ({
        ok: true,
        view: view({ state: 'ready', line: ASK_STATE_LINES.ready, previewUrl: url, issueUrl: 'https://evil.example/x' }),
      }))
      return askServer({ action: 'status' })
    }
    for (const bad of [
      'https://evil.example/block-muncher/x/',
      'http://barnes-ngb.github.io/block-muncher/x/',
      'https://barnes-ngb.github.io/block-muncher/x/?next=https://evil.example',
      'javascript:alert(1)',
      // The old guessed layout, and every near miss of the real one:
      `https://barnes-ngb.github.io/block-muncher/previews/pr-60-${COMMIT_60}/`,
      `https://barnes-ngb.github.io/block-muncher/preview/?sha256=${DIGEST_60}&commit=${COMMIT_60}`,
      `${PREVIEW_60}&next=https://evil.example`,
      `${PREVIEW_60}#fragment`,
      PREVIEW_60.replace('barnes-ngb.github.io', 'barnes-ngb.github.io.evil.example'),
      PREVIEW_60.replace(COMMIT_60, COMMIT_60.slice(0, 12)),
      PREVIEW_60.replace(DIGEST_60, 'A'.repeat(64)),
    ]) {
      const res = await spoofed(bad)
      expect(res.ok && res.view?.previewUrl).toBeNull()
      expect(res.ok && res.view?.issueUrl).toBeNull()
    }
    const good = await spoofed(PREVIEW_60)
    expect(good.ok && good.view?.previewUrl).toBe(PREVIEW_60)

    // A link on an answer that is not Ready is never carried at all.
    setAskTransportForTests(async () => ({
      ok: true,
      view: view({ state: 'building', line: ASK_STATE_LINES.building, previewUrl: PREVIEW_60 }),
    }))
    const early = await askServer({ action: 'status' })
    expect(early.ok && early.view?.previewUrl).toBeNull()
  })

  it('shows our own sentence for a failure, never text the server (or a proxy) sent', async () => {
    const t = transport(() => ({ ok: false, code: 'quota', message: 'PRIVATE SERVER TEXT' }))
    const res = await askServer({ action: 'load' })
    expect(t.calls).toHaveLength(1)
    expect(!res.ok && res.message).toBe('That is the most ideas for this week. Try again later.')
    setAskTransportForTests(async () => ({ ok: false, code: 'mystery' as never, message: 'PRIVATE SERVER TEXT' }))
    const odd = await askServer({ action: 'load' })
    expect(JSON.stringify(odd)).not.toContain('PRIVATE')
  })
})

describe("Today: the same scoped source", () => {
  it('shows a ready change for THIS child only, with exactly one link', async () => {
    enrol()
    transport(() => ({
      ok: true,
      view: view({ state: 'ready', line: ASK_STATE_LINES.ready, previewUrl: PREVIEW_60, requestId: '5'.repeat(32) }),
    }))
    render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    const link = await screen.findByRole('link', { name: 'Play my change' })
    expect(link).toHaveAttribute('href', PREVIEW_60)
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('draws nothing while building, held, failed, un-enrolled or when the answer is about someone else', async () => {
    for (const over of [
      { state: 'building' as const, line: ASK_STATE_LINES.building },
      { state: 'held' as const, line: ASK_STATE_LINES.held, canSend: true },
      { state: 'sent-failed' as const, line: ASK_STATE_LINES['sent-failed'] },
      { state: 'ready' as const, line: ASK_STATE_LINES.ready, previewUrl: PREVIEW_60, childId: 'c2' },
      { state: 'ready' as const, line: ASK_STATE_LINES.ready, previewUrl: null },
    ]) {
      cleanup()
      localStorage.clear()
      resetBlockMuncherAskStoreForTests()
      enrol()
      const t = transport(() => ({ ok: true, view: view(over) }))
      const { container } = render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
      await waitFor(() => expect(t.calls.length).toBeGreaterThan(0))
      await act(async () => undefined)
      expect(container).toBeEmptyDOMElement()
    }
    cleanup()
    localStorage.clear()
    resetBlockMuncherAskStoreForTests()
    const t = transport(() => none)
    const { container } = render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    expect(container).toBeEmptyDOMElement()
    expect(t.calls).toHaveLength(0)
  })

  it('shares one source with the card, and a new idea hides the old link everywhere at once', async () => {
    enrol()
    const user = userEvent.setup()
    transport(() => ({
      ok: true,
      view: view({ state: 'ready', line: ASK_STATE_LINES.ready, previewUrl: PREVIEW_60, requestId: '6'.repeat(32) }),
    }))
    render(
      <>
        {card()}
        <BlockMuncherReadyCard familyId={FAMILY} childId="c1" />
      </>,
    )
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Play my change' })).toHaveLength(2))
    expect(screen.getAllByRole('link', { name: 'Play my change' }).map((a) => a.getAttribute('href'))).toEqual([
      PREVIEW_60,
      PREVIEW_60,
    ])
    await user.click(screen.getByRole('button', { name: 'Ask for another change' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument())
  })

  it('gives two different ideas two different playable links', async () => {
    enrol()
    const answers = [PREVIEW_60, PREVIEW_70]
    let n = 0
    transport(() => ({
      ok: true,
      view: view({
        state: 'ready',
        line: ASK_STATE_LINES.ready,
        previewUrl: answers[Math.min(n++, 1)],
        requestId: String(n).repeat(32),
      }),
    }))
    const first = render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    expect(await screen.findByRole('link', { name: 'Play my change' })).toHaveAttribute('href', PREVIEW_60)
    first.unmount()
    localStorage.removeItem(pendingKey('c1'))
    resetBlockMuncherAskStoreForTests()
    render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    const second = await screen.findByRole('link', { name: 'Play my change' })
    expect(second).toHaveAttribute('href', PREVIEW_70)
    expect(PREVIEW_60).not.toBe(PREVIEW_70)
    expect(within(document.body).getAllByRole('link')).toHaveLength(1)
  })
})

describe('the words: derived from the stored or server draft until the child edits', () => {
  const SERVER = { want: 'server want', how: 'server how' }
  const savedView = (over: Partial<AskView> = {}) =>
    view({ requestId: '7'.repeat(32), originals: SERVER, ...over })

  it('fills untouched fields from the private server copy once it arrives', async () => {
    enrol()
    transport(() => ({ ok: true, view: savedView() }))
    const { container } = render(card())
    expect(await screen.findByLabelText(ASK_PROMPT_WANT)).toHaveValue('server want')
    expect(screen.getByLabelText(ASK_PROMPT_HOW)).toHaveValue('server how')
    // Dictation is described as the browser's, never as an on-device-only promise.
    expect(container.textContent ?? '').not.toMatch(/on[- ]device|stays on this tablet/i)
  })

  it('keeps established local draft words and id when a matching saved server copy resolves late', async () => {
    enrol()
    const user = userEvent.setup()
    const id = '7'.repeat(32)
    localStorage.setItem(
      pendingKey('c1'),
      JSON.stringify({ requestId: id, want: '', how: 'local how', publicWant: '', publicHow: '' }),
    )
    let release: (r: AskResponse) => void = () => undefined
    const t = transport(() => new Promise<AskResponse>((resolve) => (release = resolve)))
    render(card())
    // The local draft already binds the id, so the form is open while status is pending.
    const openForm = screen.queryByRole('button', { name: 'Ask for a change' })
    if (openForm) await user.click(openForm)
    await user.type(await screen.findByLabelText(ASK_PROMPT_WANT), 'my typed words')
    expect(t.of('status')).toHaveLength(1)
    await act(async () => {
      release({ ok: true, view: savedView({ requestId: id }) })
    })
    // Established local draft takes precedence over the server's different words.
    expect(screen.getByLabelText(ASK_PROMPT_WANT)).toHaveValue('my typed words')
    expect(screen.getByLabelText(ASK_PROMPT_HOW)).toHaveValue('local how')
    const kept = readPending({ familyId: FAMILY, childId: 'c1' })
    expect(kept?.want).toBe('my typed words')
    expect(kept?.how).toBe('local how')
    expect(kept?.requestId).toBe(id)
  })

  it('never opens an empty form or stores data for a wrong-child answer to a cold lookup', async () => {
    enrol()
    const user = userEvent.setup()
    let n = 0
    const t = transport(() => {
      n += 1
      return n === 1 ? { ok: true, view: savedView({ childId: 'c2', requestId: '9'.repeat(32) }) } : none
    })
    render(card())
    const retry = await screen.findByRole('button', { name: 'Check again' })
    expect(screen.queryByLabelText(ASK_PROMPT_WANT)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
    expect(readPending({ familyId: FAMILY, childId: 'c1' })).toBeNull()
    expect(screen.queryByDisplayValue('server want')).not.toBeInTheDocument()
    // An authoritative "nothing current" answer now opens the ordinary form.
    await user.click(retry)
    expect(await screen.findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check again' })).not.toBeInTheDocument()
    expect(t.of('load')).toHaveLength(2)
    expect(readPending({ familyId: FAMILY, childId: 'c1' })).toBeNull()
  })

  it('treats an explicit clear as an edit: it stays cleared, however the server copy refreshes', async () => {
    enrol()
    const user = userEvent.setup()
    localStorage.setItem(
      pendingKey('c1'),
      JSON.stringify({ requestId: '8'.repeat(32), want: 'stored want', how: 'stored how', publicWant: '', publicHow: '' }),
    )
    transport(() => ({ ok: true, view: savedView({ requestId: '8'.repeat(32) }) }))
    render(card())
    const want = await screen.findByLabelText(ASK_PROMPT_WANT)
    expect(want).toHaveValue('stored want')
    await user.clear(want)
    expect(screen.getByLabelText(ASK_PROMPT_WANT)).toHaveValue('')
    await act(async () => {
      await refreshAsk({ familyId: FAMILY, childId: 'c1' })
    })
    expect(screen.getByLabelText(ASK_PROMPT_WANT)).toHaveValue('') // not refilled from the server
    expect(screen.getByLabelText(ASK_PROMPT_HOW)).toHaveValue('stored how')
  })

  it('keeps an erased last draft (and its id) across a remount, and mints no id for untouched UI', async () => {
    enrol()
    const user = userEvent.setup()
    transport(() => none)
    const owner = { familyId: FAMILY, childId: 'c1' }
    const first = render(card())
    await user.click(await screen.findByRole('button', { name: 'Ask for a change' }))
    expect(readPending(owner)).toBeNull() // opening blank UI mints nothing
    const want = screen.getByLabelText(ASK_PROMPT_WANT)
    await user.type(want, 'x')
    const id = readPending(owner)?.requestId
    expect(id).toMatch(/^[0-9a-f]{32}$/)
    await user.clear(want)
    expect(readPending(owner)).toMatchObject({ requestId: id, want: '', how: '' })
    first.unmount()
    render(card())
    await user.click(await screen.findByRole('button', { name: 'Ask for a change' }))
    expect(screen.getByLabelText(ASK_PROMPT_WANT)).toHaveValue('')
    expect(readPending(owner)?.requestId).toBe(id)
  })

  it('resets on an owner switch, and brings each owner back to their own stored words', async () => {
    enrol('c1', GRANT_1)
    enrol('c2', GRANT_2)
    const user = userEvent.setup()
    transport(() => none)
    const { rerender } = render(card('c1'))
    await user.click(await screen.findByRole('button', { name: 'Ask for a change' }))
    await user.type(screen.getByLabelText(ASK_PROMPT_WANT), 'words for the first child')
    rerender(card('c2'))
    // Nothing typed for c1 is shown, kept or sendable for c2.
    expect(await screen.findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
    expect(screen.queryByDisplayValue('words for the first child')).not.toBeInTheDocument()
    expect(readPending({ familyId: FAMILY, childId: 'c2' })).toBeNull()
    rerender(card('c1'))
    expect(await screen.findByLabelText(ASK_PROMPT_WANT)).toHaveValue('words for the first child')
  })
})

describe('a Ready link is not forever', () => {
  const SENT = { want: 'Make it faster.', how: 'It moves faster.' }

  it('draws the link taken away, on the card and on Today, when the server later says it moved', async () => {
    enrol()
    let moved = false
    transport(() => ({
      ok: true,
      view: moved
        ? view({ requestId: '9'.repeat(32), state: 'sent-failed', line: ASK_STATE_LINES.moved, publicLines: SENT })
        : view({
            requestId: '9'.repeat(32),
            state: 'ready',
            line: ASK_STATE_LINES.ready,
            publicLines: SENT,
            previewUrl: PREVIEW_60,
          }),
    }))
    render(
      <>
        {card()}
        <BlockMuncherReadyCard familyId={FAMILY} childId="c1" />
      </>,
    )
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Play my change' })).toHaveLength(2))
    moved = true
    await act(async () => {
      await refreshAsk({ familyId: FAMILY, childId: 'c1' })
    })
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument())
    expect(screen.getByText(ASK_STATE_LINES.moved)).toBeInTheDocument()
    // No promise of a rebuild.
    expect(screen.queryByText(/we will (rebuild|retry)|automatic(ally)? (rebuild|retry)/i)).not.toBeInTheDocument()
  })

  it('shows a stale answer as "checking", with no link, until the server confirms it again', async () => {
    enrol()
    transport(() => ({
      ok: true,
      view: view({ requestId: 'a'.repeat(32), state: 'building', line: ASK_STATE_LINES.rechecking, publicLines: SENT }),
    }))
    render(<BlockMuncherReadyCard familyId={FAMILY} childId="c1" />)
    await act(async () => undefined)
    await waitFor(() => expect(screen.queryByRole('link')).not.toBeInTheDocument())
  })
})

describe('a cold owner lookup with no local draft', () => {
  const SENT = { want: 'Add a door', how: 'I can walk through it' }

  it('shows a lookup state, mints no id, and recovers the existing building idea under its own id', async () => {
    enrol()
    const first = deferred<AskResponse>()
    const t = transport((d) =>
      d.action === 'load'
        ? first.promise
        : { ok: true, view: view({ requestId: 'a'.repeat(32), state: 'building', line: ASK_STATE_LINES.building }) },
    )
    render(card())
    await waitFor(() => expect(t.of('load')).toHaveLength(1))

    // The child cannot open an empty form while the lookup is pending.
    expect(screen.getByText(/Looking for your change/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(ASK_PROMPT_WANT)).not.toBeInTheDocument()
    expect(localStorage.getItem(pendingKey('c1'))).toBeNull()

    await act(async () => {
      first.resolve({
        ok: true,
        view: view({
          requestId: 'a'.repeat(32),
          state: 'building',
          line: ASK_STATE_LINES.building,
          originals: { want: SENT.want, how: SENT.how },
          publicLines: SENT,
        }),
      })
      await Promise.resolve()
    })

    expect(await screen.findByText(ASK_STATE_LINES.building)).toBeInTheDocument()
    expect(readPending({ familyId: FAMILY, childId: 'c1' })?.requestId).toBe('a'.repeat(32))
    expect(t.of('save')).toHaveLength(0)
    expect(t.of('submit')).toHaveLength(0)
    expect(t.of('retry')).toHaveLength(0)
    expect(t.calls.every((c) => c.action === 'load' || c.action === 'status')).toBe(true)
  })

  it('offers Check again after a transport failure instead of an empty form', async () => {
    enrol()
    let n = 0
    const t = transport(() => {
      n += 1
      return n === 1
        ? { ok: false, code: 'unavailable', message: 'x' }
        : { ok: true, view: view({ requestId: 'a'.repeat(32), state: 'building', line: ASK_STATE_LINES.building }) }
    })
    const user = userEvent.setup()
    render(card())
    await user.click(await screen.findByRole('button', { name: 'Check again' }))
    expect(screen.queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
    expect(await screen.findByText(ASK_STATE_LINES.building)).toBeInTheDocument()
    expect(t.of('load')).toHaveLength(2)
    expect(t.of('submit')).toHaveLength(0)
  })
})

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('retrying the same stopped build', () => {
  const SENT = { want: 'Make blocks purple.', how: 'Check the next block.' }
  it('keeps the saved idea visible and sends an explicit retry for its request id', async () => {
    enrol()
    const requestId = 'c'.repeat(32)
    const issueUrl = 'https://github.com/barnes-ngb/block-muncher/issues/53'
    const user = userEvent.setup()
    const stopped = view({ requestId, issueUrl, state: 'sent-failed', line: ASK_STATE_LINES['build-stopped'],
      canSend: true, publicLines: SENT })
    const t = transport((data) => ({
      ok: true,
      view: data.action === 'retry'
        ? { ...stopped, state: 'building', line: ASK_STATE_LINES['retrying-build'], canSend: false }
        : stopped,
    }))
    render(card())
    const retry = await screen.findByRole('button', { name: 'Try the same idea again' })
    expect(screen.getByText(SENT.want)).toBeInTheDocument()
    expect(t.of('retry')).toHaveLength(0)
    await user.click(retry)
    await screen.findByText(ASK_STATE_LINES['retrying-build'])
    expect(t.of('retry')).toMatchObject([{ requestId }])
    expect(t.of('submit')).toHaveLength(0)
    expect(screen.getByText(SENT.want)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Play my change' })).not.toBeInTheDocument()
  })
})
