import { createContext, useContext } from 'react'
import { UserProfile } from '../../src/core/types/enums'

export const Identity = createContext(null)
export const useAuth = () => useContext(Identity).scope
export function useProfile() {
  const {name} = useContext(Identity)
  return {profile:name === 'parent' ? UserProfile.Parents :
    name === 'B' ? UserProfile.London : UserProfile.Lincoln}
}
export const PROFILE_CHILDREN = [
  {profile:UserProfile.Lincoln,name:'Player A'},
  {profile:UserProfile.London,name:'Player B'},
]
export function useChildren() {
  const {name,scope:{familyId,childId},mapped} = useContext(Identity)
  return {
    selectedChildId:childId, childrenFamilyId:familyId, isLoading:name === 'loading',
    children:[{id:childId,name:mapped ? (name === 'B' ? 'Player B' : 'Player A') : 'Unknown'}],
  }
}
