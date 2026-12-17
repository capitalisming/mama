import {renderCard, projectQR} from './card.js'

// The public artwork uses only constants, so it can be prepared once per tab.
// Object URLs and File instances still belong to the individual dialog.
let artwork
function publicCard() {
  if (!artwork) artwork = renderCard().catch(error => {
    artwork = undefined
    throw error
  })
  return artwork
}

const filename = 'mam-polozhi-trubku.png'
function fileForShare(blob) {
  try {
    if (!navigator.share || !navigator.canShare) return null
    const file = new File([blob], filename, {type:'image/png'})
    return navigator.canShare({files:[file]}) ? file : null
  } catch {
    return null
  }
}

class PublicInvite extends HTMLElement {
  connectedCallback() {
    this.replaceChildren(document.querySelector('#publicInvite').content.cloneNode(true))
    // Start after the result screen has had a chance to paint.
    requestAnimationFrame(() => {
      if (this.isConnected) publicCard().catch(() => {})
    })
    const modal = this.querySelector('dialog')
    const image = modal.querySelector('img')
    const code = modal.querySelector('canvas')
    const zoom = modal.querySelector('[data-action=zoom]')
    const open = modal.querySelector('a')
    const status = modal.querySelector('[role=status]')
    const download = modal.querySelector('[data-action=download]')
    const share = modal.querySelector('[data-action=share]')
    const retry = modal.querySelector('[data-action=retry]')
    let url, file, generation = 0
    const busy = () => ['preparing','sharing','downloading'].includes(this.dataset.state)
    const state = (value, message = '') => {
      this.dataset.state = value
      status.textContent = message
      download.disabled = !url || busy()
      share.disabled = busy()
      share.hidden = !file
      zoom.hidden = !url
      download.classList.toggle('primary', !file)
      retry.hidden = value !== 'error' || !!url
    }
    this.release = () => {
      generation++
      if (url) URL.revokeObjectURL(url)
      url = file = null
      code.hidden = true
      zoom.textContent = 'Увеличить QR'
      image.hidden = open.hidden = true
      image.removeAttribute('src')
      open.removeAttribute('href')
      state('idle')
    }
    this.release()
    const prepare = async () => {
      if (busy()) return
      const id = ++generation
      state('preparing','Готовим карточку…')
      try {
        const blob = await publicCard()
        if (generation !== id || !modal.open) return
        url = URL.createObjectURL(blob)
        file = fileForShare(blob)
        open.href = image.src = url
        image.hidden = open.hidden = false
        state('ready')
      } catch {
        if (generation === id) state('error','Не удалось создать PNG. Попробуй ещё раз.')
      }
    }
    this.querySelector('#invite').onclick = () => {
      if (modal.open) return
      modal.showModal()
      prepare()
    }
    modal.onclose = () => { if (!modal.open) this.release() }
    retry.onclick = prepare
    zoom.onclick = () => {
      if (code.hidden) {
        try { projectQR(code) } catch {
          state('error','Не удалось увеличить QR. Открой изображение.')
          return
        }
      }
      code.hidden = !code.hidden
      image.hidden = !code.hidden
      zoom.textContent = code.hidden ? 'Увеличить QR' : 'Вся карточка'
    }
    share.onclick = async () => {
      if (!file || busy()) return
      const id = generation
      state('sharing','Выбери, с кем поделиться.')
      try {
        await navigator.share({files:[file]})
        if (generation === id) state('ready')
      } catch (e) {
        if (generation !== id) return
        if (e.name === 'AbortError') state('cancelled','Отправка отменена.')
        else state('error','Не удалось поделиться. Скачай PNG или открой изображение.')
      }
    }
    download.onclick = () => {
      if (!url || busy()) return
      const id = generation
      state('downloading')
      const link = document.createElement('a')
      link.download = filename
      link.href = url
      try {
        modal.append(link)
        link.click()
        setTimeout(() => {
          if (generation === id) state('ready','Если загрузка не началась, открой изображение и сохрани его вручную.')
        }, 600)
      } catch {
        state('error','Открой изображение и сохрани его вручную.')
      } finally {
        link.remove()
      }
    }
  }
  disconnectedCallback() { this.release() }
}

customElements.define('public-invite', PublicInvite)
