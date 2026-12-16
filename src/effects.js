let audioCtx = null
export let sfxMuted = false

export function toggleMute() {
  sfxMuted = !sfxMuted
  return sfxMuted
}

function ctx() {
  if (!audioCtx && typeof window !== 'undefined') {
    const AC = window.AudioContext || window.webkitAudioContext
    if (AC) audioCtx = new AC()
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume()
  return audioCtx
}

export function playSfx(type = 'slam') {
  if (sfxMuted) return
  const ac = ctx()
  if (!ac) return
  const now = ac.currentTime

  if (type === 'slam') {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18)
    gain.gain.setValueAtTime(0.35, now)
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2)
    osc.connect(gain).connect(ac.destination)
    osc.start(now)
    osc.stop(now + 0.2)
  } else if (type === 'tv') {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(520, now)
    osc.frequency.setValueAtTime(780, now + 0.04)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.09)
    osc.connect(gain).connect(ac.destination)
    osc.start(now)
    osc.stop(now + 0.09)
  } else if (type === 'l1') {
    ;[440, 554, 659].forEach((freq, i) => {
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.06)
      gain.gain.setValueAtTime(0.14, now + i * 0.06)
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.06 + 0.16)
      osc.connect(gain).connect(ac.destination)
      osc.start(now + i * 0.06)
      osc.stop(now + i * 0.06 + 0.16)
    })
  } else if (type === 'gavel') {
    ;[0, 0.17].forEach(offset => {
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(190, now + offset)
      osc.frequency.exponentialRampToValueAtTime(55, now + offset + 0.12)
      gain.gain.setValueAtTime(0.32, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.14)
      osc.connect(gain).connect(ac.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.14)
    })
  }
}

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
