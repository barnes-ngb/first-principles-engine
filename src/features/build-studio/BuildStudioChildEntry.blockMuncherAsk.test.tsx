import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Block Muncher's card with "Ask for a change" beside Play (LOCAL-VISION-007,
 * slice 5): Play stays a fixed link in a separate tab whatever happens to the
 * new control, the control is absent unless the build switch is on AND this
 * tablet is enrolled, and Apple Dash's and Lantern Cove's cards are untouched.
 */

vi.mock('../../core/firebase/firestore', () => ({
  db: { __db: true },
  buildStudioVersionsCollection: () => ({ __col: 'buildStudioVersions' }),
}))
vi.mock('./BuildStudioEditor', () => ({ default: () => null }))
vi.mock('../../components/VoiceInput', async () => {
  const React = await import('react')
  return { default: () => React.createElement('span', null, 'mic') }
})

import { serializeBuildStudioSource, type BuildStudioVersion } from '../../core/types/buildStudio'
import { setAskTransportForTests } from './blockMuncherAskClient'
import { resetBlockMuncherAskStoreForTests } from './useBlockMuncherAsk'
import { resetPendingSaveStore } from './buildStudioPendingStore'
import { PLAY_ONLY_GAMES } from './buildStudioGames'
import { VersionsStatus, type BuildStudioVersionsRead } from './useBuildStudioVersions'

const { default: BuildStudioChildEntry } = await import('./BuildStudioChildEntry')

const OWNER = { familyId: 'fam1', childId: 'c1', projectId: 'apple-dash-starter' }
const BLOCK_MUNCHER_URL = 'https://barnes-ngb.github.io/block-muncher/'

const saved = (): BuildStudioVersion => ({
  id: 'v1',
  childId: OWNER.childId,
  projectId: OWNER.projectId,
  versionId: 'v-newest',
  label: 'My rocket version',
  createdAt: '2026-11-17T01:00:00.000Z',
  sourceArchive: serializeBuildStudioSource({ 'main.ts': 'let a = 1', 'pxt.json': '{}' }),
  byteSize: 10,
  fileCount: 2,
  sourceDigest: 'd',
})

const read: BuildStudioVersionsRead = {
  status: VersionsStatus.Ready,
  versions: [saved()],
  childId: OWNER.childId,
  projectId: OWNER.projectId,
  error: null,
  retry: () => undefined,
}

const entry = () => (
  <BuildStudioChildEntry
    familyId={OWNER.familyId}
    childId={OWNER.childId}
    childName="Lincoln"
    projectId={OWNER.projectId}
    versions={read}
  />
)

const enrol = () =>
  localStorage.setItem(
    `fpe.bmAsk.enroll.v1:${OWNER.familyId}:${OWNER.childId}`,
    JSON.stringify({ grantId: 'a'.repeat(64), deviceCredential: 'b'.repeat(64) }),
  )

const calls: Array<Record<string, unknown>> = []

beforeEach(() => {
  localStorage.clear()
  calls.length = 0
  resetPendingSaveStore()
  resetBlockMuncherAskStoreForTests()
  setAskTransportForTests(async (data) => {
    calls.push(data)
    return { ok: true, view: null }
  })
})
afterEach(() => {
  cleanup()
  setAskTransportForTests(null)
  vi.unstubAllEnvs()
})

describe('with the build switch off (every ordinary deployment)', () => {
  it('is exactly the play-only card it was: a heading and one fixed link, nothing else', async () => {
    enrol() // even an enrolled tablet draws nothing while the switch is off
    render(entry())
    const card = await screen.findByRole('region', { name: /Block Muncher/ })
    expect(within(card).getAllByRole('link')).toHaveLength(1)
    expect(within(card).queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByText(/Ask for a change/)).not.toBeInTheDocument()
    expect(calls).toHaveLength(0)
    expect(PLAY_ONLY_GAMES[0].url).toBe(BLOCK_MUNCHER_URL)
  })
})

describe('with the build switch on', () => {
  beforeEach(() => vi.stubEnv('VITE_BLOCK_MUNCHER_ASK', 'true'))

  it('keeps Play a fixed link in a separate tab, with Ask for a change beside it for an enrolled tablet', async () => {
    enrol()
    render(entry())
    const card = await screen.findByRole('region', { name: /Block Muncher/ })
    const play = within(card).getByRole('link', { name: 'Play Block Muncher (opens in a new tab)' })
    expect(play).toHaveAttribute('href', BLOCK_MUNCHER_URL)
    expect(play).toHaveAttribute('target', '_blank')
    expect(play.getAttribute('rel')).toContain('noopener')
    expect(play).toHaveStyle({ minHeight: '56px' })
    expect(await within(card).findByRole('button', { name: 'Ask for a change' })).toBeInTheDocument()
  })

  it('puts the new control in Block Muncher’s card only: Apple Dash keeps exactly its own controls', async () => {
    enrol()
    render(entry())
    const apple = await screen.findByRole('region', { name: /Apple Dash/ })
    expect(within(apple).queryByText(/Ask for a change/)).not.toBeInTheDocument()
    expect(within(apple).getByText('▶ Continue my saved game')).toBeInTheDocument()
    expect(within(apple).getByText('🍎 Start Apple Dash')).toBeInTheDocument()
    // The chooser's own screen is still the chooser: nothing opened on its own.
    expect(screen.getByText("Lincoln's Build Studio")).toBeInTheDocument()
  })

  it('offers a tablet that is not enrolled only a grown-up setup, never the question', async () => {
    render(entry())
    const card = await screen.findByRole('region', { name: /Block Muncher/ })
    expect(await within(card).findByRole('button', { name: 'Set up asking (grown-up)' })).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Ask for a change' })).not.toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('opening the question does not touch Play, the chooser, or anything it saves', async () => {
    enrol()
    const user = userEvent.setup()
    render(entry())
    const card = await screen.findByRole('region', { name: /Block Muncher/ })
    await user.click(await within(card).findByRole('button', { name: 'Ask for a change' }))
    expect(within(card).getByLabelText('What do you want to change?')).toBeInTheDocument()
    expect(within(card).getByLabelText('How will you know it worked?')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Play Block Muncher/ })).toHaveAttribute('href', BLOCK_MUNCHER_URL)
    // Only the card's own read; no save, no submit.
    expect(calls.filter((c) => c.action !== 'load')).toHaveLength(0)
    expect(screen.getByRole('region', { name: /Apple Dash/ })).toBeInTheDocument()
  })
})
