export const nights=['SS..','SG..','.S.G','..GS']
export const names={S:'Shadow',G:'Fog','.':'Clear'}
export const actions={watch:'Watch',fetch:'Fetch'}
export const cost=sky=>sky==='G'?2:1

// Each step is a complete, inspectable decision on a disposable lamp.
// Village stock, clock and active job never enter the simulation.
export function decision(before,sky,rule,hand){
  const branch=hand?'hand':sky==='S'&&rule.shadow?'shadow':before<rule.below?'below':'else'
  const action=hand || (branch==='shadow'?rule.shadow:branch==='below'?'fetch':'watch')
  const filled=action==='fetch'?Math.min(4,before+2):before
  const miss=filled<cost(sky)?'Lamp went out':sky==='S'&&action!=='watch'?'Shadow slipped past':''
  return {sky,branch,action,before,filled,fuel:Math.max(0,filled-cost(sky)),miss}
}
