import type { ComponentType } from 'react'

declare const Release: ComponentType<{
  familyId: string
  childId: string
  claim: () => (() => void) | null
}>
export default Release
