export function isBankDemo(search){
  return new URLSearchParams(search).get('b2b')==='1'
}

export function bankUrl(href,active){
  const url=new URL(href)
  if(active)url.searchParams.set('b2b','1')
  else url.searchParams.delete('b2b')
  return url.href
}

// Keep a single trainer instance. Changing the frame has no game or audio side effects.
export function mountBankDemo(root,t){
  const toggle=root.querySelector('#b2b')
  const bar=root.querySelector('#bankBar')
  const card=root.querySelector('#bankInfo')
  const protect=root.querySelector('#protectParents')
  function render(){
    const active=isBankDemo(location.search)
    root.classList.toggle('bank',active)
    toggle.setAttribute('aria-pressed',String(active))
    bar.hidden=card.hidden=!active
    bar.querySelector('strong').textContent=t('bankTitle')
    card.textContent=t('bankPitch')
    protect.textContent=t('bankProtect')
    toggle.textContent=t('bankDemo')
  }
  toggle.onclick=()=>{
    history.replaceState(history.state,'',bankUrl(location.href,!isBankDemo(location.search)))
    render()
  }
  protect.onclick=()=>root.querySelector('#start')?.click()
  window.addEventListener('popstate',render)
  render()
  return render
}
