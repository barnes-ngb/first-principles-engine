import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { addDoc, deleteField, doc, getDoc, getDocs, limit as fsLimit, onSnapshot, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore'

import { useNavigate } from 'react-router-dom'
import ActiveChildLine from '../../components/ActiveChildLine'
import Page from '../../components/Page'
import { LoadingState } from '../../components/states'
import { AIFeatureFlag, useAIFeatureFlags } from '../../core/ai/featureFlags'
import { useAI, TaskType, useGenerateActivity } from '../../core/ai/useAI'
import { deriveChildAge } from '../../core/profile/childAge'
import { useProfile } from '../../core/profile/useProfile'
import type { ChatMessage as AIChatMessage, GeneratedActivity } from '../../core/ai/useAI'
import { useFamilyId } from '../../core/auth/useAuth'
import {
  artifactsCollection,
  bookProgressCollection,
  bookProgressDocId,
  chapterBooksCollection,
  daysCollection,
  evaluationSessionsCollection,
  lessonCardsCollection,
  plannerConversationDocId,
  plannerConversationsCollection,
  skillSnapshotsCollection,
  weeksCollection,
  db,
} from '../../core/firebase/firestore'
import { generateFilename, uploadArtifactFile } from '../../core/firebase/upload'
import { TransientConnectivityError, withTransientRetry } from '../../core/firebase/transientRetry'
import { generateHelpCardsForPlan } from './generateHelpCards'
import { useActiveChild } from '../../core/hooks/useActiveChild'
import { useDebounce } from '../../core/hooks/useDebounce'
import type {
  AppBlock,
  AssignmentCandidate,
  BookLookupResult,
  BookProgress,
  ChapterBook,
  ChatMessage,
  DayLog,
  DayTypeConfig,
  DraftPlanItem,
  DraftWeeklyPlan,
  LessonCard,
  PendingPlanAdjustment,
  PlannerConversation,
  PhotoLabel,
  PhotoContentExtraction,
  SkillSnapshot,
  WatchVideo,
  WeekPlan,
  WorkbookConfig,
} from '../../core/types'
import { DEFAULT_SUBJECT_MINUTES } from '../../core/types/planning'
import type { SubjectTimeDefaults } from '../../core/types/planning'
import {
  AssignmentAction,
  ChatMessageRole,
  DayType,
  EngineStage,
  EvidenceType,
  PlannerConversationStatus,
  SubjectBucket,
  UserProfile,
} from '../../core/types/enums'
import { SKILL_TAG_MAP } from '../../core/types/skillTags'
import { formatDateYmd, parseDateYmd } from '../../core/utils/format'
import { todayKey } from '../../core/utils/dateKey'
import { useTodayKey } from '../../core/hooks/useTodayKey'
import {
  ChapterGenerationKind,
  chapterGenerationMessage,
  chapterProgressLine,
  generateChapterQuestionsInBatches,
} from '../today/chapterQuestionBatches'
import { dayLogDocId } from '../today/daylog.model'
import { retainBlocksForApply, retainChecklistForApply } from '../today/applyReset'
import { checklistItemKey, updateDayLogGuarded } from '../today/dayWriteGuard'
import {
  checklistItemEditLock,
  draftItemChecklistLabel,
  findChecklistItemByLabel,
  liveDayEditLockReason,
  moveItemToLiveDay,
  removeItemFromLiveDay,
  swapWatchVideoOnLiveDay,
} from '../today/liveDayEdit'
import MoveToDayDialog from '../today/MoveToDayDialog'
import {
  findRemovedItemConfig,
  REMOVED_ITEM_DELETE_LABEL,
  REMOVED_ITEM_KEEP_LABEL,
  removedItemFollowUpParagraphs,
  removedItemFollowUpTitle,
} from './removedItemFollowUp'
import type { RemovedItemFollowUp } from './removedItemFollowUp'
import { deleteFailureNotice } from '../progress/removeActivityCopy'
import { useAppliedWeekDays } from './useAppliedWeekDays'
import { useActivityConfigs } from '../../core/hooks/useActivityConfigs'
import { activityConfigsToRoutineText, defaultAppBlocks, parseRoutineTotalMinutes } from './chatPlanner.logic'
import {
  buildPlannerPrompt,
  dateKeyForDayPlan,
  ensureEvaluationItems,
  formatPlanningWeekLabel,
  isPlanningWeekPast,
  fillMissingDaysFromRoutine,
  generateDraftPlanFromInputs,
  generateItemId,
  parseAIResponse,
  WEEK_DAYS,
} from './chatPlanner.logic'
import type { AdjustmentIntent } from './chatPlanner.logic'
import { applyDraftWeek, WeekApplyError } from './applyWeekPlan'
import { ensureReadAloudConfig } from './readAloudConfigWrites'
import {
  READ_ALOUD_ADD_FAILED,
  earlierReadAloudDone,
  earlierReadAloudFailed,
  openEarlierReadAloudRows,
  readAloudAddedLine,
  readAloudConfigDocId,
} from './readAloudCurriculum'
import ReadAloudCurriculumNotices from './ReadAloudCurriculumNotices'
import { parsePlannerBoundary } from '../../../functions/src/shared/plannerBoundary'
import { BOUNDARY_BARE_REFUSAL_TEXT, BOUNDARY_DURING_GENERATE_TEXT } from './PlannerBoundaryLink'
import { usePlannerAskSource } from './usePlannerAskSource'
import {
  appliedConfirmation,
  applyButtonLabel,
  liveWeekAppliedNotice,
  resolvePlanningWeek,
  type PlanningWeekChoice,
} from './planningWeekSelection'
import PlanningWeekSelector from './PlanningWeekSelector'
import {
  buildPlannerRequestSection,
  collectPlannerRequestAsks,
  composePlannerMessage,
  formatShapedByLine,
  withDeclinedAskCleared,
} from './plannerRequest'
import {
  buildDayTypeSection,
  enforceDayTypes,
  restoreAllDayTypes,
  setPlannerDayType,
} from './plannerDayTypes'
import { plannerPhaseLine } from './plannerPhaseLine'
import { LOCAL_PLANNER_FALLBACK_SNACK, draftTurnText } from './plannerDraftNotice'
import { describeAdjustment, parseAdjustmentIntent } from './intentParser'
import { formatCoverageSummaryText, buildCoverageSummary } from './coverageSummary'
import ContextDrawer from './ContextDrawer'
import FoundationsFocusLine from './FoundationsFocusLine'
import LessonCardPreview from './LessonCardPreview'
import PlanSummaryPanel from './PlanSummaryPanel'
import { useScan } from '../../core/hooks/useScan'
import { ScanDoor } from '../../core/hooks/scanFailureNote'
import QuickSuggestionButtons from './QuickSuggestionButtons'
import { buildMaterialsPrompt, openPrintWindow } from './generateMaterials'
import ChapterBookPicker from './ChapterBookPicker'
import PlannerSetupWizard from './PlannerSetupWizard'
import PlannerCompactSetup from './PlannerCompactSetup'
import PlannerChatDrawer from './PlannerChatDrawer'
import WeekFocusPanel from './WeekFocusPanel'
import PlanDayCards from './PlanDayCards'
import PlannerAddItemDialog from './PlannerAddItemDialog'
import { addCurriculumItemToPlan } from './curriculumDayItem'
import { editDraftDayItems } from './editDraftDayItems'
import StickyApplyBar from './StickyApplyBar'
import WatchLibraryPicker from '../watch/WatchLibraryPicker'
import { buildWatchDraftItem } from '../watch/watchDayItem'
import { writeWatchItemToDay } from '../watch/writeWatchItemToDay'
import { useWatchLibrary } from '../watch/useWatchLibrary'
import { clonePlanWithAdvancedLessons } from './repeatWeek.logic'
import { consumePlanAdjustment } from '../shelly-chat/stagePlanAdjustment'


/** Detect if an AI response looks like it was trying to return plan JSON (contains days/items structure). */
function looksLikePlanJson(text: string): boolean {
  return /["']days["']\s*:/.test(text) && /["']items["']\s*:/.test(text)
}

function photoLabelsToAssignments(labels: PhotoLabel[]): AssignmentCandidate[] {
  return labels.map((label) => {
    const extracted = label.extractedContent
    const workbookName = extracted?.workbookMatch?.workbookName ?? label.subjectBucket
    const lessonName = extracted
      ? `${extracted.lessonNumber ? `${extracted.workbookMatch?.unitLabel ?? 'lesson'} ${extracted.lessonNumber}` : label.lessonOrPages || 'Workbook page'}${extracted.topic && extracted.topic !== workbookName ? ` (${extracted.topic})` : ''}`
      : label.lessonOrPages || 'Workbook page'

    return {
      id: generateItemId(),
      subjectBucket: label.subjectBucket,
      workbookName,
      lessonName,
      estimatedMinutes: extracted?.estimatedMinutes || label.estimatedMinutes,
      difficultyCues: extracted?.difficulty ? [extracted.difficulty] : [],
      sourcePhotoId: label.artifactId,
      action: AssignmentAction.Keep,
    }
  })
}

/** Build a text description of photo context for inclusion in AI plan prompts. */
function buildPhotoContextSection(labels: PhotoLabel[]): string {
  const labelsWithContent = labels.filter((l) => l.extractedContent || l.lessonOrPages)
  if (labelsWithContent.length === 0) return ''

  const lines = ['Photos uploaded this session:']
  for (const label of labelsWithContent) {
    const ex = label.extractedContent
    if (ex?.workbookMatch) {
      const parts = [
        ex.workbookMatch.workbookName,
        ex.lessonNumber ? `${ex.workbookMatch.unitLabel} ${ex.lessonNumber} of ${ex.workbookMatch.totalUnits}` : null,
        ex.topic && ex.topic !== ex.workbookMatch.workbookName ? ex.topic : null,
        `~${ex.estimatedMinutes || label.estimatedMinutes} min`,
      ].filter(Boolean)
      lines.push(`- ${parts.join(', ')}`)
      if (ex.difficulty) {
        lines.push(`  Difficulty note: ${ex.difficulty}`)
      }
      if (ex.modifications) {
        lines.push(`  Suggested modification: ${ex.modifications}`)
      }
    } else {
      lines.push(`- ${label.subjectBucket}: ${label.lessonOrPages || 'workbook page'} (~${label.estimatedMinutes} min)`)
    }
  }
  lines.push('Please incorporate these specific materials into the plan.')
  return lines.join('\n')
}

const LIGHTER_WEEK_BUDGET_MULTIPLIER = 0.7
const TOUGH_WEEK_FIXED_MINUTES = 90

function formatSkillLabel(tag: string): string {
  const mapped = SKILL_TAG_MAP[tag]?.label
  if (mapped) return mapped
  const fallback = tag.split('.').pop() ?? tag
  return fallback
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

type MasteryCounts = { gotIt: number; working: number; stuck: number }
type PlannerMasterySummary = {
  rangeStart: string
  rangeEnd: string
  gotIt: string[]
  stillWorking: string[]
  needsFocus: string[]
  bySkillTag: Record<string, MasteryCounts>
}

export default function PlannerChatPage() {
  const familyId = useFamilyId()
  const { isEnabled } = useAIFeatureFlags()
  const { chat: aiChat, loading: aiLoading } = useAI()
  const { generate: generateActivity, loading: generateLoading } = useGenerateActivity()
  // UX-425: this page no longer chooses or adds a child — it reads the active
  // one. The shell's chip is the one control that changes it.
  const { children, activeChildId, activeChild, isLoading, loadFailed, childrenFamilyId } = useActiveChild()

  const navigate = useNavigate()
  const { profile } = useProfile()
  // Curation is a parent job — the inline vet-in + "Manage library" affordances
  // are gated to parents, exactly like the Settings Watch Library tab (FEAT-107).
  const isParent = profile === UserProfile.Parents
  // Keyed to the live day (FEAT-112): a phone-first tab is rarely closed, so the
  // planning week must not freeze at mount. `useTodayKey` refreshes on focus /
  // visibility / minute-tick, and the default rolls Friday and Saturday forward
  // so late-week planning targets the UPCOMING Mon–Fri, not the week that is
  // ending (FEAT-196 corrected Friday, which FEAT-112 left behind).
  const [todayKeyLive, refreshTodayKey] = useTodayKey()
  // FEAT-196: the parent's explicit This week / Next week pick, or `null` while
  // they have said nothing. `null` is deliberately NOT "they chose the default":
  // an untouched selector keeps tracking the clock, so a tab opened on Thursday
  // and used on Friday moves to next week by itself, exactly as the live
  // `weekRange` memo has always done.
  const [weekChoice, setWeekChoice] = useState<PlanningWeekChoice | null>(null)
  const planningWeek = useMemo(
    () => resolvePlanningWeek(weekChoice, parseDateYmd(todayKeyLive) ?? new Date()),
    [weekChoice, todayKeyLive],
  )
  // Every read and write on this page derives from `weekRange` — the conversation
  // doc id, the WeekPlan ref, the day cards' dates, Apply's target. Routing the
  // selection through that ONE memo is what makes "the parent picks a week and
  // Apply writes it" true by construction rather than by threading a second value
  // to twenty call sites and hoping none was missed.
  const weekRange = planningWeek.range
  const effectiveWeekChoice = planningWeek.choice
  /**
   * The selector's own option for the week containing TODAY, regardless of which
   * week the page is showing (UX-256). Taken from the selector's options rather
   * than recomputed, so it cannot become a second definition of "this week" —
   * and so the UX-256 notice reads the same `disabled` flag the toggle it names
   * is rendered with.
   */
  const liveWeekOption = planningWeek.options.find((o) => o.choice === 'this')
  const liveWeekStart = liveWeekOption?.range.start ?? weekRange.start
  /**
   * What a refusal's Ask AI button may carry with it (UX-273).
   *
   * **Bound to the transcript, not to the header.** The first cut derived this
   * from the live child and week on every render, which is a true description of
   * the HEADER and not of `messages`: a switch during the `await` of a free-form
   * reply installs the old refusal under the new labels, and the receiver cannot
   * see it because every field it re-checks agrees. So `usePlannerAskSource`
   * holds the scope the transcript was read or requested under, this page stamps
   * it at each of those two places, and the button is offered only while that
   * stamp still matches the live scope — at render AND at the tap. When it does
   * not, every link behaves exactly as UX-269 shipped.
   */
  const {
    live: liveAskSource,
    stampTranscript: stampAskSource,
    clearTranscript: clearAskSource,
    handoffSource: askHandoffSource,
    authorizeHandoff: authorizeAskHandoff,
  } = usePlannerAskSource({
    isParent,
    familyId,
    activeChildId,
    ...(activeChild?.name ? { childName: activeChild.name } : {}),
    weekStart: weekRange.start,
  })
  const chatEndRef = useRef<HTMLDivElement>(null)
  const autoSuggestTriggered = useRef(false)

  // State
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [snapshot, setSnapshot] = useState<SkillSnapshot | null>(null)
  const [hoursPerDay, setHoursPerDay] = useState(2.5)
  const [appBlocks] = useState<AppBlock[]>(defaultAppBlocks)
  const [photoLabels, setPhotoLabels] = useState<PhotoLabel[]>([])
  const [uploading, setUploading] = useState(false)
  const [currentDraft, setCurrentDraft] = useState<DraftWeeklyPlan | null>(null)
  /**
   * The parent's per-day Full / Light / Life picks (UX-261).
   *
   * Held **beside** `currentDraft`, not inside it, and persisted as its own
   * field on the conversation: a regenerate replaces the draft wholesale, and
   * these picks are hers — surviving a regenerate is the whole point of the
   * control. Empty means every day is Full.
   */
  const [dayTypes, setDayTypes] = useState<DayTypeConfig[]>([])
  const [adjustments, setAdjustments] = useState<AdjustmentIntent[]>([])
  // showPhotos state removed — photo upload now lives in setup phase accordion
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [applied, setApplied] = useState(false)
  // FEAT-111 P3: true once the parent edits the draft after generation (add a
  // video, remove/move an item, retime) — drives the "Plan changed — apply to
  // save" hint in the sticky apply bar. Cleared on (re)generate and on apply.
  const [planDirty, setPlanDirty] = useState(false)
  // FEAT-112 P4: set when Apply is blocked because the target week is entirely
  // in the past; drives the non-blaming "week already passed" dialog + the
  // one-tap forward-shift. `attempted` = the past week key, `shifted` = the
  // correct upcoming planning-week start to apply to instead.
  const [pastWeekBlock, setPastWeekBlock] = useState<{ attempted: string; shifted: string } | null>(null)
  const [snack, setSnack] = useState<{ text: string; severity: 'success' | 'error' | 'info' | 'warning'; action?: { label: string; onClick: () => void } } | null>(null)

  // Week plan state (theme/virtue/scripture/heartQuestion)
  const [weekPlan, setWeekPlan] = useState<WeekPlan | null>(null)
  // When true, render the setup card even if a draft exists (used by "← Edit setup")
  const [forceSetup, setForceSetup] = useState(false)
  const phase = useMemo<'setup' | 'review' | 'active'>(() => {
    if (applied) return 'active'
    if (forceSetup) return 'setup'
    if (weekPlan && currentDraft) return 'review'
    return 'setup'
  }, [weekPlan, currentDraft, applied, forceSetup])
  // Confirmation dialog state
  const [confirmNewPlan, setConfirmNewPlan] = useState(false)
  /** UX-232: the curriculum row a just-removed draft row named, while the offer is open. */
  const [removedItemFollowUp, setRemovedItemFollowUp] = useState<RemovedItemFollowUp | null>(null)

  // Prior-plan detection: distinguishes first-visit user (full wizard) from returning user (compact setup)
  const [hasPriorPlan, setHasPriorPlan] = useState<boolean | null>(null)
  const [lastPlanDraft, setLastPlanDraft] = useState<DraftWeeklyPlan | null>(null)
  /**
   * UX-256: whether the week CONTAINING today already has an applied plan.
   *
   * Read off the prior-plan query below — the same five most-recent conversation
   * docs, no extra Firestore read — because this only ever decides whether one
   * orienting sentence renders. A false negative (the live week's doc fell
   * outside those five) shows nothing, which is the safe direction: the rule is
   * that the page never says a plan exists when it might not.
   */
  const [liveWeekApplied, setLiveWeekApplied] = useState(false)
  /** The UX-256 sentence, or `null` when any of its four conditions fails. */
  const liveWeekNotice = liveWeekAppliedNotice({
    liveWeek: liveWeekOption,
    resolvedChoice: effectiveWeekChoice,
    explicitChoice: weekChoice,
    liveWeekApplied,
  })
  const [repeatingWeek, setRepeatingWeek] = useState(false)
  // Workbook chips: workbooks the user has toggled OFF for this week.
  const [excludedWorkbookIds, setExcludedWorkbookIds] = useState<Set<string>>(new Set())


  // Generate activity state
  const [generatingItemId, setGeneratingItemId] = useState<string | null>(null)
  const [generatedActivity, setGeneratedActivity] = useState<GeneratedActivity | null>(null)
  const [generatedPlanItem, setGeneratedPlanItem] = useState<DraftPlanItem | null>(null)
  const [lessonCardSaved, setLessonCardSaved] = useState(false)
  const [lessonCardSaving, setLessonCardSaving] = useState(false)
  const [printingMaterials, setPrintingMaterials] = useState(false)

  // Scan hook for workbook page analysis
  const {
    scan: runScan,
    recordAction: recordScanAction,
    scanResult: scanRecord,
    scanning: scanLoading,
    error: scanError,
    clearScan,
  } = useScan(ScanDoor.Planner)

  // Setup wizard state
  const [setupComplete, setSetupComplete] = useState(false)
  const [weekEnergy, setWeekEnergy] = useState<'full' | 'lighter' | 'mvd'>('full')
  const [readAloudBook, setReadAloudBook] = useState('')
  const [readAloudChapters, setReadAloudChapters] = useState('')
  const [weekNotes, setWeekNotes] = useState('')

  // Pending plan adjustment handed off from Shelly chat (chunk 2A/2). Consumed
  // once per child on load: preloaded into the generation context (weekNotes) +
  // surfaced as a banner, then the inbox doc is cleared. The chat stages it; the
  // planner still requires Shelly to review + lock in via the existing flow —
  // nothing here auto-applies, and the planner never reads back a stale brief.
  const [pendingAdjustment, setPendingAdjustment] = useState<PendingPlanAdjustment | null>(null)
  const consumedAdjustmentChildIds = useRef<Set<string>>(new Set())

  // Chapter book library + selection
  const [chapterBooks, setChapterBooks] = useState<ChapterBook[]>([])
  const [chapterBooksLoading, setChapterBooksLoading] = useState(true)
  const [chapterBooksLoadError, setChapterBooksLoadError] = useState(false)
  const [selectedBook, setSelectedBook] = useState<ChapterBook | null>(null)
  const [bookProgress, setBookProgress] = useState<BookProgress | null>(null)

  // Per-subject default time overrides (minutes per day)
  const [subjectTimeDefaults, setSubjectTimeDefaults] = useState<SubjectTimeDefaults>({})
  const [generatingWeek, setGeneratingWeek] = useState(false)
  const [masterySummary, setMasterySummary] = useState<PlannerMasterySummary | null>(null)

  // Activity configs → routine text (replaces old free-text dailyRoutine)
  const { configs: activityConfigs, loading: activityConfigsLoading, error: activityConfigsError, deleteConfig, markComplete } = useActivityConfigs(activeChildId ?? '')
  const dailyRoutine = useMemo(
    () => activityConfigsToRoutineText(activityConfigs),
    [activityConfigs],
  )
  const workbookConfigs = useMemo<WorkbookConfig[]>(
    () =>
      activityConfigs
        .filter((cfg) => cfg.type === 'workbook' && !cfg.completed)
        .map((cfg) => ({
          id: cfg.id,
          childId: cfg.childId === 'both' ? activeChildId ?? '' : cfg.childId,
          name: cfg.name,
          subjectBucket: cfg.subjectBucket,
          totalUnits: cfg.totalUnits ?? 0,
          currentPosition: cfg.currentPosition ?? 0,
          unitLabel: cfg.unitLabel ?? 'lesson',
          targetFinishDate: '',
          schoolDaysPerWeek: 5,
          defaultMinutes: cfg.defaultMinutes,
          curriculum: cfg.curriculumMeta,
          completed: cfg.completed,
          completedDate: cfg.completedDate,
          createdAt: cfg.createdAt,
          updatedAt: cfg.updatedAt,
        })),
    [activityConfigs, activeChildId],
  )

  // Adjust hoursPerDay based on energy selection and routine total.
  //
  // UX-206 is NOT wired here — deliberately, see `routineDailyBudgetMinutes`.
  // Lowering this number alone makes the app LESS coherent, not more: the AI
  // path never reads it (`buildPlannerPrompt` re-derives its own unweighted
  // `routineMinutesTotal`), so only the header chip would move and it would then
  // disagree with the day cards; and the local generator's overflow trimmer only
  // removes `choose` items, so a lower budget leaves must-do routine items
  // overflowing a day they cannot be trimmed out of. Weighting the budget
  // requires cadence to reach day CONSTRUCTION, which is the owner-led redesign.
  useEffect(() => {
    const routineTotal = parseRoutineTotalMinutes(dailyRoutine)
    if (weekEnergy === 'full') {
      setHoursPerDay(routineTotal > 0 ? Math.round((routineTotal / 60) * 10) / 10 : 3)
    } else if (weekEnergy === 'lighter') {
      setHoursPerDay(routineTotal > 0 ? Math.round((routineTotal * LIGHTER_WEEK_BUDGET_MULTIPLIER / 60) * 10) / 10 : 2)
    } else {
      setHoursPerDay(TOUGH_WEEK_FIXED_MINUTES / 60)
    }
  }, [weekEnergy, dailyRoutine])

  const conversationDocId = useMemo(
    () => (activeChildId ? plannerConversationDocId(weekRange.start, activeChildId) : ''),
    [weekRange.start, activeChildId],
  )

  // Load chapter book library
  useEffect(() => {
    setChapterBooksLoading(true)
    setChapterBooksLoadError(false)
    void getDocs(chapterBooksCollection()).then((snap) => {
      const books = snap.docs.map((d) => ({ ...d.data(), id: d.id }))
      books.sort((a, b) => a.title.localeCompare(b.title))
      setChapterBooks(books)
    }).catch((err) => {
      console.warn('Failed to load chapter book library:', err)
      setChapterBooksLoadError(true)
    }).finally(() => {
      setChapterBooksLoading(false)
    })
  }, [])

  // Load planner defaults (family-level) and initialize selectedBook from readAloudBookId
  const plannerDefaultsBookIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (!familyId) return
    const settingsRef = doc(db, `families/${familyId}/settings/plannerDefaults`)
    void getDoc(settingsRef).then((snap) => {
      if (snap.exists()) {
        const data = snap.data()
        if (data.weekEnergy) setWeekEnergy(data.weekEnergy)
        if (data.readAloudBook) setReadAloudBook(data.readAloudBook)
        if (data.readAloudChapters) setReadAloudChapters(data.readAloudChapters)
        if (data.readAloudBookId) plannerDefaultsBookIdRef.current = data.readAloudBookId as string
      }
    })
  }, [familyId])

  // Initialize selectedBook once chapterBooks are loaded and plannerDefaults has been read
  useEffect(() => {
    if (chapterBooks.length === 0 || !plannerDefaultsBookIdRef.current) return
    const match = chapterBooks.find((b) => b.id === plannerDefaultsBookIdRef.current)
    if (match) {
      setSelectedBook(match)
      setReadAloudBook(match.title)
      plannerDefaultsBookIdRef.current = null // Only initialize once
    }
  }, [chapterBooks])

  // Load BookProgress for selected book + active child
  useEffect(() => {
    if (!familyId || !activeChildId || !selectedBook) {
      setBookProgress(null)
      return
    }
    const progressId = bookProgressDocId(activeChildId, selectedBook.id)
    const progressRef = doc(bookProgressCollection(familyId), progressId)
    void getDoc(progressRef).then((snap) => {
      if (snap.exists()) {
        setBookProgress({ ...snap.data(), id: snap.id })
      } else {
        setBookProgress(null)
      }
    })
  }, [familyId, activeChildId, selectedBook])

  // When selectedBook changes, sync legacy readAloudBook field and clear chapters
  const handleSelectedBookChange = useCallback((book: ChapterBook | null) => {
    setSelectedBook(book)
    if (book) {
      setReadAloudBook(book.title)
      setReadAloudChapters('')
    } else {
      setReadAloudBook('')
      setReadAloudChapters('')
    }
  }, [])

  // When a new book is added via ChapterBookPicker, include it in the local library list
  const handleBookAdded = useCallback((book: ChapterBook) => {
    setChapterBooks((prev) => {
      if (prev.some((b) => b.id === book.id)) return prev
      const next = [...prev, book]
      next.sort((a, b) => a.title.localeCompare(b.title))
      return next
    })
  }, [])

  // AI title lookup for the "Add a new book" form — pre-fills the form fields.
  const handleLookupBook = useCallback(
    async (title: string): Promise<BookLookupResult | null> => {
      if (!activeChildId) return null
      const age = activeChild ? deriveChildAge(activeChild) : null
      const result = await aiChat({
        familyId,
        childId: activeChildId,
        taskType: TaskType.BookLookup,
        messages: [
          {
            role: 'user',
            content: JSON.stringify({
              title,
              childName: activeChild?.name,
              ...(age != null ? { childAge: age } : {}),
            }),
          },
        ],
      })
      if (!result?.message) return null
      try {
        return JSON.parse(result.message) as BookLookupResult
      } catch {
        return null
      }
    },
    [aiChat, familyId, activeChildId, activeChild],
  )

  // dailyRoutine is now derived from activity configs (already filtered for completed)
  // No need to filter for completed programs — activity configs handle that via `completed` flag
  const filteredDailyRoutine = dailyRoutine
  const filteredAppBlocks = useMemo(
    () => {
      const completed = snapshot?.completedPrograms ?? []
      if (!completed.length) return appBlocks
      return appBlocks.filter(block => {
        const blockLower = block.label.toLowerCase().replace(/[^a-z0-9]/g, '')
        return !completed.some(prog => {
          const progLower = prog.toLowerCase().replace(/[^a-z0-9]/g, '')
          return blockLower.includes(progLower)
        })
      })
    },
    [appBlocks, snapshot?.completedPrograms],
  )

  // ── UX-261: the day types, as a control rather than a request ──────────────
  //
  // `shapeDraft` wraps `ensureEvaluationItems` and is called at EVERY site that
  // produces a draft — the AI plan, the truncation-repair fill, the local
  // fallback, the aggressive recovery parse, both adjustment regenerates and the
  // repeat-week clone. It replaced `ensureEvaluationItems` by name at all of
  // them, so a future generation path that forgets this is a path that also
  // forgot the evaluation items, which is a much louder bug.
  //
  // This is the mechanism. `dayTypeSection` below merely tells the model, and it
  // is composed FIRST so it sits above `buildPlannerPrompt`'s `YOUR #1 JOB` /
  // `Every day MUST include ALL of these activities` block — the owner's fenced
  // "Tuesday and Thursday are packing days" was sent correctly and lost to
  // exactly those capitals, and moving a sentence is not what fixed it.
  //
  // Reversibility is `applyDayTypeToDay`'s job, not this one's: each day carries
  // its own pre-shape items (`DraftDayPlan.setAsideItems`) INSIDE the draft, so
  // it is persisted with the conversation and re-keyed with it. An earlier fix
  // held that in page state and Codex round 2 was right that it could not
  // survive a reload and could leak another week's items across a re-key.
  const shapeDraft = useCallback(
    (plan: DraftWeeklyPlan): DraftWeeklyPlan =>
      enforceDayTypes(ensureEvaluationItems(plan), dayTypes, filteredAppBlocks),
    [dayTypes, filteredAppBlocks],
  )

  const dayTypeSection = useMemo(() => buildDayTypeSection(dayTypes), [dayTypes])

  // Load per-child subject time defaults
  useEffect(() => {
    if (!familyId || !activeChildId) {
      setSubjectTimeDefaults({})
      return
    }
    const childSettingsRef = doc(db, `families/${familyId}/settings/plannerDefaults_${activeChildId}`)
    void getDoc(childSettingsRef).then((snap) => {
      if (snap.exists() && snap.data().subjectTimeDefaults) {
        setSubjectTimeDefaults(snap.data().subjectTimeDefaults as SubjectTimeDefaults)
      } else {
        setSubjectTimeDefaults({})
      }
    })
  }, [familyId, activeChildId])

  // Consume a pending plan-adjustment brief handed off from Shelly chat (chunk
  // 2A/2). Apply-once per child: a ref guard makes the StrictMode double-invoke a
  // no-op, and `consumePlanAdjustment` deletes the inbox doc so a refresh or
  // child-switch can't replay it. The brief is folded into weekNotes (so it
  // flows into the AI generation context) and surfaced as a banner + snack; the
  // planner never writes the plan from this — Shelly reviews and locks in via
  // the existing flow.
  useEffect(() => {
    if (!familyId || !activeChildId) return
    if (consumedAdjustmentChildIds.current.has(activeChildId)) return
    consumedAdjustmentChildIds.current.add(activeChildId)
    const childId = activeChildId
    void consumePlanAdjustment(familyId, childId).then((adj) => {
      if (!adj) return
      setPendingAdjustment(adj)
      setWeekNotes((prev) => {
        const line = `Proposed adjustment from Shelly chat: ${adj.summary}${
          adj.rationale ? ` — because ${adj.rationale}` : ''
        }`
        return prev ? `${prev}\n${line}` : line
      })
      setSnack({ text: 'Loaded a proposed adjustment from your chat', severity: 'info' })
    })
  }, [familyId, activeChildId])

  // Detect whether this child has any prior planner conversation (drives compact vs full setup).
  // Also fetch the most recent prior week's draft so "Repeat Last Week" can clone it.
  useEffect(() => {
    if (!familyId || !activeChildId) {
      setHasPriorPlan(null)
      setLastPlanDraft(null)
      setLiveWeekApplied(false)
      return
    }
    setHasPriorPlan(null)
    setLastPlanDraft(null)
    setLiveWeekApplied(false)
    const q = query(
      plannerConversationsCollection(familyId),
      where('childId', '==', activeChildId),
      orderBy('weekKey', 'desc'),
      fsLimit(5),
    )
    // Codex P2 on PR #1795: this is a one-shot `getDocs`, not a subscription, so
    // nothing used to stop a slow answer for the PREVIOUS child from landing
    // after the effect had already re-run for a new one. Whichever request
    // resolved last won, and every value below is child-scoped — `hasPriorPlan`
    // picks the wizard or the compact card, `lastPlanDraft` is what "Repeat Last
    // Week" would clone, and `liveWeekApplied` (UX-256) is a sentence claiming a
    // child's current week is applied. Switching from a child with an applied
    // week to one without could leave that sentence on screen for a week that
    // was never planned, which is precisely the thing that notice must never
    // say. The cleanup flag drops an obsolete answer instead of writing it.
    let cancelled = false
    void getDocs(q).then((snap) => {
      if (cancelled) return
      const priorDocs = snap.docs.filter((d) => d.data().weekKey !== weekRange.start)
      setHasPriorPlan(priorDocs.length > 0)
      const withDraft = priorDocs.find((d) => {
        const data = d.data() as PlannerConversation
        return !!data.currentDraft && (data.currentDraft.days?.length ?? 0) > 0
      })
      setLastPlanDraft(withDraft ? ((withDraft.data() as PlannerConversation).currentDraft ?? null) : null)
      // UX-256: read from ALL five docs, not `priorDocs` — the live week is
      // "prior" only when the page is showing the next one, which is exactly the
      // case the notice exists for.
      const liveDoc = snap.docs.find((d) => d.data().weekKey === liveWeekStart)
      setLiveWeekApplied(
        (liveDoc?.data() as PlannerConversation | undefined)?.status ===
          PlannerConversationStatus.Applied,
      )
    }).catch(() => {
      if (cancelled) return
      setHasPriorPlan(false)
      setLastPlanDraft(null)
      setLiveWeekApplied(false)
    })
    return () => {
      cancelled = true
    }
  }, [familyId, activeChildId, weekRange.start, liveWeekStart])

  // Load existing conversation
  useEffect(() => {
    if (!conversationDocId || !activeChildId) {
      // Nothing on screen is provably anyone's, so no refusal may carry a
      // question (UX-273's source rail).
      clearAskSource()
      return
    }
    // FEAT-112 follow-up: the planning week (or child) changed, so `weekRange`
    // and `conversationDocId` re-keyed. Clear the previous context's week-scoped
    // state before (re)subscribing — otherwise, when the new week's doc is absent
    // (the common "haven't planned next week yet" case), the snapshot handler's
    // `exists()` guard does nothing and the old week's draft/applied plan lingers,
    // relabeled with the new week's dates or falsely reported as already active.
    // The snapshot repopulates from the doc when it exists. (On first mount these
    // already hold their initial values, so this is a no-op there.)
    setMessages([])
    setCurrentDraft(null)
    setDayTypes([])
    setApplied(false)
    setSetupComplete(false)
    // The scope this subscription belongs to, captured once. Everything it
    // installs is stamped with THIS — never with whatever is live when a
    // callback happens to land (UX-273's source rail).
    const source = liveAskSource
    stampAskSource(source)
    let cancelled = false
    const ref = doc(plannerConversationsCollection(familyId), conversationDocId)
    const unsubscribe = onSnapshot(ref, (snap) => {
      if (cancelled) return
      if (snap.exists()) {
        const data = snap.data()
        setMessages(data.messages)
        stampAskSource(source)
        setHoursPerDay(data.availableHoursPerDay)
        if (data.currentDraft) setCurrentDraft(data.currentDraft)
        // UX-261: absent on every week planned before this field existed, and on
        // every week the parent never touched the control on — both read as
        // "every day Full", which is what `[]` means here.
        setDayTypes(data.dayTypes ?? [])
        if (data.status === PlannerConversationStatus.Applied) setApplied(true)
        if (data.messages.length > 0) {
          setSetupComplete(true)
        }
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [familyId, conversationDocId, activeChildId, liveAskSource, stampAskSource, clearAskSource])

  /**
   * Load skill snapshot.
   *
   * UX-337's shape one page over — UX-334, **RESET.** The `if (snap.exists())`
   * was written to avoid clobbering a loaded snapshot with an empty one, and
   * what it also did was make the listener *replace-only*: a child with no
   * `skillSnapshots` document, or one whose read fails, left the PREVIOUS
   * child's snapshot in `snapshot` — and `snapshot` is a prompt input. It
   * reaches `buildPlannerPrompt` through the `inputs` object at every one of
   * the three generate paths, so a week could be planned for one boy against
   * his brother's working levels and priority skills, with nothing on screen
   * saying so.
   *
   * A missing document and a failed read both clear it, and that is deliberate
   * rather than lazy: the `useBusinessGoal` lesson (UX-329, Codex round 5) is
   * that a failed read is not an affirmative empty result, and the two are kept
   * apart wherever the answer is *rendered*. Here the answer is *sent* — the
   * only two outcomes available are "plan with this child's snapshot" and
   * "plan with no snapshot", and planning with the wrong child's is not one of
   * them. So both clear, and the prompt degrades to the no-snapshot shape it
   * already handles for a family that has never filled one in.
   *
   * The other two values this census row names were checked and need nothing:
   * `weekPlan` is keyed on `weekRange.start` alone — a week document is the
   * family's, not a child's — and `hoursPerDay` re-derives on every child
   * change already, since `dailyRoutine` is filtered by `activeChildId`.
   */
  useEffect(() => {
    if (!activeChildId) {
      setSnapshot(null)
      return
    }
    const ref = doc(skillSnapshotsCollection(familyId), activeChildId)
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        setSnapshot(snap.exists() ? { ...snap.data(), id: snap.id } : null)
      },
      () => setSnapshot(null),
    )
    return unsubscribe
  }, [familyId, activeChildId])

  // Check for recent evaluation sessions (for nudge suppression)
  const [recentEvalDate, setRecentEvalDate] = useState<string | null>(null)
  useEffect(() => {
    if (!activeChildId) {
      setRecentEvalDate(null)
      return
    }
    const q = query(
      evaluationSessionsCollection(familyId),
      where('childId', '==', activeChildId),
      orderBy('evaluatedAt', 'desc'),
      fsLimit(1),
    )
    void getDocs(q).then((snap) => {
      if (!snap.empty) {
        const latest = snap.docs[0].data()
        setRecentEvalDate(latest.evaluatedAt)
      } else {
        setRecentEvalDate(null)
      }
    })
  }, [familyId, activeChildId])

  // Load recent mastery states from last 2 weeks of day logs for active child
  useEffect(() => {
    if (!activeChildId) {
      setMasterySummary(null)
      return
    }

    const end = new Date()
    const start = new Date(end)
    start.setDate(end.getDate() - 13)
    const rangeStart = formatDateYmd(start)
    const rangeEnd = formatDateYmd(end)
    const daysQuery = query(
      daysCollection(familyId),
      where('date', '>=', rangeStart),
      where('date', '<=', rangeEnd),
    )

    void getDocs(daysQuery).then((snap) => {
      const bySkillTag: Record<string, MasteryCounts> = {}
      for (const docSnap of snap.docs) {
        const day = docSnap.data() as DayLog
        if (day.childId !== activeChildId) continue
        for (const item of day.checklist ?? []) {
          if (!item.mastery || !item.skillTags || item.skillTags.length === 0) continue
          for (const tag of item.skillTags) {
            const counts = bySkillTag[tag] ?? { gotIt: 0, working: 0, stuck: 0 }
            if (item.mastery === 'got-it') counts.gotIt += 1
            else if (item.mastery === 'working') counts.working += 1
            else if (item.mastery === 'stuck') counts.stuck += 1
            bySkillTag[tag] = counts
          }
        }
      }

      const gotIt: string[] = []
      const stillWorking: string[] = []
      const needsFocus: string[] = []
      for (const [tag, counts] of Object.entries(bySkillTag)) {
        if (counts.gotIt >= 3) gotIt.push(tag)
        else if (counts.stuck >= 2) needsFocus.push(tag)
        else stillWorking.push(tag)
      }

      setMasterySummary({
        rangeStart,
        rangeEnd,
        gotIt: gotIt.sort(),
        stillWorking: stillWorking.sort(),
        needsFocus: needsFocus.sort(),
        bySkillTag,
      })
    }).catch(() => {
      setMasterySummary(null)
    })
  }, [familyId, activeChildId])

  const masteryPromptContext = useMemo(() => {
    if (!masterySummary) return ''
    const formatSkillLabel = (tag: string) => {
      const mapped = SKILL_TAG_MAP[tag]?.label
      if (mapped) return mapped
      const fallback = tag.split('.').pop() ?? tag
      return fallback
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
    }
    const formatTags = (tags: string[]) =>
      tags
        .slice(0, 8)
        .map((tag) => formatSkillLabel(tag))
        .join(', ') || 'none'

    return [
      `Recent checklist mastery summary (${masterySummary.rangeStart} to ${masterySummary.rangeEnd}):`,
      `- Needs focus (stuck >=2): ${formatTags(masterySummary.needsFocus)}`,
      `- Still working: ${formatTags(masterySummary.stillWorking)}`,
      `- Got it / skip candidates (got-it >=3): ${formatTags(masterySummary.gotIt)}`,
      'Use this to prioritize "needs focus", keep "still working" in rotation, and reduce or review-only "got it" skills.',
    ].join('\n')
  }, [masterySummary])

  // ── FEAT-198: what the parent actually asked for ───────────────────────────
  // Her setup note plus every turn she typed herself, accumulated in order —
  // "less math this week" and a later "add a nature walk Thursday" must BOTH
  // reach the model. `buildPlannerRequestSection` fences it; every AI plan call
  // below sends it as the LAST section, after the planner prompt and its
  // context blocks, so the most authoritative thing the model reads is her
  // request rather than a generic block of baselines.
  const parentRequestAsks = useMemo(
    () => collectPlannerRequestAsks({ weekNotes, messages }),
    [weekNotes, messages],
  )
  const parentRequestSection = useMemo(
    () => buildPlannerRequestSection(parentRequestAsks),
    [parentRequestAsks],
  )
  /** One honest line naming what was SENT — never a claim the plan honoured it. */
  const shapedByLine = useMemo(() => formatShapedByLine(parentRequestAsks), [parentRequestAsks])

  const masteryReviewLine = useMemo(() => {
    if (!masterySummary) return ''
    const formatSkillLabel = (tag: string) => {
      const mapped = SKILL_TAG_MAP[tag]?.label
      if (mapped) return mapped
      const fallback = tag.split('.').pop() ?? tag
      return fallback
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
    }
    const short = (tags: string[]) =>
      tags.slice(0, 2).map((tag) => formatSkillLabel(tag)).join(', ')
    const hasFocus = masterySummary.needsFocus.length > 0
    const hasSkip = masterySummary.gotIt.length > 0
    if (!hasFocus && !hasSkip) return ''
    const parts: string[] = []
    if (hasFocus) parts.push(`Focus: ${short(masterySummary.needsFocus)}`)
    if (hasSkip) parts.push(`Skip candidates: ${short(masterySummary.gotIt)}`)
    return parts.join(' · ')
  }, [masterySummary])

  // FEAT-72: snapshot priority tags target the parse-time catalog-tag backfill
  // (parseAIResponse) so AI-plan items land on tags the FEAT-68/69 re-test bridge
  // can map. Empty is fine — the backfill still stamps subject-default tags.
  const prioritySkillTags = useMemo(
    () => snapshot?.prioritySkills.map((s) => s.tag) ?? [],
    [snapshot],
  )

  // Load week plan (theme/virtue/scripture/heartQuestion)
  const weekPlanRef = useMemo(
    () => doc(weeksCollection(familyId), weekRange.start),
    [familyId, weekRange.start],
  )

  useEffect(() => {
    const unsubscribe = onSnapshot(weekPlanRef, async (snap) => {
      if (snap.exists()) {
        setWeekPlan(snap.data() as WeekPlan)
      } else {
        const defaultPlan: WeekPlan = {
          startDate: weekRange.start,
          endDate: weekRange.end,
          theme: '',
          virtue: '',
          scriptureRef: '',
          heartQuestion: '',
          tracks: [],
          flywheelPlan: '',
          buildLab: { title: '', materials: [], steps: [] },
          childGoals: children.map((c) => ({ childId: c.id, goals: [] })),
        }
        await setDoc(weekPlanRef, defaultPlan)
      }
    })
    return unsubscribe
  }, [weekPlanRef, weekRange.start, weekRange.end, children])

  const debouncedWriteWeekField = useDebounce(
    (field: string, value: string) => {
      void updateDoc(weekPlanRef, { [field]: value })
    },
    800,
  )

  const updateWeekField = useCallback(
    (field: keyof WeekPlan, value: string) => {
      if (!weekPlan) return
      setWeekPlan({ ...weekPlan, [field]: value })
      debouncedWriteWeekField(field, value)
    },
    [weekPlan, debouncedWriteWeekField],
  )

  // ── The read-aloud's Curriculum row (FEAT-243 / UX-470) ──────────────────
  // Owner decision 2026-10-27: picking a read-aloud adds it to Curriculum. The
  // pick in the review phase is a draft, so the row lands when the week is
  // APPLIED (an abandoned draft leaves nothing behind) — or when the book is
  // changed on an already-applied week, where this page writes the week's
  // `readAloudBookId` directly. Every path goes through the ONE create-only
  // writer; an existing row (renamed, re-timed, finished) is never touched.
  const [addingReadAloud, setAddingReadAloud] = useState(false)
  const ensureReadAloudRow = useCallback(
    async (book: ChapterBook): Promise<'created' | 'exists' | 'not-permitted' | 'failed'> => {
      if (!familyId) return 'failed'
      try {
        const result = await ensureReadAloudConfig({ familyId, book, canEdit: isParent })
        return result.status
      } catch (err) {
        console.error('[ReadAloud] Failed to add the read-aloud to Curriculum', err)
        return 'failed'
      }
    },
    [familyId, isParent],
  )
  const handleAddReadAloudRow = useCallback(async () => {
    if (!selectedBook) return
    setAddingReadAloud(true)
    const status = await ensureReadAloudRow(selectedBook)
    setAddingReadAloud(false)
    if (status === 'failed') setSnack({ text: READ_ALOUD_ADD_FAILED, severity: 'warning' })
    else if (status !== 'not-permitted') {
      setSnack({ text: readAloudAddedLine(selectedBook.title, status === 'created'), severity: 'success' })
    }
  }, [selectedBook, ensureReadAloudRow])
  const readAloudRowExists = selectedBook
    ? activityConfigs.some((config) => config.id === readAloudConfigDocId(selectedBook.id))
    : false
  // Offered only once the list has actually been read: an unread list is not an
  // empty one, and "Add" over a row that exists would be a claim about nothing.
  const showReadAloudAdd = Boolean(
    isParent && selectedBook && !activityConfigsLoading && !activityConfigsError && !readAloudRowExists,
  )
  const earlierReadAloudRows = useMemo(
    () => (applied && isParent && selectedBook ? openEarlierReadAloudRows(activityConfigs, selectedBook.id) : []),
    [applied, isParent, selectedBook, activityConfigs],
  )
  const handleFinishEarlierReadAloud = useCallback(
    async (config: { id: string; name: string }) => {
      if (!isParent) return
      try {
        // The existing mark-complete path — the same write as Curriculum's ⋮.
        await markComplete(config.id)
        setSnack({ text: earlierReadAloudDone(config), severity: 'success' })
      } catch (err) {
        console.error('[ReadAloud] Failed to mark an earlier read-aloud finished', err)
        setSnack({ text: earlierReadAloudFailed(config), severity: 'warning' })
      }
    },
    [isParent, markComplete],
  )

  // Persist book change to plannerDefaults + weekPlan (used in review/active phases)
  const handleBookChangeAndPersist = useCallback((book: ChapterBook | null) => {
    handleSelectedBookChange(book)
    // Persist to plannerDefaults
    void setDoc(doc(db, `families/${familyId}/settings/plannerDefaults`), {
      readAloudBook: book?.title ?? '',
      readAloudBookId: book?.id ?? null,
      updatedAt: new Date().toISOString(),
    }, { merge: true })
    // If plan is already applied, also update the week document
    if (applied) {
      void updateDoc(weekPlanRef, {
        ...(book ? { readAloudBookId: book.id } : { readAloudBookId: null }),
      })
      // FEAT-243: on an applied week this IS the week's read-aloud now, so it
      // gets its Curriculum row exactly as an Apply would give it one.
      if (book) {
        void ensureReadAloudRow(book).then((status) => {
          if (status === 'failed') setSnack({ text: READ_ALOUD_ADD_FAILED, severity: 'warning' })
        })
      }
    }
  }, [handleSelectedBookChange, familyId, applied, weekPlanRef, ensureReadAloudRow])

  // Add welcome message on first load when child is selected (only after setup wizard is complete)
  useEffect(() => {
    if (!activeChildId || messages.length > 0 || !setupComplete) return
    const welcomeParts = [
      `Planning week of ${weekRange.start} for ${activeChild?.name ?? 'your child'}.`,
    ]
    if (snapshot && snapshot.prioritySkills.length > 0) {
      welcomeParts.push(
        `\nSkill focus: ${snapshot.prioritySkills.map((s) => `${s.label} (${s.level})`).join(', ')}.`,
      )
    }
    welcomeParts.push('\nUpload workbook photos and label them, or type assignments. I\'ll build your week plan.')

    const welcomeMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.Assistant,
      text: welcomeParts.join(''),
      createdAt: new Date().toISOString(),
    }
    setMessages([welcomeMsg])
  }, [activeChildId, snapshot, weekRange.start, activeChild?.name, messages.length, setupComplete])

  // Auto-scroll on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Auto-suggest weekly focus: skip regeneration if focus was generated this week
  useEffect(() => {
    if (!weekPlan || !activeChildId || setupComplete) return
    if (autoSuggestTriggered.current) return

    const isEmpty = !weekPlan.theme && !weekPlan.virtue && !weekPlan.scriptureRef && !weekPlan.heartQuestion
    const focusAge = weekPlan.focusGeneratedAt
      ? Date.now() - new Date(weekPlan.focusGeneratedAt).getTime()
      : Infinity
    const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000
    const isStale = focusAge > SEVEN_DAYS

    // If focus already exists and is fresh, no auto-trigger needed — wizard will reuse it
    if (!isEmpty && !isStale) {
      autoSuggestTriggered.current = true
      return
    }
  }, [weekPlan, activeChildId, setupComplete])

  // Persist conversation (draft is saved server-side to plannerConversations and
  // restored on reload). FEAT-110: every caller invokes this fire-and-forget
  // (`void persistConversation(...)`), so a rejecting read here would reach the
  // app-root ErrorBoundary's global unhandledrejection listener and crash the
  // page. Mobile backgrounds the tab mid-generation → the socket drops → the
  // pre-write `getDoc` rejects with the transient offline code. We retry that
  // read through a reconnect, and on exhaustion swallow it with an honest,
  // non-crashing notice (the draft stays in client state and re-persists on the
  // next turn). Genuine faults (permission-denied, etc.) still rethrow → boundary.
  const persistConversation = useCallback(
    // FEAT-112 follow-up: `target` overrides the doc id + weekKey so a
    // forward-shifted apply persists the applied conversation under the SHIFTED
    // week (not the stale one it was drafted in). Omitted everywhere else → the
    // live `conversationDocId` / `weekRange.start`, unchanged.
    async (updates: Partial<PlannerConversation>, target?: { docId: string; weekKey: string }) => {
      const docId = target?.docId ?? conversationDocId
      const weekKey = target?.weekKey ?? weekRange.start
      if (!activeChildId || !docId) return
      const ref = doc(plannerConversationsCollection(familyId), docId)
      try {
        const snap = await withTransientRetry(() => getDoc(ref))
        const now = new Date().toISOString()
        if (snap.exists()) {
          await setDoc(ref, { ...snap.data(), ...updates, updatedAt: now })
        } else {
          const conversation: PlannerConversation = {
            childId: activeChildId,
            weekKey,
            status: PlannerConversationStatus.Draft,
            messages: [],
            availableHoursPerDay: hoursPerDay,
            appBlocks: filteredAppBlocks,
            assignments: [],
            createdAt: now,
            updatedAt: now,
            ...updates,
          }
          await setDoc(ref, conversation)
        }
      } catch (err) {
        if (err instanceof TransientConnectivityError) {
          // The read-modify-write's pre-read can't complete offline (reads reject;
          // they don't queue). But a merge WRITE still enters the Firestore SDK's
          // in-memory mutation queue and flushes on the next reconnect — so we
          // don't drop the draft, we queue it, honoring the "will sync" notice.
          // (This app uses the default in-memory cache, so a same-session reconnect
          // syncs; surviving a hard reload/eviction before reconnect is the deferred
          // durable-draft work — the draft also stays in React state meanwhile.)
          const now = new Date().toISOString()
          void setDoc(ref, { ...updates, updatedAt: now }, { merge: true }).catch(
            (writeErr) => console.warn('[Planner] Queued conversation save failed', writeErr),
          )
          console.warn('[Planner] Conversation read offline — queued a merge write to sync on reconnect', err)
          setSnack({
            text: 'You went offline — your draft is saved here and will sync when you reconnect.',
            severity: 'info',
          })
          return
        }
        throw err
      }
    },
    [familyId, conversationDocId, activeChildId, weekRange.start, hoursPerDay, filteredAppBlocks],
  )

  /**
   * Set one day's type, re-shape the draft on screen, and persist the pick
   * (UX-261).
   *
   * **Parent capability, checked at the write and not only in the UI** — the
   * FEAT-133 lesson: `/planner/chat` sits outside `RequireParent`, so a kid
   * profile can reach this page by URL. `PlanDayCards` also withholds the
   * handler, so no affordance renders; this is the guard on the write itself.
   *
   * The draft is re-shaped immediately rather than at the next generate, so the
   * card the parent is looking at matches what Apply would write. **The change
   * is reversible and survives a reload** — each day carries its own pre-shape
   * items inside the draft, so `applyDayTypeToDay` restores them; see that
   * function for the three defects that shape it (Codex rounds 1 and 2).
   *
   * The control is `!applied`-gated in the card: once the week is live, changing
   * the kind of a day is Today's job and has its own control there.
   */
  const handleDayTypeChange = useCallback(
    (day: string, dayType: DayType) => {
      if (!isParent) return
      const next = setPlannerDayType(dayTypes, day, dayType)
      setDayTypes(next)
      const reshaped = currentDraft
        ? enforceDayTypes(currentDraft, next, filteredAppBlocks)
        : null
      if (reshaped) {
        setCurrentDraft(reshaped)
        setPlanDirty(true)
      }
      void persistConversation({
        dayTypes: next,
        ...(reshaped ? { currentDraft: reshaped } : {}),
      })
    },
    [isParent, dayTypes, currentDraft, filteredAppBlocks, persistConversation],
  )

  // Cached base64 images for vision API (cleared after plan generation)
  const photoBase64Cache = useRef<Map<string, { data: string; mediaType: string }>>(new Map())

  // Photo upload handler — also caches base64 for vision analysis
  const handlePhotoCapture = useCallback(
    async (file: File): Promise<string | null> => {
      if (!activeChildId) return null
      setUploading(true)
      try {
        const artifact = {
          title: `Workbook page`,
          type: EvidenceType.Photo,
          createdAt: new Date().toISOString(),
          childId: activeChildId,
          tags: {
            engineStage: EngineStage.Wonder,
            domain: 'planner',
            subjectBucket: SubjectBucket.Other,
            location: 'Home',
          },
          notes: 'Uploaded for chat planner',
        }
        const docRef = await addDoc(artifactsCollection(familyId), artifact)
        const ext = file.name.split('.').pop() ?? 'jpg'
        const filename = generateFilename(ext)
        await uploadArtifactFile(familyId, docRef.id, file, filename)

        // Cache base64 for vision API analysis (read file once)
        try {
          const reader = new FileReader()
          const base64Promise = new Promise<string>((resolve) => {
            reader.onload = () => {
              const result = reader.result as string
              // Strip data URL prefix to get raw base64
              const base64 = result.split(',')[1] ?? ''
              resolve(base64)
            }
          })
          reader.readAsDataURL(file)
          const base64Data = await base64Promise
          if (base64Data) {
            photoBase64Cache.current.set(docRef.id, {
              data: base64Data,
              mediaType: file.type || 'image/jpeg',
            })
          }
        } catch {
          // Non-fatal: vision analysis will fall back to text-only
        }

        return docRef.id
      } catch (err) {
        console.error('Photo upload failed', err)
        setSnack({ text: 'Photo upload failed.', severity: 'error' })
        return null
      } finally {
        setUploading(false)
      }
    },
    [activeChildId, familyId],
  )

  // Scan a workbook page (upload + AI skill analysis)
  const handleScanCapture = useCallback(
    async (file: File) => {
      if (!activeChildId) return
      await runScan(file, familyId, activeChildId)
    },
    [activeChildId, familyId, runScan],
  )

  // Accept a scan result — add as a photo label with auto-filled fields
  const handleScanAccept = useCallback(() => {
    if (!scanRecord?.results) return
    const r = scanRecord.results
    // Only worksheet/workbook scans can become photo labels — skip certificates
    if (r.pageType === 'certificate') return
    // Map scan subject to SubjectBucket
    const subjectMap: Record<string, SubjectBucket> = {
      math: SubjectBucket.Math,
      reading: SubjectBucket.Reading,
      writing: SubjectBucket.LanguageArts,
      spelling: SubjectBucket.LanguageArts,
      phonics: SubjectBucket.Reading,
      science: SubjectBucket.Science,
    }
    const subject = subjectMap[r.subject] ?? SubjectBucket.Other
    const newLabel: PhotoLabel = {
      artifactId: scanRecord.id ?? `scan-${Date.now()}`,
      subjectBucket: subject,
      lessonOrPages: r.specificTopic,
      estimatedMinutes: r.estimatedMinutes,
      extractedContent: {
        subject: r.subject,
        lessonNumber: '',
        topic: r.specificTopic,
        estimatedMinutes: r.estimatedMinutes,
        difficulty: r.estimatedDifficulty,
        modifications: r.teacherNotes,
        rawDescription: `${r.specificTopic} (${r.recommendation}: ${r.recommendationReason})`,
      },
    }
    setPhotoLabels((prev) => {
      // Deduplicate by artifactId
      if (prev.some((l) => l.artifactId === newLabel.artifactId)) {
        return prev
      }
      return [...prev, newLabel]
    })
    void recordScanAction(familyId, scanRecord, 'added')
    clearScan()
  }, [scanRecord, familyId, recordScanAction, clearScan])

  // Extract photo content using AI vision (analyzes actual image) with text-only fallback
  const extractPhotoContent = useCallback(async (
    userLabel: string,
    subject: SubjectBucket,
    imageBase64?: string,
    imageMediaType?: string,
  ): Promise<PhotoContentExtraction | null> => {
    if (!activeChildId) return null

    // Find matching workbook config for richer context
    const matchingConfig = workbookConfigs.find((c) => c.subjectBucket === subject)
    const configContext = matchingConfig
      ? `\nKnown workbook: "${matchingConfig.name}" (${matchingConfig.subjectBucket}), currently at ${matchingConfig.unitLabel} ${matchingConfig.currentPosition} of ${matchingConfig.totalUnits}, target finish: ${matchingConfig.targetFinishDate}.`
      : ''

    try {
      let response: { message: string } | null = null

      // Vision path: send actual image to Claude for analysis
      if (imageBase64) {
        response = await aiChat({
          familyId,
          childId: activeChildId,
          taskType: TaskType.AnalyzeWorkbook,
          messages: [{
            role: 'user',
            content: JSON.stringify({
              imageBase64,
              mediaType: imageMediaType || 'image/jpeg',
              textLabel: `${userLabel} (subject: ${subject})${configContext}`,
            }),
          }],
        })
      }

      // Text-only fallback when no image or vision call failed
      if (!response?.message) {
        response = await aiChat({
          familyId,
          childId: activeChildId,
          taskType: TaskType.Generate,
          messages: [{
            role: 'user',
            content: `I'm uploading a photo of homeschool materials labeled "${userLabel}" (subject: ${subject}).${configContext}

Please extract:
1. Subject (math, reading, phonics, science, etc.)
2. Specific lesson/chapter number if visible
3. Topic or skill covered
4. Estimated time to complete
5. Difficulty observations (too many problems? needs modification?)
6. Any specific instructions visible on the page

Return as JSON:
{
  "subject": "...",
  "lessonNumber": "...",
  "topic": "...",
  "estimatedMinutes": 0,
  "difficulty": "...",
  "modifications": "...",
  "rawDescription": "..."
}`,
          }],
        })
      }

      if (!response?.message) return null

      // Try to parse the JSON from the response
      const jsonMatch = response.message.match(/\{[\s\S]*\}/)
      if (!jsonMatch) return null

      const parsed = JSON.parse(jsonMatch[0]) as PhotoContentExtraction

      // Attach workbook match if found
      if (matchingConfig) {
        parsed.workbookMatch = {
          workbookName: matchingConfig.name,
          totalUnits: matchingConfig.totalUnits,
          currentPosition: matchingConfig.currentPosition,
          unitLabel: matchingConfig.unitLabel,
        }
      }

      return parsed
    } catch (err) {
      console.error('Photo content extraction failed', err)
      return null
    }
  }, [aiChat, familyId, activeChildId, workbookConfigs])

  // Submit photos and generate plan (AI path with local fallback)
  const handleSubmitPhotos = useCallback(async () => {
    if (photoLabels.length === 0) return
    // UX-273: the scope this request belongs to, captured before any await.
    const requestSource = liveAskSource

    // Attempt AI-based content extraction for labels without existing extracted content
    // Uses vision API when base64 image data is cached, otherwise falls back to text analysis
    if (isEnabled(AIFeatureFlag.AiPlanning) && activeChildId) {
      const enriched = await Promise.all(
        photoLabels.map(async (label) => {
          if (label.extractedContent || !label.lessonOrPages.trim()) return label
          const cached = photoBase64Cache.current.get(label.artifactId)
          const extracted = await extractPhotoContent(
            label.lessonOrPages,
            label.subjectBucket,
            cached?.data,
            cached?.mediaType,
          )
          if (extracted) return { ...label, extractedContent: extracted }
          return label
        }),
      )
      setPhotoLabels(enriched)
      // Clear base64 cache after extraction to free memory
      photoBase64Cache.current.clear()
    }

    const assignments = photoLabelsToAssignments(photoLabels)

    // Add user message with photo labels
    const userMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.User,
      text: `Uploaded ${photoLabels.length} workbook photo${photoLabels.length > 1 ? 's' : ''}.`,
      photoLabels,
      createdAt: new Date().toISOString(),
    }

    const mergedPhotoDefaults = { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults }
    const inputs = { snapshot, hoursPerDay, appBlocks: filteredAppBlocks, assignments, adjustments, dailyRoutine: filteredDailyRoutine, subjectTimeDefaults: mergedPhotoDefaults }
    let draft: DraftWeeklyPlan
    let usedAI = false
    // UX-269: set when the AI answered with a refusal instead of a week.
    let declinedDuringGenerate: string | undefined

    if (isEnabled(AIFeatureFlag.AiPlanning) && activeChildId) {
      // AI path: send context to Cloud Function
      const prompt = buildPlannerPrompt(inputs)
      const photoContext = buildPhotoContextSection(photoLabels)
      // FEAT-198: her request goes last, fenced — see `plannerRequest.ts`.
      const fullPrompt = composePlannerMessage(
        [dayTypeSection, prompt, masteryPromptContext, photoContext],
        parentRequestSection,
      )
      const aiMessages: AIChatMessage[] = [{ role: 'user', content: fullPrompt }]
      const response = await aiChat({
        familyId,
        childId: activeChildId,
        taskType: TaskType.Plan,
        messages: aiMessages,
      })

      // UX-269: read the boundary BEFORE deciding whether the plan parsed. A
      // declined ask can arrive either way — as prose the plan parser rejects
      // (Codex round 2, P2) or, now that the prompt tells the model to plan the
      // week anyway, as a perfectly good plan with a marker after it, which
      // `extractJsonObject` ignores wholesale (Codex round 3, P2). Parsing only
      // in the failure branch dropped the second case without a trace.
      declinedDuringGenerate = parsePlannerBoundary(response?.message).destination?.id
      const rawAiDraft = response ? parseAIResponse(response, prioritySkillTags) : null
      if (rawAiDraft) {
        const fillResult = fillMissingDaysFromRoutine(rawAiDraft, filteredDailyRoutine, hoursPerDay)
        draft = shapeDraft(fillResult.plan)
        usedAI = true
        if (fillResult.filledDays.length > 0) {
          setSnack({
            text: `AI plan was incomplete — ${fillResult.filledDays.join(', ')} filled from routine. Consider regenerating.`,
            severity: 'warning',
          })
        }
      } else {
        // Fallback to local logic
        draft = shapeDraft(generateDraftPlanFromInputs(inputs))
        setSnack({ text: 'AI planning unavailable — used local planner.', severity: 'info' })
      }
    } else {
      // Local path (flag off)
      draft = shapeDraft(generateDraftPlanFromInputs(inputs))
    }

    setCurrentDraft(draft)

    // Assistant response with draft
    const aiLabel = usedAI ? ' (AI-powered)' : ''
    const assistantMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.Assistant,
      text: `Here's your draft plan${aiLabel} based on ${photoLabels.length} workbook page${photoLabels.length > 1 ? 's' : ''}. ${draft.skipSuggestions.length > 0 ? `I have ${draft.skipSuggestions.length} suggestion${draft.skipSuggestions.length > 1 ? 's' : ''} based on the skill snapshot.` : ''} You can adjust by saying things like "make Wed light" or "move math to Tue/Thu".${usedAI && shapedByLine ? `\n\n${shapedByLine}` : ''}${declinedDuringGenerate ? `\n\n${BOUNDARY_DURING_GENERATE_TEXT}` : ''}`,
      draftPlan: draft,
      ...(declinedDuringGenerate ? { boundaryJobId: declinedDuringGenerate } : {}),
      createdAt: new Date().toISOString(),
    }

    const updatedMessages = [...messages, userMsg, assistantMsg]
    setMessages(updatedMessages)
    stampAskSource(requestSource)

    void persistConversation({
      messages: updatedMessages,
      currentDraft: draft,
      assignments,
    })
  }, [photoLabels, snapshot, prioritySkillTags, hoursPerDay, filteredAppBlocks, adjustments, filteredDailyRoutine, messages, persistConversation, isEnabled, activeChildId, familyId, aiChat, extractPhotoContent, subjectTimeDefaults, masteryPromptContext, parentRequestSection, shapedByLine, shapeDraft, dayTypeSection, liveAskSource, stampAskSource])

  // Generate Plan button handler (AI path with local fallback)
  const handleGeneratePlan = useCallback(async () => {
    // UX-273: the scope this request belongs to, captured before any await.
    const requestSource = liveAskSource
    const assignments = photoLabelsToAssignments(photoLabels)

    const userMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.User,
      text: photoLabels.length > 0
        ? `Generate a plan with ${photoLabels.length} assignment${photoLabels.length > 1 ? 's' : ''}.`
        : 'Generate a plan for this week.',
      photoLabels: photoLabels.length > 0 ? photoLabels : undefined,
      createdAt: new Date().toISOString(),
    }

    const mergedDefaults = { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults }
    const inputs = { snapshot, hoursPerDay, appBlocks: filteredAppBlocks, assignments, adjustments, dailyRoutine: filteredDailyRoutine, subjectTimeDefaults: mergedDefaults }
    let draft: DraftWeeklyPlan
    let usedAI = false
    // UX-269: set when the AI answered with a refusal instead of a week.
    let declinedDuringGenerate: string | undefined

    if (isEnabled(AIFeatureFlag.AiPlanning) && activeChildId) {
      const prompt = buildPlannerPrompt(inputs)
      const photoContext = buildPhotoContextSection(photoLabels)
      // FEAT-198: her turns are in the history above, but history is not
      // precedence — the assembled prompt is the last thing read, so her
      // accumulated asks are restated, fenced, at the end of it.
      const fullPrompt = composePlannerMessage(
        [dayTypeSection, prompt, masteryPromptContext, photoContext],
        parentRequestSection,
      )
      const aiMessages: AIChatMessage[] = [
        ...messages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.text ?? '',
        })),
        { role: 'user' as const, content: fullPrompt },
      ]
      let response: Awaited<ReturnType<typeof aiChat>> | null = null
      try {
        response = await aiChat({
          familyId,
          childId: activeChildId,
          taskType: TaskType.Plan,
          messages: aiMessages,
        })
      } catch (err) {
        console.error('[handleGeneratePlan] AI call failed:', err)
        setSnack({
          text: `AI planning error: ${err instanceof Error ? err.message : 'Unknown error'}. Using local planner.`,
          severity: 'warning' as const,
        })
      }

      // UX-269: before the branch — see the note in the photo path.
      declinedDuringGenerate = parsePlannerBoundary(response?.message).destination?.id
      const rawAiDraft = response ? parseAIResponse(response, prioritySkillTags) : null
      if (rawAiDraft) {
        const fillResult = fillMissingDaysFromRoutine(rawAiDraft, filteredDailyRoutine, hoursPerDay)
        draft = shapeDraft(fillResult.plan)
        usedAI = true
        if (fillResult.filledDays.length > 0) {
          setSnack({
            text: `AI plan was incomplete — ${fillResult.filledDays.join(', ')} filled from routine. Consider regenerating.`,
            severity: 'warning',
          })
        }
      } else {
        draft = shapeDraft(generateDraftPlanFromInputs(inputs))
        if (!response) {
          // AI call threw — snack already set above
        } else {
          console.warn('[handleGeneratePlan] AI response unparseable:', response.message.substring(0, 500))
          setSnack({
            text: 'AI plan could not be read — using your routine as the base. You can try "Generate Plan" again or adjust the plan below.',
            severity: 'info',
          })
        }
      }
    } else {
      draft = shapeDraft(generateDraftPlanFromInputs(inputs))
    }

    setCurrentDraft(draft)

    const aiLabel = usedAI ? ' (AI-powered)' : ''
    const assistantMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.Assistant,
      text: `Here's your draft plan${aiLabel}. ${draft.skipSuggestions.length > 0 ? `I have ${draft.skipSuggestions.length} suggestion${draft.skipSuggestions.length > 1 ? 's' : ''} based on the skill snapshot. ` : ''}You can adjust by saying things like "make Wed light" or "move math to Tue/Thu".${usedAI && shapedByLine ? `\n\n${shapedByLine}` : ''}${declinedDuringGenerate ? `\n\n${BOUNDARY_DURING_GENERATE_TEXT}` : ''}`,
      draftPlan: draft,
      ...(declinedDuringGenerate ? { boundaryJobId: declinedDuringGenerate } : {}),
      createdAt: new Date().toISOString(),
    }

    const updatedMessages = [...messages, userMsg, assistantMsg]
    setMessages(updatedMessages)
    stampAskSource(requestSource)

    void persistConversation({
      messages: updatedMessages,
      currentDraft: draft,
      assignments,
    })
  }, [photoLabels, snapshot, prioritySkillTags, hoursPerDay, filteredAppBlocks, adjustments, filteredDailyRoutine, messages, persistConversation, isEnabled, activeChildId, familyId, aiChat, subjectTimeDefaults, masteryPromptContext, parentRequestSection, shapedByLine, shapeDraft, dayTypeSection, liveAskSource, stampAskSource])

  // Handle text message send (AI path for free-form with local fallback)
  const handleSend = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim()
    if (!text) return
    // UX-273 — the scope this ask belongs to, captured BEFORE the model call.
    // This is the exact path the independent review named: the reply can land
    // after a child or week change, and the transcript it installs is the old
    // scope's. Stamping it with the request's own scope (rather than with
    // whatever is live when it returns) is what stops the refusal's button
    // labelling her old question with the new child and week.
    const requestSource = liveAskSource

    // ── Detect plan-generation intent and redirect ──
    // If the user types something like "generate a plan" or "build my schedule"
    // and no draft exists yet, route through handleGeneratePlan for full context.
    const isPlanRequest = /\b(generate|create|build|make)\b.*\b(plan|schedule|week)\b/i.test(text)
    if (isPlanRequest && !currentDraft) {
      setInputText('')
      // Add the user message to chat for visual continuity.
      // Deliberately NOT flagged `typedByParent` (FEAT-198): "generate a plan
      // for this week" is the button she didn't tap, not a description of the
      // week she wants, so it is not forwarded as a request.
      const userMsg: ChatMessage = {
        id: generateItemId(),
        role: ChatMessageRole.User,
        text,
        createdAt: new Date().toISOString(),
      }
      setMessages(prev => [...prev, userMsg])
      // Trigger the real plan generation flow with full context
      await handleGeneratePlan()
      return
    }

    // FEAT-198: everything that reaches `handleSend` is the parent's own ask —
    // typed, or tapped as a quick suggestion. Flagging it here is what lets a
    // later re-generate carry "less math this week" AND "add a nature walk
    // Thursday", while the planner's own synthetic user turns stay out.
    const userMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.User,
      text,
      typedByParent: true,
      createdAt: new Date().toISOString(),
    }

    // ── AI-powered path ──────────────────────────────────────────
    if (isEnabled(AIFeatureFlag.AiPlanning) && activeChildId) {
      const updatedWithUser = [...messages, userMsg]
      setMessages(updatedWithUser)
      setInputText('')

      // When a draft already exists, include it + JSON schema so the AI returns structured JSON
      let adjustmentContent: string | null = null
      if (currentDraft) {
        adjustmentContent = [
          'Current plan:',
          JSON.stringify(currentDraft, null, 2),
          `User adjustment: "${text}"`,
          '',
          'IMPORTANT: When removing items from one day, redistribute those minutes to other days.',
          'Move the removed activities to Tue-Fri so the weekly total stays the same.',
          'Do NOT just delete activities — move them to days with remaining capacity.',
          '',
          `Apply the adjustment and return the COMPLETE updated plan as valid JSON with this schema:`,
          `{ "days": [{ "day": "Monday", "timeBudgetMinutes": ${Math.round(hoursPerDay * 60)}, "items": [{ "title": "string", "subjectBucket": "Reading|Math|LanguageArts|Science|SocialStudies|Other", "estimatedMinutes": 15, "skillTags": [], "isAppBlock": false, "accepted": true }] }], "skipSuggestions": [], "minimumWin": "string" }`,
          `Respect hours budget of ${hoursPerDay} hours/day. No markdown, no preamble — only valid JSON.`,
        ].join('\n')
      }

      const aiMessages: AIChatMessage[] = [
        ...updatedWithUser.slice(0, -1).map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.text ?? '',
        })),
        { role: 'user' as const, content: adjustmentContent ?? text },
      ]
      const response = await aiChat({
        familyId,
        childId: activeChildId,
        taskType: TaskType.Plan,
        messages: aiMessages,
      })

      // Try to parse as structured DraftWeeklyPlan JSON
      const rawAiDraft = response ? parseAIResponse(response, prioritySkillTags) : null
      const aiDraft = rawAiDraft ? shapeDraft(rawAiDraft) : null
      let assistantMsg: ChatMessage
      // UX-269: set when the reply turns out to be a refusal, so the ask that
      // drew it can be un-flagged below.
      let declinedAsk = false
      if (aiDraft) {
        setCurrentDraft(aiDraft)
        assistantMsg = {
          id: generateItemId(),
          role: ChatMessageRole.Assistant,
          text: 'Here\'s the updated plan based on your request:',
          draftPlan: aiDraft,
          createdAt: new Date().toISOString(),
        }
      } else if (response?.message && looksLikePlanJson(response.message)) {
        // AI returned plan-like JSON but parseAIResponse failed — try aggressive recovery
        let rawRecovered: DraftWeeklyPlan | null = null
        try {
          const msg = response.message.trim()
          const stripped = msg.replace(/```(?:json)?\s*/g, '').replace(/\s*```/g, '').trim()
          const directParse = JSON.parse(stripped)
          if (directParse.days && Array.isArray(directParse.days)) {
            rawRecovered = parseAIResponse({ ...response, message: JSON.stringify(directParse) }, prioritySkillTags)
          }
        } catch { /* fall through to local planner */ }

        const recovered = rawRecovered ? shapeDraft(rawRecovered) : null
        if (recovered) {
          setCurrentDraft(recovered)
          assistantMsg = {
            id: generateItemId(),
            role: ChatMessageRole.Assistant,
            text: 'Here\'s your draft plan. You can adjust by saying things like "make Wed light" or "move math to Tue/Thu".',
            draftPlan: recovered,
            createdAt: new Date().toISOString(),
          }
        } else {
          // Recovery failed — fall back to local planner
          const assignments = photoLabelsToAssignments(photoLabels)
          const localDraft = shapeDraft(generateDraftPlanFromInputs({
            snapshot, hoursPerDay, appBlocks: filteredAppBlocks, assignments, adjustments, dailyRoutine: filteredDailyRoutine,
            subjectTimeDefaults: { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults },
          }))
          setCurrentDraft(localDraft)
          assistantMsg = {
            id: generateItemId(),
            role: ChatMessageRole.Assistant,
            text: 'The AI plan had formatting issues — here\'s a plan from the local planner instead. You can adjust it or try "Generate Plan" again.',
            draftPlan: localDraft,
            createdAt: new Date().toISOString(),
          }
          setSnack({ text: 'AI response had formatting issues — used local planner.', severity: 'info' })
        }
      } else if (response?.message) {
        // Non-plan text response — a conversational reply, which is the ONE
        // branch a refusal can arrive in (UX-269). The marker is read and
        // stripped here, in the one place, so the stored message never carries
        // it; the id (not a route) is what is stored, so a screen that moves
        // fixes every stored conversation at once.
        const boundary = parsePlannerBoundary(response.message)
        declinedAsk = boundary.destination !== null
        assistantMsg = {
          id: generateItemId(),
          role: ChatMessageRole.Assistant,
          // A reply that was nothing but a marker leaves no text at all, and an
          // empty assistant turn is both a bubble that reads as lost and an
          // empty content block on the next call in this thread.
          text: boundary.text || (boundary.destination ? BOUNDARY_BARE_REFUSAL_TEXT : ''),
          ...(boundary.destination ? { boundaryJobId: boundary.destination.id } : {}),
          createdAt: new Date().toISOString(),
        }
      } else {
        // Service unavailable. Deliberately NOT a boundary: the chat did not
        // decline a job, it failed to answer at all, and hanging an "Open Ask
        // AI" button off an outage would point her at a screen that is just as
        // unavailable.
        assistantMsg = {
          id: generateItemId(),
          role: ChatMessageRole.Assistant,
          text: 'Sorry, the AI service is unavailable right now. Try again or disable AI planning in Settings.',
          createdAt: new Date().toISOString(),
        }
      }

      // A DECLINED ask is not a description of the week (UX-269, Codex P1).
      // FEAT-198 forwards every `typedByParent` turn into the request section of
      // the NEXT generate, so leaving the flag on "log two hours" would re-send
      // a job the planner cannot do on every regenerate for the life of this
      // conversation — each one drawing another refusal where a plan was asked
      // for. The turn stays in the transcript exactly as she typed it; only its
      // "forward this as my request" flag is cleared.
      const turns = declinedAsk
        ? withDeclinedAskCleared(updatedWithUser, userMsg.id)
        : updatedWithUser
      const final = [...turns, assistantMsg]
      setMessages(final)
      stampAskSource(requestSource)
      const persistStatus = applied ? { status: PlannerConversationStatus.Applied } : {}
      void persistConversation({ messages: final, currentDraft: aiDraft ?? currentDraft ?? undefined, ...persistStatus })
      return
    }

    // ── Local logic path ─────────────────────────────────────────

    // Check for coverage question first
    const isCoverageQuestion = /what.*(cover|topic|schedul|plan)|cover.*week|summary/i.test(text)

    // Try to parse as adjustment intent
    const intent = parseAdjustmentIntent(text)
    let assistantMsg: ChatMessage

    if (isCoverageQuestion && currentDraft) {
      // Answer coverage question with summary
      const prioritySkills = snapshot?.prioritySkills ?? []
      const entries = buildCoverageSummary(currentDraft, prioritySkills)
      const summaryText = formatCoverageSummaryText(entries, prioritySkills)
      assistantMsg = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: summaryText,
        createdAt: new Date().toISOString(),
      }
    } else if (intent && currentDraft) {
      // Apply adjustment and regenerate
      const newAdjustments = [...adjustments, intent]
      const assignments = photoLabelsToAssignments(photoLabels)
      const draft = shapeDraft(generateDraftPlanFromInputs({
        snapshot,
        hoursPerDay,
        appBlocks: filteredAppBlocks,
        assignments,
        adjustments: newAdjustments,
        subjectTimeDefaults: { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults },
      }))

      setCurrentDraft(draft)
      setAdjustments(newAdjustments)
      assistantMsg = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: describeAdjustment(intent) + ' Here\'s the updated plan:',
        draftPlan: draft,
        createdAt: new Date().toISOString(),
      }
    } else if (!currentDraft && photoLabels.length === 0) {
      // No plan yet, suggest uploading photos
      assistantMsg = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: 'Upload some workbook photos first, or tap the camera button to get started. Label each photo with the subject and estimated time, then I\'ll generate your plan.',
        createdAt: new Date().toISOString(),
      }
    } else if (!currentDraft) {
      // Photos uploaded but not submitted
      assistantMsg = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: 'Looks like you have photos ready. Tap "Generate Plan" to see your draft week plan.',
        createdAt: new Date().toISOString(),
      }
    } else {
      // Unrecognized intent with existing plan (no AI)
      assistantMsg = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: 'I didn\'t catch that adjustment. Try something like:\n- "Make Wed light"\n- "Move math to Tue/Thu"\n- "Reduce writing"\n- "Cap math at 15 min"\n- "What\'s covered this week?"\n\nOr tap a quick adjustment below, or "Apply Plan" when you\'re happy.',
        createdAt: new Date().toISOString(),
      }
    }

    const updatedMessages = [...messages, userMsg, assistantMsg]
    setMessages(updatedMessages)
    setInputText('')

    void persistConversation({
      messages: updatedMessages,
      currentDraft: currentDraft ?? undefined,
      ...(applied ? { status: PlannerConversationStatus.Applied } : {}),
    })
  }, [inputText, currentDraft, adjustments, photoLabels, snapshot, prioritySkillTags, hoursPerDay, filteredAppBlocks, messages, persistConversation, isEnabled, activeChildId, aiChat, familyId, applied, filteredDailyRoutine, handleGeneratePlan, subjectTimeDefaults, shapeDraft, liveAskSource, stampAskSource])

  const buildWeekFocusContext = useCallback(() => {
    const contextParts: string[] = []
    if (readAloudBook) {
      contextParts.push(`Read-aloud book this week: ${readAloudBook}${readAloudChapters ? ` (${readAloudChapters})` : ''}. Connect the readingTieIn to this book's themes.`)
    }
    // The parent's notes used to be pushed here, mid-prompt and unfenced, where
    // they read as background for the theme. FEAT-198 sends them (with every
    // other ask she has made) as the fenced request section at the END of the
    // prompt instead — same words, a position that carries precedence. Not
    // duplicated here: two copies of a request is two requests.
    if (workbookConfigs.length > 0) {
      contextParts.push('Configured workbooks this week:')
      contextParts.push(...workbookConfigs.map((wb) => `- ${wb.name}: ${wb.unitLabel} ${wb.currentPosition + 1} (${wb.subjectBucket})`))
    }
    return contextParts.join('\n')
  }, [readAloudBook, readAloudChapters, workbookConfigs])

  const parsePlanThemeFields = useCallback((message: string): Partial<WeekPlan> | null => {
    try {
      let json = message.trim()
      const fenceMatch = json.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (fenceMatch) json = fenceMatch[1].trim()
      const firstBrace = json.indexOf('{')
      const lastBrace = json.lastIndexOf('}')
      if (firstBrace >= 0 && lastBrace > firstBrace) json = json.slice(firstBrace, lastBrace + 1)
      const parsed = JSON.parse(json)
      const payload = parsed?.plan && typeof parsed.plan === 'object' ? parsed.plan : parsed
      return {
        ...(payload.theme ? { theme: payload.theme } : {}),
        ...(payload.virtue ? { virtue: payload.virtue } : {}),
        ...(payload.scriptureRef ? { scriptureRef: payload.scriptureRef } : {}),
        ...(payload.scriptureText ? { scriptureText: payload.scriptureText } : {}),
        ...(payload.heartQuestion ? { heartQuestion: payload.heartQuestion } : {}),
        ...(payload.formationPrompt ? { formationPrompt: payload.formationPrompt } : {}),
        ...(payload.conundrum?.title && payload.conundrum?.scenario ? { conundrum: payload.conundrum } : {}),
      }
    } catch (parseErr) {
      console.error('[PlanTheme] Failed to parse:', parseErr, '\nRaw response:', message)
      return null
    }
  }, [])

  const handleGenerateWeek = useCallback(async (kickoffText?: string, forceRefreshFocus?: boolean) => {
    if (!activeChildId || !weekPlan) return
    setGeneratingWeek(true)

    // Check if weekly focus (theme/virtue/scripture) is still fresh
    const hasFocus = !!(weekPlan.theme && weekPlan.virtue && weekPlan.scriptureRef)
    const focusAge = weekPlan.focusGeneratedAt
      ? Date.now() - new Date(weekPlan.focusGeneratedAt).getTime()
      : Infinity
    const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000
    const focusIsFresh = hasFocus && focusAge < SEVEN_DAYS
    const skipFocusGeneration = focusIsFresh && !forceRefreshFocus

    try {
      // UX-273: the scope this request belongs to, captured before any await.
      const requestSource = liveAskSource
      const assignments = photoLabelsToAssignments(photoLabels)
      const userMsg: ChatMessage = {
        id: generateItemId(),
        role: ChatMessageRole.User,
        text: kickoffText ?? '✨ Generate this week\'s focus and plan.',
        createdAt: new Date().toISOString(),
      }
      const mergedDefaults = { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults }
      const inputs = { snapshot, hoursPerDay, appBlocks: filteredAppBlocks, assignments, adjustments, dailyRoutine: filteredDailyRoutine, subjectTimeDefaults: mergedDefaults }
      let draft: DraftWeeklyPlan
      let usedAI = false
      // UX-269: set when the AI answered with a refusal instead of a week.
      let declinedDuringGenerate: string | undefined
      // UX-233: distinguishes "the flag is off, this is the local planner as
      // designed" from "the AI planner was asked and did not answer". Only the
      // second is worth telling the parent about, and only the second was silent.
      let fellBackToLocal = false

      if (isEnabled(AIFeatureFlag.AiPlanning)) {
        const prompt = buildPlannerPrompt(inputs)
        const focusInstruction = skipFocusGeneration
          ? `Reuse this existing weekly focus (do NOT regenerate theme fields):\ntheme: ${weekPlan.theme}\nvirtue: ${weekPlan.virtue}\nscriptureRef: ${weekPlan.scriptureRef}\nheartQuestion: ${weekPlan.heartQuestion}\nGenerate ONLY the daily plan schedule (days[].items[]).`
          : 'Return one JSON payload that includes BOTH weekly themed content and the complete daily plan.\nInclude fields: theme, virtue, scriptureRef, scriptureText, heartQuestion, formationPrompt, conundrum, weekSkipSummary, days[].items[].'
        // FEAT-198: her request is the last section, after the focus
        // instruction — the setup card's note used to arrive mid-prompt as one
        // unfenced "Parent notes:" line inside the weekly-focus context, where
        // it shaped the theme and nothing else.
        const fullPrompt = composePlannerMessage(
          [
            dayTypeSection,
            prompt,
            masteryPromptContext,
            `Weekly focus context:\n${buildWeekFocusContext()}`,
            `Daily routine context:\n${filteredDailyRoutine}`,
            focusInstruction,
          ],
          parentRequestSection,
        )
        const response = await aiChat({
          familyId,
          childId: activeChildId,
          taskType: TaskType.Plan,
          messages: [{ role: 'user', content: fullPrompt }],
        })
        // UX-269: before the branch — see the note in the photo path.
        declinedDuringGenerate = parsePlannerBoundary(response?.message).destination?.id
        const rawAiDraft = response ? parseAIResponse(response, prioritySkillTags) : null
        if (rawAiDraft) {
          const fillResult = fillMissingDaysFromRoutine(rawAiDraft, filteredDailyRoutine, hoursPerDay)
          draft = shapeDraft(fillResult.plan)
          usedAI = true
          if (fillResult.filledDays.length > 0) {
            setSnack({
              text: `AI plan was incomplete — ${fillResult.filledDays.join(', ')} filled from routine. Consider regenerating.`,
              severity: 'warning',
            })
          }
          if (!skipFocusGeneration) {
            const themedFields = response ? parsePlanThemeFields(response.message) : null
            if (themedFields) {
              const withTimestamp = { ...themedFields, focusGeneratedAt: new Date().toISOString() }
              const nextWeekPlan = { ...weekPlan, ...withTimestamp }
              setWeekPlan(nextWeekPlan)
              await setDoc(weekPlanRef, withTimestamp, { merge: true })
            }
          }
        } else {
          // `useAI().chat` returns null on a failure rather than throwing, so
          // this branch IS the AI failing — not a configuration choice. It used
          // to be indistinguishable from the flag-off branch below and said
          // nothing at all (UX-233).
          draft = shapeDraft(generateDraftPlanFromInputs(inputs))
          fellBackToLocal = true
          setSnack({ text: LOCAL_PLANNER_FALLBACK_SNACK, severity: 'info' })
        }
      } else {
        draft = shapeDraft(generateDraftPlanFromInputs(inputs))
      }

      setCurrentDraft(draft)
      setSetupComplete(true)
      const assistantMsg: ChatMessage = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: `${draftTurnText({ usedAI, fellBackToLocal, shapedByLine })}${declinedDuringGenerate ? `\n\n${BOUNDARY_DURING_GENERATE_TEXT}` : ''}`,
        draftPlan: draft,
        ...(declinedDuringGenerate ? { boundaryJobId: declinedDuringGenerate } : {}),
        createdAt: new Date().toISOString(),
      }
      const updatedMessages = [...messages, userMsg, assistantMsg]
      setMessages(updatedMessages)
      stampAskSource(requestSource)
      await persistConversation({ messages: updatedMessages, currentDraft: draft, assignments })
    } finally {
      setGeneratingWeek(false)
    }
  }, [activeChildId, weekPlan, photoLabels, subjectTimeDefaults, snapshot, prioritySkillTags, hoursPerDay, filteredAppBlocks, adjustments, filteredDailyRoutine, isEnabled, aiChat, familyId, messages, persistConversation, masteryPromptContext, buildWeekFocusContext, parsePlanThemeFields, weekPlanRef, parentRequestSection, shapedByLine, shapeDraft, dayTypeSection, liveAskSource, stampAskSource])

  // Setup wizard completion handler
  const handleSetupComplete = useCallback(async () => {
    const energyLabel =
      weekEnergy === 'full'
        ? 'normal energy'
        : weekEnergy === 'lighter'
          ? 'lighter week, reduce load'
          : 'MVD week, minimum items only'

    // Build workbook lines from configured existing workbooks (respect any chip exclusions)
    const includedWorkbooks = workbookConfigs.filter((wb) => !excludedWorkbookIds.has(wb.id ?? wb.name))
    const allWorkbookLines = [
      ...includedWorkbooks
        .map((wb) => `- ${wb.name}: ${wb.unitLabel} ${wb.currentPosition + 1} (${wb.subjectBucket})`),
    ].join('\n')

    // Save family-level planner defaults (weekEnergy drives hoursPerDay via useEffect)
    void setDoc(doc(db, `families/${familyId}/settings/plannerDefaults`), {
      weekEnergy,
      readAloudBook,
      readAloudChapters,
      readAloudBookId: selectedBook?.id ?? null,
      updatedAt: new Date().toISOString(),
    }, { merge: true })

    // Save per-child subject time defaults (dailyRoutine no longer saved — activity configs are the source of truth)
    if (activeChildId) {
      void setDoc(doc(db, `families/${familyId}/settings/plannerDefaults_${activeChildId}`), {
        subjectTimeDefaults,
        updatedAt: new Date().toISOString(),
      }, { merge: true })
    }

    // Build subject time defaults section for AI prompt
    const mergedDefaults = { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults }
    const subjectDefaultsLines = Object.entries(mergedDefaults)
      .map(([subject, minutes]) => {
        const label = subject === 'Other' ? 'Formation/Prayer' : subject === 'LanguageArts' ? 'Language Arts' : subject === 'SocialStudies' ? 'Social Studies' : subject
        return `- ${label}: ${minutes} min/day`
      })
      .join('\n')

    const contextMessage = `Plan ${activeChild?.name ?? 'my child'}'s week.

Energy: ${energyLabel}
Hours/day: ${hoursPerDay}

Workbooks:
${allWorkbookLines || '(none configured)'}
${readAloudBook ? `\nRead-aloud book: ${readAloudBook}${readAloudChapters ? ` (${readAloudChapters})` : ''}` : ''}

Subject time defaults (use these as the baseline for estimatedMinutes per item):
${subjectDefaultsLines}
${weekNotes ? `\nNotes: ${weekNotes}` : ''}

Generate a plan for Monday through Friday.`.trim()

    setForceSetup(false)
    await handleGenerateWeek(contextMessage, true)
  }, [weekEnergy, hoursPerDay, workbookConfigs, excludedWorkbookIds, readAloudBook, readAloudChapters, weekNotes, activeChild, activeChildId, familyId, subjectTimeDefaults, handleGenerateWeek, selectedBook])

  // "Repeat Last Week" — clone the most recent prior plan with advanced lesson numbers
  const handleRepeatLastWeek = useCallback(async () => {
    if (!lastPlanDraft) return
    setRepeatingWeek(true)
    try {
      // UX-261, Codex round 3 (P2): restore the prior week's stashed days BEFORE
      // cloning. `clonePlanWithAdvancedLessons` counts and advances lesson
      // numbers off `day.items`, and a set-aside day's real rows live in
      // `setAsideItems` — so a visible Monday Lesson 5 beside a set-aside
      // Tuesday Lesson 6 came back as Lesson 6 on both days, because the clone
      // could only see one of them. `shapeDraft` then re-applies this week's own
      // picks to the cloned result.
      const cloned = shapeDraft(
        clonePlanWithAdvancedLessons(restoreAllDayTypes(lastPlanDraft)),
      )
      setCurrentDraft(cloned)
      setSetupComplete(true)
      setForceSetup(false)
      const repeatMsg: ChatMessage = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: 'Repeated last week’s plan with lesson numbers advanced. Review and apply, or adjust via chat below.',
        draftPlan: cloned,
        createdAt: new Date().toISOString(),
      }
      const updatedMessages = [...messages, repeatMsg]
      setMessages(updatedMessages)
      await persistConversation({
        messages: updatedMessages,
        currentDraft: cloned,
      })
    } finally {
      setRepeatingWeek(false)
    }
  }, [lastPlanDraft, messages, persistConversation, shapeDraft])

  const handleEditSetup = useCallback(() => {
    setForceSetup(true)
  }, [])

  // Toggle plan item
  const handleToggleItem = useCallback((dayIndex: number, itemId: string) => {
    if (!currentDraft) return
    const updated: DraftWeeklyPlan = {
      ...currentDraft,
      days: currentDraft.days.map((day, i) => {
        if (i !== dayIndex) return day
        return editDraftDayItems(day, day.items.map((item) =>
            item.id === itemId ? { ...item, accepted: !item.accepted } : item,
          ))
      }),
    }
    setCurrentDraft(updated)
    setPlanDirty(true)
  }, [currentDraft])

  const handleMoveItem = useCallback((dayIndex: number, itemIndex: number, direction: -1 | 1) => {
    if (!currentDraft) return
    const newIndex = itemIndex + direction
    const items = currentDraft.days[dayIndex].items
    if (newIndex < 0 || newIndex >= items.length) return
    const updated: DraftWeeklyPlan = {
      ...currentDraft,
      days: currentDraft.days.map((day, i) => {
        if (i !== dayIndex) return day
        const newItems = [...day.items]
        ;[newItems[itemIndex], newItems[newIndex]] = [newItems[newIndex], newItems[itemIndex]]
        return editDraftDayItems(day, newItems)
      }),
    }
    setCurrentDraft(updated)
    setPlanDirty(true)
  }, [currentDraft])

  // Watch Vehicle (FEAT-104): plan a curated video onto a day by picking from
  // the vetted library, scoped to this child (D7). The picker + append are the
  // manual "a parent plans a watch item" path; lock-in threads watchVideoId onto
  // the ChecklistItem exactly like bookId.
  const {
    videos: watchVideos,
    loading: watchLoading,
    error: watchError,
    addVideo: addWatchVideo,
  } = useWatchLibrary(activeChildId)
  const [watchPickerDay, setWatchPickerDay] = useState<number | null>(null)
  const addItemScope = `${familyId}/${activeChildId}/${weekRange.start}`
  const [addItemTarget, setAddItemTarget] = useState<{ scope: string; dayIndex: number | null } | null>(null)
  const [trackedAddScope, setTrackedAddScope] = useState(addItemScope)
  const [watchPickerScope, setWatchPickerScope] = useState(addItemScope)
  const addGeneration = useRef(0)
  useEffect(() => {
    addGeneration.current += 1
    return () => { addGeneration.current += 1 }
  }, [addItemScope])
  if (trackedAddScope !== addItemScope) {
    setTrackedAddScope(addItemScope)
    setAddItemTarget(null)
    setWatchPickerDay(null)
    if (addItemTarget) setSnack({ text: 'Child or week changed. The unfinished item form was closed.', severity: 'info' })
  }


  /**
   * Add a curated video to `dayIndex`.
   *
   * Two lanes, because the week has two states (FEAT-132):
   *
   *  - **Before Apply** — the draft IS the plan, so append to the draft and let
   *    Apply do the checklist mapping. Unchanged FEAT-104 behaviour.
   *  - **After Apply** — the draft is a mirror of days that already exist in
   *    Firestore, and there is no reachable re-apply to flush it through (Apply
   *    lives in the review phase; Redo clears the draft entirely). Appending to
   *    the draft alone would put the video in a dead mirror and silently lose it,
   *    so the row is written STRAIGHT INTO the saved day, and the draft is
   *    updated only so the card the parent is looking at matches what was saved.
   *
   * The direct write is purely additive — one appended checklist row, through the
   * FEAT-114 preservation guard — so it cannot disturb completed work, logged
   * minutes, or evidence on a day the family may already be working through. Both
   * lanes build the row from the shared `watchDayItem` builders, so the item is
   * the same shape whichever way it arrives.
   *
   * **Parent capability, checked here and not only in the UI** (FEAT-133, Codex
   * P2 on PR #1640). `/planner/chat` sits OUTSIDE `RequireParent`, so a kid
   * profile can reach this page directly; the picker gates only vet-in and
   * library management on `isParent`, and its list of selectable videos would
   * otherwise reach this writer. Planning — and now writing a row into a live
   * day — is a parent job. The call sites also withhold the handler so no
   * affordance renders; this is the guard on the write itself.
   */
  const handleAddWatchItem = useCallback(async (dayIndex: number, video: WatchVideo) => {
    if (!isParent) return
    if (!currentDraft) return
    const dayPlan = currentDraft.days[dayIndex]
    if (!dayPlan) return

    const newItem = buildWatchDraftItem(video, generateItemId())
    const updatedDraft: DraftWeeklyPlan = {
      ...currentDraft,
      days: currentDraft.days.map((day, i) =>
        i === dayIndex ? { ...day, items: [...day.items, newItem] } : day,
      ),
    }
    setCurrentDraft(updatedDraft)

    if (!applied) {
      // Pre-Apply: the sticky bar's "Plan changed — apply to save" hint owns it.
      setPlanDirty(true)
      return
    }

    // Post-Apply: land it in the saved day.
    if (!activeChildId || !WEEK_DAYS.includes(dayPlan.day as typeof WEEK_DAYS[number])) return
    try {
      await writeWatchItemToDay({
        familyId,
        childId: activeChildId,
        dateKey: dateKeyForDayPlan(weekRange.start, dayPlan.day as typeof WEEK_DAYS[number]),
        video,
      })
      // Keep the persisted conversation in step with the day we just wrote, so
      // reopening the planner doesn't show a week missing the video.
      void persistConversation({ currentDraft: updatedDraft })
      setSnack({ text: `Added to ${dayPlan.day}. It's on that day's checklist now.`, severity: 'success' })
    } catch (err) {
      console.error('[Watch] Failed to add video to the applied day', err)
      // Roll the card back — the parent must not be shown a video that isn't saved.
      setCurrentDraft(currentDraft)
      setSnack({ text: "Couldn't add that video to the day. Try again.", severity: 'error' })
    }
  }, [isParent, currentDraft, applied, activeChildId, familyId, weekRange.start, persistConversation])

  // ── The live week is editable (FEAT-138) ───────────────────────────────────
  //
  // Post-Apply the day cards are a MIRROR of saved documents, so a structural
  // edit has to reach the day itself — `handleRemoveItem` below used to edit
  // only `currentDraft`, which nothing would flush once the Apply bar is gone.
  // Every post-Apply write goes through `liveDayEdit`, which owns the
  // completed-row refusal, the row-by-identity resolution and the block rule.
  //
  // **Parent capability, checked at the write and not only in the UI**
  // (FEAT-133's lesson): `/planner/chat` sits OUTSIDE `RequireParent`, so a kid
  // profile can reach this page by URL. The call sites withhold the handlers so
  // nothing renders; these guards are the gate on the writes themselves.
  const { days: appliedWeekDays, loaded: appliedWeekDaysLoaded } = useAppliedWeekDays({
    familyId,
    childId: activeChildId,
    weekStart: weekRange.start,
    enabled: applied && isParent,
  })

  /**
   * The saved row a draft card row corresponds to, resolved through the
   * deterministic apply-time label join. `null` whenever the live week can't be
   * edited (pre-Apply, non-parent) or the day no longer holds the row.
   */
  const resolveLiveRow = useCallback(
    (dayIndex: number, itemIndex: number) => {
      if (!applied || !isParent || !currentDraft || !activeChildId) return null
      const dayPlan = currentDraft.days[dayIndex]
      const item = dayPlan?.items[itemIndex]
      if (!dayPlan || !item) return null
      if (!WEEK_DAYS.includes(dayPlan.day as typeof WEEK_DAYS[number])) return null
      const dateKey = dateKeyForDayPlan(weekRange.start, dayPlan.day as typeof WEEK_DAYS[number])
      const saved = findChecklistItemByLabel(
        appliedWeekDays.get(dateKey)?.checklist,
        draftItemChecklistLabel(item),
      )
      if (!saved) return null
      return { dateKey, saved, itemKey: checklistItemKey(saved), dayLabel: dayPlan.day }
    },
    [applied, isParent, currentDraft, activeChildId, weekRange.start, appliedWeekDays],
  )

  /**
   * Why a row's structural edits are locked, or `null`. Pre-Apply nothing is
   * locked (the draft isn't anyone's record yet). Post-Apply a row whose saved
   * counterpart is completed refuses move / remove / swap — and the card says so
   * instead of offering a button that would fail on tap.
   */
  const itemEditLockReason = useCallback(
    (dayIndex: number, itemIndex: number): string | null => {
      if (!applied || !isParent) return null
      // Not-yet-loaded is NOT "editable" (Codex P2 on PR #1658). Until the first
      // snapshot lands — and after a subscription error, which leaves `loaded`
      // false — no row can be resolved, so every handler would silently return
      // and the remove confirmation would even open onto a no-op. Lock and say so.
      if (!appliedWeekDaysLoaded) return 'Checking this week’s days…'
      const row = resolveLiveRow(dayIndex, itemIndex)
      // Loaded, but the day doesn't hold this row. Two different situations wore
      // one sentence, and the common one was the wrong sentence (UX-230):
      //
      //  - the parent unticked it, so Apply never wrote it (`applyDraftWeek`
      //    filters on `accepted`). Nothing is missing — it was never sent. On a
      //    week with a few rows left out, EVERY one of them read "isn't on the
      //    day any more", which on the screen a parent opens to confirm the
      //    week landed says the opposite of what happened;
      //  - it really was removed since, elsewhere. That is the original wording.
      //
      // The draft row itself is the authority on which: `accepted` is the flag
      // Apply read.
      if (!row) {
        const draftItem = currentDraft?.days[dayIndex]?.items[itemIndex]
        return liveDayEditLockReason(
          draftItem && !draftItem.accepted ? 'not-planned' : 'not-found',
          activeChild?.name,
        )
      }
      const lock = checklistItemEditLock(row.saved)
      return lock ? liveDayEditLockReason(lock, activeChild?.name) : null
    },
    [applied, isParent, appliedWeekDaysLoaded, resolveLiveRow, currentDraft, activeChild?.name],
  )

  /**
   * Offer to remove the curriculum row a just-removed plan row named (UX-232).
   *
   * The ✕ edits a copy — a draft pre-Apply, a saved day after it — and the next
   * plan is regenerated from Curriculum either way, so a row taken off this week
   * comes back on the next Redo. That is exactly what the owner hit, and nothing
   * on screen said it.
   *
   * **Both removal paths call this** (Codex round 3). It began life inline at
   * the end of the pre-Apply branch, which the applied branch returns before
   * reaching — so a ✕ after Apply changed the day, left Curriculum untouched and
   * offered nothing, which is the same silent copy the feature exists to fix.
   *
   * It only OPENS a dialog. The delete happens on that dialog's button, so no
   * removal here can reach a curriculum write on its own. Parent-only, and again
   * at the write itself.
   */
  const offerCurriculumFollowUp = useCallback(
    (removed: DraftPlanItem | undefined) => {
      if (!isParent) return
      const followUp = findRemovedItemConfig(removed, activityConfigs)
      if (followUp) setRemovedItemFollowUp(followUp)
    },
    [isParent, activityConfigs],
  )

  const handleRemoveItem = useCallback((dayIndex: number, itemIndex: number) => {
    if (!currentDraft) return

    // Read before either branch edits its copy — the applied branch resolves and
    // writes the saved day first, and this row is gone from the draft by the
    // time the offer is made.
    const removed = currentDraft.days[dayIndex]?.items[itemIndex]

    // Post-Apply: the removal has to land in the saved day. Do that FIRST and
    // only mirror the card on success, so the parent is never shown a week the
    // child's checklist disagrees with.
    if (applied) {
      if (!isParent) return
      const row = resolveLiveRow(dayIndex, itemIndex)
      if (!row) return
      void (async () => {
        const outcome = await removeItemFromLiveDay({
          canEdit: isParent,
          familyId,
          childId: activeChildId!,
          dateKey: row.dateKey,
          itemKey: row.itemKey,
        }).catch((err) => {
          console.error('[Planner] Failed to remove the item from the applied day', err)
          return null
        })
        if (!outcome || outcome.status !== 'done') {
          setSnack({
            text:
              outcome?.status === 'refused'
                ? liveDayEditLockReason(outcome.refusal, activeChild?.name)
                : "Couldn't remove that from the day. Try again.",
            severity: outcome?.status === 'refused' ? 'warning' : 'error',
          })
          return
        }
        const mirrored: DraftWeeklyPlan = {
          ...currentDraft,
          days: currentDraft.days.map((day, i) =>
            i === dayIndex ? editDraftDayItems(day, day.items.filter((_, idx) => idx !== itemIndex)) : day,
          ),
        }
        setCurrentDraft(mirrored)
        void persistConversation({ currentDraft: mirrored })
        setSnack({ text: `Removed from ${row.dayLabel}.`, severity: 'success' })
        // The live week needs the offer just as much as the draft does (Codex
        // round 3). This branch returns below, so without the call here a ✕
        // after Apply took the row off the day, left Curriculum untouched, and
        // said nothing — and the next Redo brought it back, which is the exact
        // behaviour UX-232 exists to stop. Offered only after the day write
        // actually succeeded: nothing about a curriculum row is worth raising
        // when the removal the parent asked for did not land.
        offerCurriculumFollowUp(removed)
      })()
      return
    }

    const updated: DraftWeeklyPlan = {
      ...currentDraft,
      days: currentDraft.days.map((day, i) => {
        if (i !== dayIndex) return day
        const newItems = day.items.filter((_, idx) => idx !== itemIndex)
        return editDraftDayItems(day, newItems)
      }),
    }
    setCurrentDraft(updated)
    setPlanDirty(true)
    offerCurriculumFollowUp(removed)
  }, [currentDraft, applied, isParent, resolveLiveRow, familyId, activeChildId, activeChild?.name, persistConversation, offerCurriculumFollowUp])

  /**
   * Delete the curriculum row a removed draft row named (UX-232).
   *
   * The second, separate act. Routed through the hook's own `deleteConfig` — the
   * same write Progress → Curriculum performs — and deliberately NOT bundled
   * into Apply: a week write and a curriculum delete are different decisions and
   * a parent may want either without the other. Parent-gated at the write as
   * well as in the UI, on capability and never on a name.
   */
  const handleConfirmRemoveFromCurriculum = useCallback(async () => {
    const followUp = removedItemFollowUp
    setRemovedItemFollowUp(null)
    if (!followUp || !isParent) return
    try {
      await deleteConfig(followUp.configId)
      setSnack({ text: `Removed ${followUp.configName} from Curriculum.`, severity: 'success' })
    } catch (err) {
      console.error('[Planner] Failed to remove the activity from Curriculum', err)
      // The draft edit already stands; only the curriculum delete failed, and
      // saying so is the difference between "it's gone" and "it will be back".
      // `deleteFailureNotice` is UX-83's shape and Curriculum's own words — one
      // delete, one failure sentence.
      setSnack({ text: deleteFailureNotice(followUp.configName), severity: 'error' })
    }
  }, [removedItemFollowUp, isParent, deleteConfig])

  /**
   * Move a row to another day of the week — the edit this run exists for
   * (*"sometimes the video changes the day it will be watched"*).
   *
   * Pre-Apply it is a draft edit that Apply flushes. Post-Apply it is two
   * documents, ordered append-then-remove by `moveItemToLiveDay`; a `duplicated`
   * outcome means the row reached the target but the source removal failed, and
   * the parent is told plainly rather than left with a silent divergence.
   */
  const [moveTarget, setMoveTarget] = useState<{ dayIndex: number; itemIndex: number } | null>(null)

  const handleMoveItemToDay = useCallback(
    (dayIndex: number, itemIndex: number, toDay: typeof WEEK_DAYS[number]) => {
      if (!currentDraft) return
      const toDayIndex = currentDraft.days.findIndex((d) => d.day === toDay)
      if (toDayIndex < 0 || toDayIndex === dayIndex) return
      const item = currentDraft.days[dayIndex]?.items[itemIndex]
      if (!item) return

      const mirrored: DraftWeeklyPlan = {
        ...currentDraft,
        days: currentDraft.days.map((day, i) => {
          if (i === dayIndex) return editDraftDayItems(day, day.items.filter((_, idx) => idx !== itemIndex))
          if (i === toDayIndex) return editDraftDayItems(day, [...day.items, item])
          return day
        }),
      }

      if (!applied) {
        setCurrentDraft(mirrored)
        setPlanDirty(true)
        return
      }

      if (!isParent) return
      const row = resolveLiveRow(dayIndex, itemIndex)
      if (!row) return
      void (async () => {
        const outcome = await moveItemToLiveDay({
          canEdit: isParent,
          familyId,
          childId: activeChildId!,
          fromDateKey: row.dateKey,
          toDateKey: dateKeyForDayPlan(weekRange.start, toDay),
          itemKey: row.itemKey,
        }).catch((err) => {
          console.error('[Planner] Failed to move the item to another day', err)
          return null
        })
        if (!outcome) {
          setSnack({ text: "Couldn't move that. It's still on its original day.", severity: 'error' })
          return
        }
        if (outcome.status === 'refused') {
          setSnack({
            text: liveDayEditLockReason(outcome.refusal, activeChild?.name),
            severity: 'warning',
          })
          return
        }
        setCurrentDraft(mirrored)
        void persistConversation({ currentDraft: mirrored })
        if (outcome.status === 'duplicated') {
          // Deliberately survivable: the row is on BOTH days. Say so — a warning,
          // not an error, and never a silent half-move.
          setSnack({
            text: `Added to ${toDay}, but it's still showing on ${row.dayLabel} too — remove it there.`,
            severity: 'warning',
          })
          return
        }
        setSnack({ text: `Moved to ${toDay}.`, severity: 'success' })
      })()
    },
    [currentDraft, applied, isParent, resolveLiveRow, familyId, activeChildId, weekRange.start, activeChild?.name, persistConversation],
  )

  /**
   * Change which video a planned watch row points at — a swap in place, so the
   * row keeps its day, its position and its incomplete state. Watch rows only;
   * the picker offers `activeVideos` alone, so a retired video can never come
   * back onto a week.
   */
  const [swapTarget, setSwapTarget] = useState<{ dayIndex: number; itemIndex: number } | null>(null)

  const handleSwapWatchItem = useCallback(
    (dayIndex: number, itemIndex: number, video: WatchVideo) => {
      if (!currentDraft) return
      const item = currentDraft.days[dayIndex]?.items[itemIndex]
      if (!item || item.itemType !== 'watch') return

      const swappedDraft = buildWatchDraftItem(video, item.id)
      const mirrored: DraftWeeklyPlan = {
        ...currentDraft,
        days: currentDraft.days.map((day, i) =>
          i === dayIndex
            ? editDraftDayItems(day, day.items.map((it, idx) => (idx === itemIndex ? swappedDraft : it)))
            : day,
        ),
      }

      if (!applied) {
        setCurrentDraft(mirrored)
        setPlanDirty(true)
        return
      }

      if (!isParent) return
      const row = resolveLiveRow(dayIndex, itemIndex)
      if (!row) return
      void (async () => {
        const outcome = await swapWatchVideoOnLiveDay({
          canEdit: isParent,
          familyId,
          childId: activeChildId!,
          dateKey: row.dateKey,
          itemKey: row.itemKey,
          video,
        }).catch((err) => {
          console.error('[Planner] Failed to swap the video on the applied day', err)
          return null
        })
        if (!outcome || outcome.status !== 'done') {
          setSnack({
            text:
              outcome?.status === 'refused'
                ? liveDayEditLockReason(outcome.refusal, activeChild?.name)
                : "Couldn't change that video. Try again.",
            severity: outcome?.status === 'refused' ? 'warning' : 'error',
          })
          return
        }
        setCurrentDraft(mirrored)
        void persistConversation({ currentDraft: mirrored })
        setSnack({ text: `Now watching “${video.title}” on ${row.dayLabel}.`, severity: 'success' })
      })()
    },
    [currentDraft, applied, isParent, resolveLiveRow, familyId, activeChildId, activeChild?.name, persistConversation],
  )

  const handleUpdateTime = useCallback((dayIndex: number, itemIndex: number, newMinutes: number) => {
    if (!currentDraft) return
    const clamped = Math.max(5, Math.min(120, newMinutes))
    const updated: DraftWeeklyPlan = {
      ...currentDraft,
      days: currentDraft.days.map((day, i) => {
        if (i !== dayIndex) return day
        const newItems = day.items.map((item, idx) =>
          idx === itemIndex ? { ...item, estimatedMinutes: clamped } : item,
        )
        return editDraftDayItems(day, newItems)
      }),
    }
    setCurrentDraft(updated)
    setPlanDirty(true)
  }, [currentDraft])

  // Map SubjectBucket to activity type for the generate Cloud Function
  const subjectToActivityType = useCallback((subject: SubjectBucket): string => {
    switch (subject) {
      case SubjectBucket.Reading: return 'reading'
      case SubjectBucket.LanguageArts: return 'phonics'
      case SubjectBucket.Math: return 'math'
      default: return 'other'
    }
  }, [])

  // Apply plan to WeekPlan + DayLogs
  const handleApplyPlan = useCallback(async (overrideWeekStart?: string) => {
    if (!activeChildId || !currentDraft) return
    // UX-273: the scope this apply belongs to, captured before any await — the
    // confirmation turn it appends carries the transcript it was applied under.
    const requestSource = liveAskSource

    // UX-261, Codex round 3 (P1): shape HERE, and use the same object for the
    // write, the card and the persist.
    //
    // `applyDraftWeek` re-enforces internally as its own rail, but it did so on
    // a local copy, so a row moved onto a set-aside day was correctly kept out
    // of the DayLog while the applied card and the next reload still showed it —
    // a row on screen with no saved counterpart, which the FEAT-138 live-edit
    // handlers then cannot resolve. The page and the day must not disagree about
    // what was written, so `appliedDraft` is what everything below uses. Apply's
    // own re-enforcement stays: it is idempotent, and it is the rail for callers
    // that are not this page.
    const appliedDraft = enforceDayTypes(currentDraft, dayTypes, filteredAppBlocks)
    if (appliedDraft !== currentDraft) setCurrentDraft(appliedDraft)

    // FEAT-112 backstop: never silently write a plan to a week that's already
    // passed. The live weekRange memo should already target the upcoming week,
    // but a stale tab (or a focus event that never fired) could still carry a
    // past week key here. If the whole Mon–Fri body is behind us, stop and offer
    // a one-tap forward-shift to the correct upcoming week instead of writing to
    // dead dates. An explicit override (the forward-shift itself) skips the guard.
    const effectiveWeekStart = overrideWeekStart ?? weekRange.start
    if (!overrideWeekStart && isPlanningWeekPast(effectiveWeekStart, todayKey())) {
      // The shift target is the DEFAULT week as of right now — `resolvePlanningWeek`
      // with no explicit choice, i.e. the same answer `getPlanningWeekRange` gives,
      // read through the one resolver so the selector and the shift cannot disagree
      // about which week is "upcoming".
      const shifted = resolvePlanningWeek(null, new Date()).range.start
      setPastWeekBlock({ attempted: effectiveWeekStart, shifted })
      return
    }
    setPastWeekBlock(null)

    try {
      // Step 1: Auto-generate lesson cards for non-app-block accepted items
      // Note: category is optional and often unset, so we include items that are
      // either explicitly 'must-do', have no category set, or are mvdEssential.
      // `appliedDraft`, not `currentDraft`: a lesson card is a paid AI call, and
      // generating one for an item on a set-aside day would spend the parent's
      // money on work this apply is about to not write.
      const itemsNeedingCards = appliedDraft.days
        .flatMap((d) => d.items)
        .filter((item) => item.accepted && !item.isAppBlock && item.category !== 'choose')
        // Deduplicate by title (same activity across days only needs one card)
        .filter((item, i, arr) => arr.findIndex((x) => x.title === item.title) === i)

      const lessonCardMap = new Map<string, string>() // title → lessonCardDocId

      if (itemsNeedingCards.length > 0) {
        setSnack({ text: `Preparing lesson cards... (0 of ${itemsNeedingCards.length})`, severity: 'info' })
        let completedCount = 0

        const batchSize = 3
        for (let i = 0; i < itemsNeedingCards.length; i += batchSize) {
          const batch = itemsNeedingCards.slice(i, i + batchSize)
          await Promise.allSettled(
            batch.map(async (item) => {
              try {
                console.log(`[LessonCards] Generating card for: "${item.title}" (${item.subjectBucket})`)
                const activityType = subjectToActivityType(item.subjectBucket)
                // Transient generation hint for the lesson-card CF only — NOT a persisted tag.
                // Persisted item tags come from the FEAT-72 parse-time catalog backfill
                // (parseAIResponse), so don't reintroduce `subject.general` onto skillTags.
                const skillTag = item.skillTags[0] || `${item.subjectBucket.toLowerCase()}.general`
                const response = await generateActivity({
                  familyId,
                  childId: activeChildId,
                  activityType,
                  skillTag,
                  estimatedMinutes: item.estimatedMinutes,
                })

                if (response?.activity) {
                  console.log(`[LessonCards] Generated card for: "${item.title}"`, response.activity.title)
                  const card: Omit<LessonCard, 'id'> = {
                    childId: activeChildId,
                    planItemId: item.id,
                    title: response.activity.title,
                    durationMinutes: item.estimatedMinutes,
                    objective: response.activity.objective,
                    materials: response.activity.materials,
                    steps: response.activity.steps,
                    supports: [],
                    evidenceChecks: response.activity.successCriteria,
                    skillTags: item.skillTags,
                    ...(item.ladderRef ? { ladderRef: item.ladderRef } : {}),
                    createdAt: new Date().toISOString(),
                  }
                  const docRef = await addDoc(lessonCardsCollection(familyId), card)
                  lessonCardMap.set(item.title, docRef.id)
                }
              } catch (err) {
                console.error(`[LessonCards] FAILED to generate card for "${item.title}":`, err)
                // Non-fatal — continue without card
              } finally {
                completedCount++
                setSnack({
                  text: `Preparing lesson cards... (${completedCount} of ${itemsNeedingCards.length})`,
                  severity: 'info',
                })
              }
            }),
          )
        }
        console.log(`[LessonCards] Generated ${lessonCardMap.size} of ${itemsNeedingCards.length} cards`, Object.fromEntries(lessonCardMap))
      }

      setSnack({ text: 'Applying plan...', severity: 'info' })

      // Step 2: the apply itself — WeekPlan upsert + the Mon–Fri day writes.
      //
      // FEAT-150 moved this out of the page and into `applyWeekPlan.ts`, where
      // it is unit-testable and, crucially, callable by the chat. Everything the
      // planner does AROUND an apply — lesson cards above, the read-aloud
      // default below, help cards, the chapter pool, the conversation persist —
      // stays here, because those are the planner's enrichments and not the
      // apply. `readAloudBookId: selectedBook?.id ?? null` preserves this page's
      // long-standing behaviour exactly: a chosen book is written, and an empty
      // picker CLEARS the week's book. (The chat passes `undefined` instead,
      // which leaves the field untouched — it has no picker to mean anything.)
      await applyDraftWeek({
        familyId,
        childId: activeChildId,
        weekStart: effectiveWeekStart,
        draft: appliedDraft,
        children,
        activityConfigs,
        lessonCardMap,
        readAloudBookId: selectedBook?.id ?? null,
        // `true` records the status quo rather than asserting a check: this page
        // has never had a capability gate (`/planner/chat` sits OUTSIDE
        // `RequireParent` in the router), so passing anything else here would
        // change planner behaviour, which is not this run's scope. The chat's
        // lane passes the real capability. If the planner is ever route-gated,
        // this is the line that should start reading it.
        canEdit: true,
        // UX-261: the day types reach Apply because a Life day's other half
        // lives in `dailyPlans.planType`, a different collection from
        // everything above. The draft handed in has already been shaped by
        // `enforceDayTypes` — a Life day carries no items, so Apply skips its
        // DayLog entirely and writes it no minute.
        dayTypes,
        // FEAT-196: hand Apply the parent's pick so it re-resolves the week at
        // the write and refuses one that rolled over while the draft sat open.
        // An explicit override IS a named week (the forward-shift's own target),
        // not a choice, so it deliberately carries no `weekChoice` — checking a
        // shifted week against "this/next" would refuse the very correction the
        // dialog just offered.
        ...(overrideWeekStart ? {} : { weekChoice: effectiveWeekChoice }),
      })

      // FEAT-243 / UX-470: the applied read-aloud gets its Curriculum row — an
      // enrichment beside Apply (like the chapter pool below), not part of the
      // day writes. Awaited so a failure can be said in the confirmation rather
      // than lost under the snacks that follow; one transaction, one document.
      const readAloudRowStatus = selectedBook ? await ensureReadAloudRow(selectedBook) : null

      // Persist readAloudBookId to plannerDefaults so it carries to the next week
      void setDoc(doc(db, `families/${familyId}/settings/plannerDefaults`), {
        readAloudBook: selectedBook?.title ?? '',
        ...(selectedBook
          ? { readAloudBookId: selectedBook.id }
          : { readAloudBookId: deleteField() }),
        updatedAt: new Date().toISOString(),
      }, { merge: true })

      // Add "applied" message
      const appliedMsg: ChatMessage = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        // UX-63: there is no "Week" page in the nav — pointing at one sent the
        // parent hunting for a screen that does not exist. Today is where it lands.
        // FEAT-196 names the week it landed on, so a wrong pick surfaces here
        // rather than on Monday morning.
        text: `Plan applied to ${formatPlanningWeekLabel(effectiveWeekStart) || 'the week'}! Your weekly plan and daily checklists have been updated. It's all on Today.`,
        createdAt: new Date().toISOString(),
      }
      const updatedMessages = [...messages, appliedMsg]
      setMessages(updatedMessages)
      stampAskSource(requestSource)
      setApplied(true)
      setPlanDirty(false) // the plan is now saved to the days — no pending edits

      // Persist the applied conversation under the week actually written — for a
      // forward-shift that's the shifted week, not the stale one it was drafted
      // in, so reopening the upcoming week restores the applied plan (FEAT-112
      // follow-up). For a normal apply this resolves to the live conversationDocId.
      const persistPromise = persistConversation(
        {
          status: PlannerConversationStatus.Applied,
          messages: updatedMessages,
          currentDraft: appliedDraft,
          // UX-261, Codex round 1 (P2): the picks travel with the week they were
          // APPLIED to. A forward-shift writes `dailyPlans.planType` at the
          // shifted dates, so persisting the shifted conversation without them
          // would leave a target conversation that resolves every day as Full
          // while stored daily plans still read `life` — the reload disagreeing
          // with the days.
          dayTypes,
        },
        { docId: plannerConversationDocId(effectiveWeekStart, activeChildId), weekKey: effectiveWeekStart },
      )

      if (overrideWeekStart) {
        // Forward-shift: catch the page's live week up to the shifted week so
        // `weekRange` / `conversationDocId` (and every read/write derived from
        // them — the drawer's later `persistConversation`, the WeekPlan/day-doc
        // reads) re-key onto the week we just wrote to, instead of lingering on
        // the stale week until the next focus/tick (FEAT-112 follow-up: keeps
        // post-shift edits on the shifted conversation). Await the applied-
        // conversation write first so the re-keyed subscription finds it.
        await persistPromise.catch(() => {})
        // FEAT-196: drop any explicit pick as well as catching the day key up.
        // The shift wrote the DEFAULT week; leaving a stale "This week" selected
        // would leave the selector claiming a week the page is no longer on.
        setWeekChoice(null)
        refreshTodayKey()
      } else {
        void persistPromise
      }

      // UX-63: "This Week" is not a page either — see the applied message above.
      setSnack(
        readAloudRowStatus === 'failed'
          ? { text: `${appliedConfirmation(effectiveWeekStart)} ${READ_ALOUD_ADD_FAILED}`, severity: 'warning' }
          : { text: appliedConfirmation(effectiveWeekStart), severity: 'success' },
      )

      // Non-blocking (FEAT-43): batch-generate inline Help Card bodies for the
      // must-do Reading/Math items. Fire-and-forget — lock-in already succeeded;
      // any generation failure just leaves a card slot absent. The video half is
      // lazy-fetched later, on first card expand.
      if (activeChildId) {
        void generateHelpCardsForPlan({
          familyId,
          childId: activeChildId,
          // Same reason as the lesson cards above — a help card is a paid call.
          days: appliedDraft.days,
          aiChat,
        }).catch((err) => {
          console.warn('[HelpCards] Batch generation failed (non-blocking):', err)
        })
      }

      // Non-blocking: generate chapter question pool for selected library book
      if (selectedBook && activeChildId) {
        const generatePool = async () => {
          try {
            setSnack({ text: `Generating chapter questions for ${selectedBook.title}...`, severity: 'info' })

            const progressId = bookProgressDocId(activeChildId, selectedBook.id)
            const progressRef = doc(bookProgressCollection(familyId), progressId)

            // UX-464 — one shared batching path: copies the family's existing
            // pool to every kid first (FEAT-19), then generates ONLY the
            // chapters no kid has, a batch at a time, writing each batch as it
            // lands. A batch that fails keeps the earlier ones; Retry finishes
            // the rest.
            const outcome = await generateChapterQuestionsInBatches({
              familyId,
              children,
              book: selectedBook,
              requestChildId: activeChildId,
              childName: activeChild?.name,
              weekTheme: weekPlan?.theme,
              weekVirtue: weekPlan?.virtue,
              chat: aiChat,
              onProgress: (p) => setSnack({ text: chapterProgressLine(p), severity: 'info' }),
            })
            const message = chapterGenerationMessage(outcome, selectedBook.title)
            const failed = outcome.kind === ChapterGenerationKind.Partial
              || outcome.kind === ChapterGenerationKind.ReadFailed
            setSnack({
              text: message.text,
              severity: failed ? 'warning' : message.severity,
              ...(failed ? { action: { label: 'Retry', onClick: () => void generatePool() } } : {}),
            })

            // Refresh bookProgress state for the active child (the one viewing this page).
            const refreshed = await getDoc(progressRef)
            if (refreshed.exists()) {
              setBookProgress({ ...refreshed.data() as BookProgress, id: refreshed.id })
            }
          } catch (err) {
            console.error('Failed to generate chapter questions', err)
            setSnack({
              text: "Couldn't generate chapter questions.",
              severity: 'warning',
              action: { label: 'Retry', onClick: () => void generatePool() },
            })
          }
        }
        void generatePool()
      }
    } catch (err) {
      console.error('Failed to apply plan', err)
      // A refusal Apply wrote FOR the parent (a stale week, a capability block)
      // is shown verbatim — it names what happened and what to do. A genuine
      // write failure keeps the generic line: its message is a Firestore string
      // and putting that on screen is noise, not honesty (FEAT-196).
      const refusal = err instanceof WeekApplyError ? err.reason : undefined
      setSnack({
        text: refusal ? (err as WeekApplyError).message : 'Failed to apply plan.',
        severity: refusal === 'stale-week' ? 'warning' : 'error',
      })
    }
  }, [activeChildId, familyId, weekRange.start, effectiveWeekChoice, currentDraft, messages, persistConversation, generateActivity, subjectToActivityType, selectedBook, activeChild, weekPlan, aiChat, children, activityConfigs, refreshTodayKey, dayTypes, filteredAppBlocks, ensureReadAloudRow, liveAskSource, stampAskSource])

  // Quick suggestion handler - sends the text immediately
  const handleQuickSuggestion = useCallback((text: string) => {
    // If AI is enabled, route through handleSend for full AI support
    if (isEnabled(AIFeatureFlag.AiPlanning) && activeChildId) {
      void handleSend(text)
      return
    }

    // Local logic path: apply adjustment immediately
    const userMsg: ChatMessage = {
      id: generateItemId(),
      role: ChatMessageRole.User,
      text,
      createdAt: new Date().toISOString(),
    }
    const intent = parseAdjustmentIntent(text)
    let assistantReply: ChatMessage

    if (intent && currentDraft) {
      const newAdjustments = [...adjustments, intent]
      const assignments = photoLabelsToAssignments(photoLabels)
      const draft = shapeDraft(generateDraftPlanFromInputs({
        snapshot,
        hoursPerDay,
        appBlocks: filteredAppBlocks,
        assignments,
        adjustments: newAdjustments,
        subjectTimeDefaults: { ...DEFAULT_SUBJECT_MINUTES, ...subjectTimeDefaults },
      }))
      setCurrentDraft(draft)
      setAdjustments(newAdjustments)
      assistantReply = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: describeAdjustment(intent) + ' Here\'s the updated plan:',
        draftPlan: draft,
        createdAt: new Date().toISOString(),
      }
    } else {
      assistantReply = {
        id: generateItemId(),
        role: ChatMessageRole.Assistant,
        text: 'Could not parse that adjustment.',
        createdAt: new Date().toISOString(),
      }
    }

    const updatedMessages = [...messages, userMsg, assistantReply]
    setMessages(updatedMessages)
    setInputText('')
    void persistConversation({
      messages: updatedMessages,
      currentDraft: currentDraft ?? undefined,
      ...(applied ? { status: PlannerConversationStatus.Applied } : {}),
    })
  }, [currentDraft, adjustments, photoLabels, snapshot, hoursPerDay, filteredAppBlocks, messages, persistConversation, applied, subjectTimeDefaults, isEnabled, activeChildId, handleSend, shapeDraft])

  // Generate activity for a plan item
  const handleGenerateActivity = useCallback(async (item: DraftPlanItem) => {
    if (!activeChildId) return
    setGeneratingItemId(item.id)
    setGeneratedActivity(null)
    setGeneratedPlanItem(null)
    setLessonCardSaved(false)

    const activityType = subjectToActivityType(item.subjectBucket)
    // Transient generation hint for the lesson-card CF only — NOT a persisted tag.
    // Persisted item tags come from the FEAT-72 parse-time catalog backfill.
    const skillTag = item.skillTags[0] || `${item.subjectBucket.toLowerCase()}.general`

    try {
      const response = await generateActivity({
        familyId,
        childId: activeChildId,
        activityType,
        skillTag,
        estimatedMinutes: item.estimatedMinutes,
      })

      setGeneratedActivity(response.activity)
      setGeneratedPlanItem(item)
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to generate activity.'
      setSnack({ text: `${errMsg} Try again.`, severity: 'error' })
    } finally {
      setGeneratingItemId(null)
    }
  }, [activeChildId, familyId, generateActivity, subjectToActivityType])

  // Save generated activity as a LessonCard in Firestore
  const handleSaveLessonCard = useCallback(async () => {
    if (!activeChildId || !generatedActivity || !generatedPlanItem) return
    setLessonCardSaving(true)
    try {
      const lessonCard: Omit<LessonCard, 'id'> = {
        childId: activeChildId,
        planItemId: generatedPlanItem.id,
        title: generatedActivity.title,
        durationMinutes: generatedPlanItem.estimatedMinutes,
        objective: generatedActivity.objective,
        materials: generatedActivity.materials,
        steps: generatedActivity.steps,
        supports: [],
        evidenceChecks: generatedActivity.successCriteria,
        skillTags: generatedPlanItem.skillTags,
        ...(generatedPlanItem.ladderRef ? { ladderRef: generatedPlanItem.ladderRef } : {}),
        createdAt: new Date().toISOString(),
      }
      await addDoc(lessonCardsCollection(familyId), lessonCard)
      setLessonCardSaved(true)
      setSnack({ text: 'Lesson card saved!', severity: 'success' })
    } catch (err) {
      console.error('Failed to save lesson card', err)
      setSnack({ text: 'Failed to save lesson card.', severity: 'error' })
    } finally {
      setLessonCardSaving(false)
    }
  }, [activeChildId, familyId, generatedActivity, generatedPlanItem])

  const handleClosePreview = useCallback(() => {
    setGeneratedActivity(null)
    setGeneratedPlanItem(null)
    setLessonCardSaved(false)
  }, [])

  const handlePrintWeekMaterials = useCallback(async () => {
    if (!activeChildId || !currentDraft) return

    const routineWorkbookPattern = /(workbook|practice page|lesson\s*\d+|daily review|drill)/i
    const printableDays = currentDraft.days
      .map((day) => {
        const focusItems = day.items.filter((item) => (
          item.accepted
          && !item.isAppBlock
          && !routineWorkbookPattern.test(item.title)
        ))
        return { ...day, items: focusItems }
      })
      .filter((day) => day.items.length > 0)

    if (printableDays.length === 0) {
      setSnack({
        text: 'No themed/focus activities found to print yet. Try accepting a few focus items first.',
        severity: 'warning',
      })
      return
    }

    const childName = activeChild?.name ?? 'Student'
    const dayPrompts = printableDays.map((day) => {
      return `===== ${day.day} =====
${buildMaterialsPrompt(
  day,
  {
    name: childName,
    birthdate: activeChild?.birthdate,
    grade: activeChild?.grade,
    motivators: activeChild?.motivators,
    interests: activeChild?.interests,
    strengths: activeChild?.strengths,
  },
  snapshot,
  weekPlan?.theme,
  weekPlan?.conundrum,
  weekPlan?.virtue,
  weekPlan?.scriptureRef,
  weekPlan?.scriptureText,
)}
`
    }).join('\n\n')

    const packetPrompt = `Create ONE weekly printable packet in valid HTML (single <html> document) using the day-by-day prompts below.

PACKET REQUIREMENTS:
- Focus on themed/focus work (Stonebridge theme, conundrum tie-ins, reflection/discussion prompts).
- Do NOT generate routine workbook blocks or repetitive daily drill sheets.
- Keep each day in its own section with clear ${childName}-friendly headings.
- Include concise answer keys where appropriate.
- Return ONLY HTML.

${dayPrompts}`

    try {
      setPrintingMaterials(true)
      setSnack({ text: 'Generating print packet...', severity: 'info' })
      const response = await aiChat({
        familyId,
        childId: activeChildId,
        taskType: TaskType.Generate,
        messages: [{ role: 'user', content: packetPrompt }],
      })
      if (!response?.message) {
        setSnack({ text: 'Could not generate print packet. Please try again.', severity: 'error' })
        return
      }
      openPrintWindow(response.message, `${childName} Week Materials`)
      setSnack({ text: 'Print packet ready.', severity: 'success' })
    } catch (err) {
      console.error('Failed to print week materials', err)
      setSnack({ text: 'Failed to generate print packet.', severity: 'error' })
    } finally {
      setPrintingMaterials(false)
    }
  }, [activeChildId, currentDraft, activeChild, snapshot, weekPlan, aiChat, familyId])

  // Reset conversation state (shared by both Start New Plan and Clear Applied Plan)
  const resetConversationState = useCallback(async () => {
    setMessages([])
    setCurrentDraft(null)
    setApplied(false)
    setPhotoLabels([])
    setAdjustments([])
    setSetupComplete(false)
    autoSuggestTriggered.current = false
    setWeekEnergy('full')
    setWeekNotes('')
    setForceSetup(false)
    setExcludedWorkbookIds(new Set())

    // UX-261, Codex round 1 (P1): day types are RESET, not dropped.
    //
    // Redo clears the applied plan from the days, but `dailyPlans.planType` is a
    // different collection and this handler never touched it. Simply forgetting
    // the picks would leave a stored `life` behind with nothing left to correct
    // it — `writeDayTypePlanTypes` returns early on an empty config, so the next
    // Apply would write Tuesday a fresh checklist that Today then hides, which
    // is exactly the state `plannedPlanTypeWrite`'s revert rule exists to
    // prevent. Carrying the days forward as **Normal** hands that rule the input
    // it needs: the next Apply takes each stored `life` back to `normal`, and
    // still never touches an `mvd` the parent chose on Today.
    const clearedDayTypes = dayTypes.map((d) => ({ ...d, dayType: DayType.Normal }))
    setDayTypes(clearedDayTypes)

    if (conversationDocId) {
      const ref = doc(plannerConversationsCollection(familyId), conversationDocId)
      await setDoc(ref, {
        childId: activeChildId,
        weekKey: weekRange.start,
        status: PlannerConversationStatus.Draft,
        messages: [],
        availableHoursPerDay: hoursPerDay,
        appBlocks: filteredAppBlocks,
        assignments: [],
        ...(clearedDayTypes.length > 0 ? { dayTypes: clearedDayTypes } : {}),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    }
  }, [conversationDocId, familyId, activeChildId, weekRange.start, hoursPerDay, filteredAppBlocks, dayTypes])

  // Redo Plan handler: clears applied plan from Today/Week AND resets conversation
  const handleRedoPlan = useCallback(async () => {
    setConfirmNewPlan(false)
    if (!activeChildId || !currentDraft) return

    // Past-week backstop (mirrors handleApplyPlan's FEAT-112 guard, which this
    // sibling path lacked): never run the destructive clear against a week that
    // has already passed. A stale tab could carry a past week key here, and
    // clearing dead dates would attack the historical record. Redo has no
    // forward-shift, so warn and stop rather than offering to retarget.
    if (isPlanningWeekPast(weekRange.start, todayKey())) {
      setSnack({
        text: 'That week has already passed — nothing was cleared. Completed work and logged time stay put.',
        severity: 'info',
      })
      return
    }

    try {
      // Remove planner-generated blocks and checklist from each day's DayLog
      for (const dayPlan of currentDraft.days) {
        if (!WEEK_DAYS.includes(dayPlan.day as typeof WEEK_DAYS[number])) continue

        const dateKey = dateKeyForDayPlan(weekRange.start, dayPlan.day as typeof WEEK_DAYS[number])

        const docId = dayLogDocId(dateKey, activeChildId)
        const dayLogRef = doc(daysCollection(familyId), docId)
        const dayLogSnap = await getDoc(dayLogRef)
        if (dayLogSnap.exists()) {
          const existing = dayLogSnap.data()
          // Reuse the FEAT-111 apply-reset guards instead of a raw
          // `source === 'manual'` filter (which destroyed completed planner work
          // and its logged minutes — the FEAT-113 P0 hotfix). Keep completed
          // items (+ their minutes / evidence) and manual items; keep any block
          // carrying logged actualMinutes. Only un-started planner residue is
          // cleared — the feature's actual purpose. Routed through the FEAT-114
          // preservation guard so a regression can't silently ship the old
          // "manual-only" filter again — see `applyReset.ts` (HARD CONSTRAINT).
          const retainedChecklist = retainChecklistForApply(existing.checklist ?? [])
          const retainedBlocks = retainBlocksForApply(existing.blocks ?? [])
          await updateDayLogGuarded(
            dayLogRef,
            { checklist: retainedChecklist, blocks: retainedBlocks },
            'redo-plan',
          )
        }
      }

      // Remove childGoals from week doc
      const weekRef = doc(weeksCollection(familyId), weekRange.start)
      const weekSnap = await getDoc(weekRef)
      if (weekSnap.exists()) {
        const existing = weekSnap.data()
        const updatedGoals = (existing.childGoals ?? []).filter(
          (g: { childId: string }) => g.childId !== activeChildId,
        )
        await setDoc(weekRef, { ...existing, childGoals: updatedGoals })
      }

      // Reset conversation state to start fresh
      await resetConversationState()
      setSnack({ text: 'Plan cleared and conversation reset. Start fresh!', severity: 'success' })
    } catch (err) {
      console.error('Failed to redo plan', err)
      setSnack({ text: 'Failed to redo plan.', severity: 'error' })
    }
  }, [activeChildId, currentDraft, familyId, weekRange.start, resetConversationState])

  return (
    <Page>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="h4" component="h1">Plan My Week</Typography>
          {/* UX-243: the subtitle says which of the three steps this screen is,
              instead of describing all three identically on each of them. */}
          <Typography color="text.secondary" variant="body2">
            {plannerPhaseLine(phase)}
          </Typography>
        </Box>
        {/* UX-242: `title` is a hover tooltip and never opens on a phone, so on
            the device this page is built for the control had no name at all. */}
        <IconButton
          onClick={() => setDrawerOpen(true)}
          title="What Shelly is planning with"
          aria-label="What Shelly is planning with"
        >
          <InfoOutlinedIcon />
        </IconButton>
      </Stack>

      {/* UX-425 / UX-426: the selector is gone (the shell's chip is the one
          place a parent chooses the child), but this page's heading is *Plan My
          Week* and names nobody — and Apply writes `days`, `weeks` and
          `dailyPlans` for one boy. So the sentence stays where the control was. */}
      <ActiveChildLine hint />

      {activeChildId && (
        <>
          {/* Proposed adjustment handed off from Shelly chat (chunk 2A/2).
              Surfaced for review — it's already folded into the week notes /
              generation context. Shelly still reviews + locks in below; this
              banner never writes the plan. */}
          {pendingAdjustment && pendingAdjustment.childId === activeChildId && (
            <Alert
              severity="info"
              icon={<InfoOutlinedIcon fontSize="inherit" />}
              onClose={() => setPendingAdjustment(null)}
              sx={{ mb: 1 }}
            >
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Proposed adjustment from your chat: {pendingAdjustment.summary}
              </Typography>
              {pendingAdjustment.rationale && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Why: {pendingAdjustment.rationale}
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                It's added to your week notes below — review and generate or lock in your plan as usual.
              </Typography>
            </Alert>
          )}

          {/* UX-256: on Friday and Saturday the default rolls forward, so a
              parent opening the planner to change something on TODAY lands on
              next week's empty setup card and has to notice the selector. One
              sentence naming the live week, and only when all three of its
              conditions hold — there really is an applied plan for it, the page
              really is showing the other week, and she has not chosen a week
              herself. Parent-gated on capability like every other control here;
              a kid profile never reaches a week selector's default at all. */}
          {isParent && liveWeekNotice && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {liveWeekNotice}
            </Typography>
          )}

          {/* FEAT-196: which week is being planned, said out loud and picked by
              the parent rather than guessed from the weekday. Live in every
              phase — a conversation is stored per week, so switching loads that
              week's own draft rather than discarding this one, and switching
              back brings it straight back. */}
          <PlanningWeekSelector
            options={planningWeek.options}
            value={effectiveWeekChoice}
            onChange={setWeekChoice}
          />

          {/* Plan Summary Panel (pinned above chat) */}
          <PlanSummaryPanel
            hoursPerDay={hoursPerDay}
            appBlocks={filteredAppBlocks}
            prioritySkills={snapshot?.prioritySkills ?? []}
            currentDraft={currentDraft}
            masteryReviewLine={masteryReviewLine}
          />

          {phase === 'setup' && (!snapshot || snapshot.prioritySkills.length === 0) && (() => {
            const hasRecentEval = recentEvalDate &&
              (Date.now() - new Date(recentEvalDate).getTime()) < 7 * 24 * 60 * 60 * 1000
            return !hasRecentEval ? (
              <Alert severity="info" sx={{ mb: 1 }}>
                No skill snapshot yet for {activeChild?.name ?? 'this child'}. Run a Knowledge Mine evaluation first for better plan personalization.
              </Alert>
            ) : null
          })()}

          {phase === 'setup' && hasPriorPlan === null && (
            <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper', display: 'flex', justifyContent: 'center' }}>
              <LoadingState size={24} />
            </Box>
          )}

          {phase === 'setup' && hasPriorPlan === false && (
            <PlannerSetupWizard
              childName={activeChild?.name ?? 'your child'}
              // UX-183: the Generate button names the week the selector holds —
              // the SAME resolved `weekRange` Apply writes to, never a second copy.
              weekStart={weekRange.start}
              weekEnergy={weekEnergy}
              onWeekEnergyChange={setWeekEnergy}
              chapterBooks={chapterBooks}
              selectedBook={selectedBook}
              onSelectedBookChange={handleSelectedBookChange}
              onBookAdded={handleBookAdded}
              onLookupBook={handleLookupBook}
              bookProgress={bookProgress}
              chapterBooksLoading={chapterBooksLoading}
              chapterBooksLoadError={chapterBooksLoadError}
              weekNotes={weekNotes}
              onWeekNotesChange={setWeekNotes}
              masterySummary={masterySummary}
              formatSkillLabel={formatSkillLabel}
              photoLabels={photoLabels}
              onLabelsChange={setPhotoLabels}
              onPhotoCapture={handlePhotoCapture}
              uploading={uploading}
              workbookConfigs={workbookConfigs}
              onScanCapture={handleScanCapture}
              scanLoading={scanLoading}
              scanResult={scanRecord?.results ?? null}
              scanError={scanError ?? null}
              onScanClear={clearScan}
              onScanAccept={handleScanAccept}
              activityConfigs={activityConfigs}
              // UX-241: the card's "View/Edit Activities" link is gated on this
              // callback and the page never passed one, so the wall of activity
              // names — the surface where a week of duplicates sat visible
              // (UX-231) — had no way out to the screen that can fix them.
              onViewActivities={() => navigate('/progress?tab=curriculum')}
              onSubmitPhotos={handleSubmitPhotos}
              onSetupComplete={handleSetupComplete}
              generatingWeek={generatingWeek}
            />
          )}

          {phase === 'setup' && hasPriorPlan === true && (
            <PlannerCompactSetup
              childName={activeChild?.name ?? 'your child'}
              weekRangeLabel={`Planning ${formatPlanningWeekLabel(weekRange.start)}`}
              weekStart={weekRange.start}
              weekEnergy={weekEnergy}
              onWeekEnergyChange={setWeekEnergy}
              chapterBooks={chapterBooks}
              selectedBook={selectedBook}
              onSelectedBookChange={handleSelectedBookChange}
              onBookAdded={handleBookAdded}
              onLookupBook={handleLookupBook}
              bookProgress={bookProgress}
              chapterBooksLoading={chapterBooksLoading}
              chapterBooksLoadError={chapterBooksLoadError}
              workbookConfigs={workbookConfigs}
              excludedWorkbookIds={excludedWorkbookIds}
              onToggleWorkbook={(id) => {
                setExcludedWorkbookIds((prev) => {
                  const next = new Set(prev)
                  if (next.has(id)) next.delete(id)
                  else next.add(id)
                  return next
                })
              }}
              onAddWorkbook={isParent ? () => setAddItemTarget({ scope: addItemScope, dayIndex: null }) : undefined}
              weekNotes={weekNotes}
              onWeekNotesChange={setWeekNotes}
              onGenerate={handleSetupComplete}
              onRepeatLastWeek={handleRepeatLastWeek}
              generatingWeek={generatingWeek}
              repeatingWeek={repeatingWeek}
              canRepeatLastWeek={!!lastPlanDraft}
            />
          )}

          {/* One-line ambient foundation focus (FEAT-65, §7.3) — sourced from the
              learner model's synthesis; taps through to the Foundations tab.
              Renders nothing when the model is empty / no-data.

              UX-247: it used to sit directly under the child chips, where its
              four-to-six lines at 390px pushed the week selector and the whole
              setup card below the fold — the thing the app wants to say standing
              in front of the thing the parent came to do. It is neither clamped
              nor truncated here; it is MOVED, so the full sentence still reads in
              one piece. Below the setup card it lands above the day cards in
              review and active, which is where a line about *what the plan should
              emphasise* is actually useful: context for the plan she is reading,
              not a gate before the plan she is making. */}
          {!isLoading && !loadFailed && childrenFamilyId === familyId && activeChild?.id === activeChildId && (
            <FoundationsFocusLine childId={activeChildId} />
          )}

          {phase === 'review' && (
            <Box>
              <Button
                size="small"
                variant="text"
                onClick={handleEditSetup}
                sx={{ textTransform: 'none', p: 0, minWidth: 0 }}
              >
                ← Edit setup
              </Button>
            </Box>
          )}

          {phase === 'review' && weekPlan && (
            <WeekFocusPanel weekPlan={weekPlan} onUpdateField={updateWeekField} />
          )}

          {phase === 'review' && (
            <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper' }}>
              <Typography variant="subtitle2" gutterBottom>Read-Aloud Book</Typography>
              <ChapterBookPicker
                chapterBooks={chapterBooks}
                selectedBook={selectedBook}
                onSelectedBookChange={handleBookChangeAndPersist}
                onBookAdded={handleBookAdded}
                bookProgress={bookProgress}
                variant="compact"
                loading={chapterBooksLoading}
                loadError={chapterBooksLoadError}
                onLookup={handleLookupBook}
              />
              <ReadAloudCurriculumNotices
                showAdd={showReadAloudAdd}
                adding={addingReadAloud}
                onAdd={() => void handleAddReadAloudRow()}
                earlierRows={[]}
                onConfirmFinish={handleFinishEarlierReadAloud}
              />
            </Box>
          )}

          {phase === 'review' && currentDraft && (
            <Box>
              <PlanDayCards
                draft={currentDraft}
                hoursPerDay={hoursPerDay}
                // UX-244: `PlanSummaryPanel` is pinned above this card in every
                // phase and already carries this exact sentence, so passing it
                // here printed it twice on one screen. The pinned copy is the
                // one kept — it is also the only one at setup, where there are
                // no day cards.
                readAloudBook={readAloudBook}
                weekStart={weekRange.start}
                snapshot={snapshot}
                onToggleItem={handleToggleItem}
                onGenerateActivity={handleGenerateActivity}
                generatingItemId={generatingItemId}
                applied={applied}
                onMoveItem={handleMoveItem}
                onRemoveItem={handleRemoveItem}
                onUpdateTime={handleUpdateTime}
                onAddItem={isParent ? (dayIndex) => setAddItemTarget({ scope: addItemScope, dayIndex }) : undefined}
                onMoveItemToDay={isParent ? (dayIndex, itemIndex) => setMoveTarget({ dayIndex, itemIndex }) : undefined}
                onSwapWatchItem={isParent ? (dayIndex, itemIndex) => setSwapTarget({ dayIndex, itemIndex }) : undefined}
                itemEditLockReason={itemEditLockReason}
                dayTypes={dayTypes}
                onDayTypeChange={isParent ? handleDayTypeChange : undefined}
              />

              {/* FEAT-111 P3: sticky/floating Apply bar — pinned to the viewport
                  bottom while the seven day cards scroll above it, so Apply is
                  reachable on a phone without scrolling past every card. */}
              <StickyApplyBar
                planDirty={planDirty}
                onApply={() => handleApplyPlan()}
                applyLabel={applyButtonLabel(weekRange.start)}
              />
            </Box>
          )}

          {phase === 'active' && (
            <>
              {/* Applied plan alert + navigation */}
              <Alert severity="success" sx={{ display: 'flex', alignItems: 'center' }}>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body2" fontWeight={600}>Plan applied!</Typography>
                  <Typography variant="body2">{activeChild?.name ?? 'Your child'}&apos;s week is ready.</Typography>
                </Box>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => navigate('/today')}
                  sx={{ ml: 2, whiteSpace: 'nowrap' }}
                >
                  Go to Today
                </Button>
              </Alert>

              {/* Read-aloud book picker (active phase) */}
              <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper' }}>
                <Typography variant="subtitle2" gutterBottom>Read-Aloud Book</Typography>
                <ChapterBookPicker
                  chapterBooks={chapterBooks}
                  selectedBook={selectedBook}
                  onSelectedBookChange={handleBookChangeAndPersist}
                  onBookAdded={handleBookAdded}
                  bookProgress={bookProgress}
                  variant="compact"
                  loading={chapterBooksLoading}
                  loadError={chapterBooksLoadError}
                  onLookup={handleLookupBook}
                />
                <ReadAloudCurriculumNotices
                  showAdd={showReadAloudAdd}
                  adding={addingReadAloud}
                  onAdd={() => void handleAddReadAloudRow()}
                  earlierRows={earlierReadAloudRows}
                  onConfirmFinish={handleFinishEarlierReadAloud}
                />
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  Today&apos;s chapter question won&apos;t regenerate automatically — open the Today page and tap Refresh on the chapter question card.
                </Typography>
              </Box>

              {/* FEAT-132: the week's days stay visible AFTER Apply, so "Add a
                  video" is still reachable once the week is live — device
                  testing found the planner's add path disappeared at exactly the
                  moment a parent reaches for it.
                  FEAT-138: this view is no longer read-only. Remove, move-to-
                  another-day and change-video are live here, each written
                  straight into the saved day (there is no Apply bar to flush a
                  draft edit, which is exactly why they used to be gated off).
                  Still gated: the acceptance toggle, activity generation, the
                  within-day reorder, and — deliberately — planned minutes. A row
                  the child has already finished refuses all of it and says so. */}
              {currentDraft && (
                <PlanDayCards
                  draft={currentDraft}
                  hoursPerDay={hoursPerDay}
                  // UX-244 — see the review-phase card above.
                  readAloudBook={readAloudBook}
                  weekStart={weekRange.start}
                  snapshot={snapshot}
                  generatingItemId={generatingItemId}
                  applied
                  onAddItem={isParent ? (dayIndex) => setAddItemTarget({ scope: addItemScope, dayIndex }) : undefined}
                  onRemoveItem={isParent ? handleRemoveItem : undefined}
                  onMoveItemToDay={isParent ? (dayIndex, itemIndex) => setMoveTarget({ dayIndex, itemIndex }) : undefined}
                  onSwapWatchItem={isParent ? (dayIndex, itemIndex) => setSwapTarget({ dayIndex, itemIndex }) : undefined}
                  itemEditLockReason={itemEditLockReason}
                  dayTypes={dayTypes}
                  onDayTypeChange={isParent ? handleDayTypeChange : undefined}
                />
              )}
            </>
          )}

          {phase === 'review' && currentDraft && (
            <>
              {/* UX-245: this used to carry its own "Want to adjust anything?"
                  caption directly above `QuickSuggestionButtons`, which renders
                  "Quick adjustments:" as its first line — two labels, stacked,
                  for one row of chips. */}
              <QuickSuggestionButtons onSelect={handleQuickSuggestion} visible />

              {/* Apply now lives in the sticky bar above the day cards (FEAT-111
                  P3); this row keeps the secondary Print action. */}
              <Button
                variant="outlined"
                size="large"
                onClick={handlePrintWeekMaterials}
                disabled={printingMaterials || aiLoading}
                fullWidth
              >
                {printingMaterials ? 'Generating print packet...' : 'Print Week Materials'}
              </Button>
            </>
          )}

          {phase === 'active' && (
            <>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => setConfirmNewPlan(true)}
                fullWidth
                size="small"
              >
                {/* UX-246: one action, one name. The button said "Start Over
                    (Redo Plan)" — two names for one destructive control — and
                    the dialog it opens is titled "Redo Plan?" and confirms with
                    "Redo Plan". The dialog's word wins. */}
                Redo Plan
              </Button>

              <Dialog open={confirmNewPlan} onClose={() => setConfirmNewPlan(false)}>
                <DialogTitle>Redo Plan?</DialogTitle>
                <DialogContent>
                  <DialogContentText>
                    This clears the planned items from your days so you can start fresh.
                    Anything already completed, and the time already logged, stays. Continue?
                  </DialogContentText>
                </DialogContent>
                <DialogActions>
                  <Button onClick={() => setConfirmNewPlan(false)}>Cancel</Button>
                  <Button onClick={handleRedoPlan} variant="contained">Redo Plan</Button>
                </DialogActions>
              </Dialog>
            </>
          )}

          {/* Global chat drawer — collapsed by default, available across all
              phases as the power-user escape hatch.

              UX-255: it used to render ABOVE the quick-adjust chips and Print
              Week Materials, so on the review screen the two ordinary ways to
              change a plan sat underneath the one labelled *(advanced)*. The
              advanced thing goes at the bottom — on every phase, which is why it
              is last in the tree rather than merely below the review block. */}
          <PlannerChatDrawer
            messages={messages}
            inputText={inputText}
            onInputChange={setInputText}
            onSend={() => handleSend()}
            loading={aiLoading}
            messagesEndRef={chatEndRef}
            {...(askHandoffSource ? { askHandoffSource } : {})}
            authorizeHandoff={authorizeAskHandoff}
          />
        </>
      )}

      <ContextDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        child={activeChild ?? null}
        weekKey={weekRange.start}
        hoursPerDay={hoursPerDay}
        appBlocks={filteredAppBlocks}
        snapshot={snapshot}
      />

      {/* FEAT-112 P4: past-week apply backstop. Non-blaming; offers a one-tap
          forward-shift to the correct upcoming week rather than writing to
          dates that have already passed. */}
      <Dialog open={pastWeekBlock !== null} onClose={() => setPastWeekBlock(null)}>
        <DialogTitle>Plan the upcoming week?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pastWeekBlock
              ? `This plan targets ${formatPlanningWeekLabel(pastWeekBlock.attempted)}, which has already passed. Want to apply it to ${formatPlanningWeekLabel(pastWeekBlock.shifted)} instead?`
              : ''}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPastWeekBlock(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              const shifted = pastWeekBlock?.shifted
              setPastWeekBlock(null)
              if (shifted) void handleApplyPlan(shifted)
            }}
          >
            {pastWeekBlock ? `Apply to ${formatPlanningWeekLabel(pastWeekBlock.shifted)}` : 'Apply to upcoming week'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snack !== null}
        autoHideDuration={snack?.action ? 10000 : 4000}
        onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setSnack(null)}
          severity={snack?.severity ?? 'error'}
          variant="filled"
          sx={{ width: '100%' }}
          action={snack?.action ? (
            <Button color="inherit" size="small" onClick={() => { snack.action!.onClick(); setSnack(null) }}>
              {snack.action.label}
            </Button>
          ) : undefined}
        >
          {snack?.text}
        </Alert>
      </Snackbar>

      {/* Generate activity loading overlay */}
      {generateLoading && (
        <Box
          sx={{
            position: 'fixed',
            bottom: 80,
            right: 24,
            bgcolor: 'background.paper',
            borderRadius: 2,
            boxShadow: 3,
            px: 2,
            py: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <LoadingState size={20} />
          <Typography variant="body2">Generating activity...</Typography>
        </Box>
      )}

      {/* Lesson card preview dialog */}
      {generatedActivity && generatedPlanItem && (
        <LessonCardPreview
          open
          onClose={handleClosePreview}
          activity={generatedActivity}
          planItem={generatedPlanItem}
          saved={lessonCardSaved}
          saving={lessonCardSaving}
          onSave={handleSaveLessonCard}
        />
      )}

      {isParent && activeChildId && activeChild && addItemTarget?.scope === addItemScope && (
        <PlannerAddItemDialog
          key={`${addItemScope}/${addItemTarget.dayIndex}`}
          familyId={familyId} childId={activeChildId} childName={activeChild.name}
          dayLabel={addItemTarget.dayIndex !== null && currentDraft?.days[addItemTarget.dayIndex]
            ? `${currentDraft.days[addItemTarget.dayIndex].day}, ${dateKeyForDayPlan(weekRange.start, currentDraft.days[addItemTarget.dayIndex].day as typeof WEEK_DAYS[number])}`
            : undefined}
          applied={applied} configs={activityConfigs} loading={activityConfigsLoading} error={activityConfigsError}
          onClose={() => setAddItemTarget(null)}
          onResourceSaved={name => setSnack({ text: `Saved ${name} to ${activeChild.name}'s Curriculum. Your current week is unchanged.`, severity: 'success' })}
          onVideo={() => {
            setWatchPickerScope(addItemScope)
            setWatchPickerDay(addItemTarget.dayIndex)
            setAddItemTarget(null)
          }}
          onAdd={async config => {
            if (!currentDraft || addItemTarget.dayIndex === null) throw new Error('Choose a day first.')
            const generation = addGeneration.current
            const updated = await addCurriculumItemToPlan({
              canEdit: isParent, familyId, childId: activeChildId, weekStart: weekRange.start,
              draft: currentDraft, dayIndex: addItemTarget.dayIndex, applied, config,
            })
            if (addGeneration.current === generation) {
              setCurrentDraft(updated)
              if (!applied) setPlanDirty(true)
              setSnack({ text: applied ? `Added ${config.name} to ${activeChild.name}'s day.` : `Added ${config.name} to the draft. Apply the plan to save it.`, severity: 'success' })
            }
            if (applied) {
              // The day is already saved. A failed mirror sync must not invite a duplicate add.
              try { await persistConversation({ currentDraft: updated }) }
              catch (err) {
                console.warn('[Planner] Item saved but conversation sync failed', err)
                if (addGeneration.current === generation) setSnack({ text: 'Item added to the day, but the planner view could not sync. The saved checklist has it.', severity: 'warning' })
              }
            }
          }}
        />
      )}

      {/* Watch Vehicle — pick a vetted video to plan onto the chosen day (FEAT-104).
          FEAT-107: parents can vet a new video in inline (no trip to the library)
          and jump to the full library for bulk curation. Both affordances are
          gated to parents — omitting the handlers hides them for kids. */}
      <WatchLibraryPicker
        open={isParent && watchPickerDay !== null && watchPickerScope === addItemScope}
        onClose={() => setWatchPickerDay(null)}
        /* The full in-scope library — the picker itself drops retired entries
           (FEAT-129), so a retired video can never be planned from any caller. */
        videos={watchVideos}
        loading={watchLoading}
        error={watchError}
        onSelect={(video) => {
          if (isParent && watchPickerScope === addItemScope && watchPickerDay !== null) void handleAddWatchItem(watchPickerDay, video)
          setWatchPickerDay(null)
        }}
        onAddVideo={isParent ? async (video) => { await addWatchVideo(video) } : undefined}
        onManageLibrary={isParent ? () => navigate('/watch') : undefined}
      />

      {/* FEAT-138: change which video a planned row points at. The SAME picker
          as the add path, so the retired-video filter (FEAT-129) comes along —
          a retired video must never become plannable again, on either path. */}
      <WatchLibraryPicker
        open={swapTarget !== null}
        onClose={() => setSwapTarget(null)}
        videos={watchVideos}
        loading={watchLoading}
        error={watchError}
        onSelect={(video) => {
          if (swapTarget) handleSwapWatchItem(swapTarget.dayIndex, swapTarget.itemIndex, video)
          setSwapTarget(null)
        }}
        onAddVideo={isParent ? async (video) => { await addWatchVideo(video) } : undefined}
        onManageLibrary={isParent ? () => navigate('/watch') : undefined}
      />

      {/* UX-232: the ✕ edits the draft, and the draft is regenerated from
          Curriculum — so a row taken off this week comes back on the next Redo.
          Say so, and offer the second step, as its own confirmed act. Rendered
          at the top level rather than inside a phase block because the ✕ is
          offered on more than one phase. */}
      <Dialog open={removedItemFollowUp !== null} onClose={() => setRemovedItemFollowUp(null)}>
        <DialogTitle>
          {removedItemFollowUp ? removedItemFollowUpTitle(removedItemFollowUp) : ''}
        </DialogTitle>
        <DialogContent>
          {/* One spaced paragraph per sentence, as Curriculum's own delete
              dialog renders this same warning — a five-sentence block on a
              phone is a wall, and this is the screen where the words have to
              be read before an irreversible tap. */}
          {(removedItemFollowUp ? removedItemFollowUpParagraphs(removedItemFollowUp) : []).map(
            (line, i) => (
              <DialogContentText key={line} sx={i === 0 ? undefined : { mt: 1.5 }}>
                {line}
              </DialogContentText>
            ),
          )}
        </DialogContent>
        <DialogActions>
          {/* Declining leaves the draft edit exactly as it is today. */}
          <Button onClick={() => setRemovedItemFollowUp(null)}>{REMOVED_ITEM_KEEP_LABEL}</Button>
          <Button onClick={handleConfirmRemoveFromCurriculum} color="error" variant="contained">
            {REMOVED_ITEM_DELETE_LABEL}
          </Button>
        </DialogActions>
      </Dialog>

      {/* FEAT-138: "it's happening Thursday now". */}
      <MoveToDayDialog
        open={moveTarget !== null}
        itemLabel={
          moveTarget && currentDraft
            ? currentDraft.days[moveTarget.dayIndex]?.items[moveTarget.itemIndex]?.title ?? ''
            : ''
        }
        options={WEEK_DAYS.map((day) => ({
          dateKey: dateKeyForDayPlan(weekRange.start, day),
          label: day,
        }))}
        currentDateKey={
          moveTarget && currentDraft
            ? (() => {
                const day = currentDraft.days[moveTarget.dayIndex]?.day
                return day && WEEK_DAYS.includes(day as typeof WEEK_DAYS[number])
                  ? dateKeyForDayPlan(weekRange.start, day as typeof WEEK_DAYS[number])
                  : ''
              })()
            : ''
        }
        onClose={() => setMoveTarget(null)}
        onPick={(dateKey) => {
          const day = WEEK_DAYS.find(
            (d) => dateKeyForDayPlan(weekRange.start, d) === dateKey,
          )
          if (moveTarget && day) handleMoveItemToDay(moveTarget.dayIndex, moveTarget.itemIndex, day)
          setMoveTarget(null)
        }}
      />
    </Page>
  )
}
