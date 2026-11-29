/**
 * A light tap on the phone. Android: vibrate. iOS Safari (18+) has no vibrate API,
 * but toggling a native switch control gives the system tick, so we flip a hidden one.
 */
let label: HTMLLabelElement | undefined

export const haptic = () => {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(12)
      return
    }
    if (!label) {
      label = document.createElement('label')
      label.ariaHidden = 'true'
      label.style.display = 'none'
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      label.appendChild(input)
      document.body.appendChild(label)
    }
    label.click()
  } catch (e) {
    // No haptics here; the screen still shows the tap
  }
}
