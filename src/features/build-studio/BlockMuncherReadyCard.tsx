/**
 * The child's Today page: a finished Block Muncher change, ready to play
 * (LOCAL-VISION-007 slice 5).
 *
 * It reads the SAME owner-scoped source as the Ask card (`useBlockMuncherAsk`), so
 * the two can never disagree, and it draws only one thing: a verified preview.
 * Everything that makes a link safe to show was decided on the server (the exact
 * result comment, the open pull request and its current head, the published
 * binary's digest) and is checked once more on the tablet (`isPreviewUrl`, in the
 * client) before it can become a link. Anything else — building, held, failed, a
 * result about another child, nothing at all — renders nothing here: Today is not
 * the place to report a build's progress.
 *
 * Off (the build switch absent) or not enrolled, it renders nothing and calls
 * nothing. It records no hours, no mastery and no usage.
 */

import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Button from '@mui/material/Button'

import { blockMuncherAskEnabled } from './blockMuncherAskClient'
import { useBlockMuncherAsk } from './useBlockMuncherAsk'

export interface BlockMuncherReadyCardProps {
  familyId: string
  childId: string
}

export default function BlockMuncherReadyCard({ familyId, childId }: BlockMuncherReadyCardProps) {
  if (!blockMuncherAskEnabled()) return null
  return <ReadyInner key={`${familyId}\u0000${childId}`} familyId={familyId} childId={childId} />
}

function ReadyInner({ familyId, childId }: BlockMuncherReadyCardProps) {
  const { entry } = useBlockMuncherAsk({ familyId, childId })
  const view = entry.view
  // The stale-result guard, once more at the last moment: a ready answer counts
  // only if it is about THIS child and carries a preview the tablet accepts.
  if (
    !entry.enrolled ||
    !view ||
    view.state !== 'ready' ||
    view.childId !== childId ||
    !view.previewUrl
  ) {
    return null
  }
  return (
    <Alert
      severity="success"
      sx={{ m: 2 }}
      icon={<span aria-hidden="true">🟩</span>}
      action={
        <Button
          component="a"
          href={view.previewUrl}
          target="_blank"
          rel="noopener noreferrer"
          color="inherit"
          size="large"
          sx={{ textTransform: 'none', fontWeight: 700, minHeight: 48 }}
        >
          Play my change
        </Button>
      }
    >
      <AlertTitle>Your Block Muncher change is ready</AlertTitle>
      Tap to play the version with your idea in it.
    </Alert>
  )
}
