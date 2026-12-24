const copy = document.querySelector('nav button')
const address = document.querySelector('a[href^="mailto:"]').getAttribute('href').slice(7)
const statusText = document.querySelector('[role="status"]')
let clearMessage

function revealAddress() {
  statusText.textContent = address
  window.getSelection()?.selectAllChildren(statusText)
}

if (navigator.clipboard?.writeText) {
  copy.hidden = false
  copy.addEventListener('click', async () => {
    clearTimeout(clearMessage)
    try {
      await navigator.clipboard.writeText(address)
      statusText.textContent = 'Email address copied'
      clearMessage = setTimeout(() => { statusText.textContent = '' }, 3500)
    } catch {
      revealAddress()
    }
  })
} else {
  statusText.textContent = address
}
