export function burstStars(el, symbols = ['★', '💥', '⚡', '✨']) {
  if (!el) return
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2

  for (let i = 0; i < 10; i++) {
    const node = document.createElement('span')
    node.className = 'comic-particle'
    node.textContent = symbols[i % symbols.length]
    const angle = (Math.PI * 2 * i) / 10
    const dist = 45 + Math.random() * 55
    node.style.left = `${cx}px`
    node.style.top = `${cy}px`
    node.style.setProperty('--dx', `${Math.cos(angle) * dist}px`)
    node.style.setProperty('--dy', `${Math.sin(angle) * dist - 20}px`)
    document.body.appendChild(node)
    setTimeout(() => node.remove(), 760)
  }
}
