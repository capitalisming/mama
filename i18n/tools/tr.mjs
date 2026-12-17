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
