import { useState } from 'react'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import { useProfile } from '../../core/profile/useProfile'
import type { LearnerModel } from '../../core/types/learnerModel'
import { savedSuggestionStale } from './foundationsView'
import { requestSynthesis, useSynthesisStatus } from './learnerSynthesisRequest'

/** Mounted only with a settled, same-child snapshot. Remounting drops old
 * receipts, including late failures after a fresh snapshot or profile change. */
export default function RefreshSuggestion({ familyId, model }: {
  familyId: string
  model: LearnerModel
}) {
  const { profile, canEdit } = useProfile()
  if (!familyId || !model.childId || !profile || !canEdit || !savedSuggestionStale(model)) return null
  return (
    <RefreshButton
      key={JSON.stringify([familyId, model.childId, profile, model.updatedAt, model.synthesisStaleAt, model.synthesis?.generatedAt])}
      familyId={familyId}
      model={model}
    />
  )
}

function RefreshButton({ familyId, model }: { familyId: string; model: LearnerModel }) {
  const childId = model.childId
  const status = useSynthesisStatus({ familyId, childId })
  const [result, setResult] = useState<'changed' | 'failed' | null>(null)

  async function refresh() {
    if (status) return
    setResult(null)
    try {
      const response = await requestSynthesis({ familyId, childId }, model)
      if (!response || response.status === 'written') return
      if (response.status === 'skipped-stale') setResult('changed')
      else setResult('failed')
    } catch {
      // The call might have committed before the connection failed.
      setResult('failed')
    }
  }

  return (
    <div>
      <Button
        type="button"
        variant="outlined"
        size="small"
        disabled={Boolean(status)}
        onClick={refresh}
        sx={{ minHeight: 44, maxWidth: '100%', textTransform: 'none', mt: 1 }}
      >
        {status === 'pending' ? 'Refreshing…' : 'Refresh suggestion'}
      </Button>
      <Typography role="status" variant="body2">
        {status === 'waiting' && 'Waiting for the updated suggestion…'}
        {!status && result === 'changed' && 'The evidence changed during refresh. Please try again.'}
        {!status && result === 'failed' && 'Couldn’t confirm a new suggestion. You can try again.'}
      </Typography>
    </div>
  )
}
