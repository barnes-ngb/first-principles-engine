import {title,validName} from './trailCrew.js'
export function uniqueName(book,load){
  let name='Bring '+load+(load===1?' log':' logs')
  const root=name
  for(let n=2;book.some(c=>c.name===name);n++)name=root+' ('+n+')'
  return name
}

export function notebook({save,draw,reset,edit}){
  let page=0, removing=false, naming=null
  function browse(n){page=n;removing=false;draw()}
  function name(t,draft){
    naming=uniqueName(t.book??[],draft.load)
    draw()
  }
  function show({t,note,row,button},draft){
    const book=t.book??[]
    if(draft){
      note('Name your card · '+title(draft.to))
      const input=document.createElement('input')
      input.value=naming
      input.maxLength=24
      input.autocomplete='off'
      input.setAttribute('aria-label','Card name')
      input.style.cssText='box-sizing:border-box;width:100%;min-width:0;font-size:18px;padding:10px;border-radius:10px'
      row().append(input)
      const hint=note('Save a copy. Helpers wait for Apply.')
      const r=row()
      const keep=button(r,'Save card',()=>save(t=>{
        t.book??=[]
        t.book.push({name:naming.trim(),rule:{...draft}})
        return 'Saved to Notebook. Open it to try a copy!'
      },reset),true)
      input.oninput=()=>{
        naming=input.value
        const used=book.some(c=>c.name===naming.trim())
        keep.disabled=!validName(naming.trim())||used
        hint.textContent=used?'Pick a different name.':keep.disabled?'Try a short name.':'Save a copy. Helpers wait for Apply.'
      }
      input.oninput()
      button(r,'Back to rule',()=>{naming=null;draw()})
      return
    }
    note('📖 Notebook · '+(page+1)+' of '+book.length)
    const {name,rule}=book[page]
    note(name,'trail-count').style.overflowWrap='anywhere'
    note('🐾 '+rule.keep+' 🪵  ·  📦 '+rule.load+' → '+title(rule.to))
    if(removing){
      note('Remove this card from your notebook?')
      const r=row()
      button(r,'Remove card',()=>save(t=>{
        t.book.splice(page,1)
        if(!t.book.length)delete t.book
        return 'Card removed.'
      },reset))
      button(r,'Keep it',()=>browse(page),true)
      return
    }
    const nav=row()
    button(nav,'Previous',()=>browse(page-1),false,!page)
    button(nav,'Next',()=>browse(page+1),false,page+1===book.length)
    const r=row()
    button(r,'Make a copy',()=>edit(rule),true)
    button(r,'Remove…',()=>{removing=true;draw()})
    button(r,'Close book',()=>{reset();draw()})
  }
  return {browse,name,show,clear(){naming=null},get naming(){return naming!==null}}
}
