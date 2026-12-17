// Reference lookup for i18n/ky.json (same code is quoted in i18n/README-ky.md).
export function makeTranslator(ky,onMiss=()=>{}){
  const templates=ky.templates.map(([src,rep])=>[new RegExp(src,'gu'),rep])
  const sentence=/(?<=[.!?…])\s+(?=[«"(+−0-9A-ZА-ЯЁ])/u
  function one(core){
    if(!core)return core
    if(Object.hasOwn(ky.exact,core))return ky.exact[core]
    if(core.includes('\n'))return core.split(/(\n+)/).map(p=>/^\n+$/.test(p)?p:one(p)).join('')
    const parts=core.split(sentence)
    if(parts.length>1)return parts.map(one).join(' ')
    let out=core
    for(const [re,rep] of templates)out=out.replace(re,(...m)=>rep.replace(/\$(\d)/g,(_,i)=>tr(m[+i]??'')))
    if(out===core)onMiss(core)
    return out
  }
  function tr(s){
    const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s)
    return m[1]+one(m[2])+m[3]
  }
  return tr
}

export let tr = text => text

export function installKyrgyz(ky) {
  tr = makeTranslator(ky)
  document.title = ky.meta.brand_ky
  document.querySelector('.brand').lastChild.data = ky.meta.brand_ky

  const attrs = ['title','aria-label','placeholder','alt']
  const translated = new WeakMap()
  function update(node) {
    const text = node.nodeValue
    if (!text.trim() || translated.get(node) === text) return
    const value = tr(text)
    translated.set(node,value)
    if (value !== text) node.nodeValue = value
  }
  function translate(node) {
    if (node.nodeType === Node.TEXT_NODE) return update(node)
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script,style,template,[translate=no]')) return
    for (const name of attrs) {
      const attr = node.getAttributeNode(name)
      if (attr) update(attr)
    }
    node.childNodes.forEach(translate)
  }
  translate(document.body)
  new MutationObserver(records => {
    for (const {target,type,addedNodes,attributeName} of records) {
      const element = target.nodeType === Node.TEXT_NODE ? target.parentElement : target
      if (!target.isConnected || element.closest('[translate=no]')) continue
      if (type === 'childList') addedNodes.forEach(translate)
      else if (type === 'characterData') update(target)
      else if (target.hasAttribute(attributeName)) update(target.getAttributeNode(attributeName))
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs})
}
