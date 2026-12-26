import React from 'react'
import { render } from '@testing-library/react'
import { it,expect,vi } from 'vitest'
import { Card,StudioSession } from './Card'

it.each([['family','b'],['other','a']])('rejects a misbound chooser for %s / %s', (familyId,childId)=>{
  const session={scope:{familyId:'family',childId:'a'},allowed:vi.fn(()=>true)}
  const {container} = render(<StudioSession.Provider value={session}>
    <Card familyId={familyId} childId={childId} claim={vi.fn()}/>
  </StudioSession.Provider>)
  expect(container.childElementCount).toBe(0)
  expect(session.allowed).not.toHaveBeenCalled()
})
