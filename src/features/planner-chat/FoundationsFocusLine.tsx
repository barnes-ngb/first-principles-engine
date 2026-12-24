import { useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined'
import Typography from '@mui/material/Typography'

import { useFamilyId } from '../../core/auth/useAuth'
import { useLearnerModel } from '../../core/hooks/useLearnerModel'
import { savedSuggestionStale, scrubDisplayJargon, SYNTHESIS_STALE_NOTICE } from '../progress/foundationsView'
import RefreshSuggestion from '../progress/RefreshSuggestion'
import { useSynthesisSnapshot } from '../progress/learnerSynthesisRequest'
import { PROGRESS_TABS, progressPath } from '../progress/progressNav'

/** Planner stays silent without a saved focus. A marked focus links to its
 * original reasoning and current evidence in Foundations. */
export default function FoundationsFocusLine({ childId }: { childId: string }) {
  const familyId = useFamilyId()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { model, loading, loadFailed } = useLearnerModel(familyId, childId)

  const settled = !loading && !loadFailed && familyId && childId && model?.childId === childId
  useSynthesisSnapshot(familyId, settled ? model : null)
  if (!settled || !model || model.status === 'no-data') return null
  const move = model.synthesis?.whatMattersNext?.[0]
  if (!move) return null
  const stale = savedSuggestionStale(model)

  return (
    <Alert
      severity={stale ? 'warning' : 'info'}
      icon={<ExploreOutlinedIcon fontSize="inherit" />}
      sx={{ mb: 1, '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere' } }}
    >
      {stale && <Typography variant="body2">{SYNTHESIS_STALE_NOTICE}</Typography>}
      <Button
        type="button"
        color="inherit"
        onClick={() => navigate(progressPath(PROGRESS_TABS.Foundations, searchParams))}
        sx={{ minHeight: 44, minWidth: 0, maxWidth: '100%', textAlign: 'left', textTransform: 'none', p: 0 }}
      >
        <Typography variant="body2" component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <strong>{stale ? 'Previous focus:' : "This week's foundation focus:"}</strong>{' '}
          {move.kidName}
          {stale
            ? <u> · See Foundations</u>
            : <>, because {scrubDisplayJargon(move.why)}</>}
        </Typography>
      </Button>
      {stale && <RefreshSuggestion familyId={familyId} model={model} />}
    </Alert>
  )
}
