import './style.css'
import './effects.css'
import { burstStars, playSfx, sfxMuted, toggleMute } from './effects.js'
import { createPublicClient, fallback, http, toHex } from 'viem'
import { mainnet } from 'viem/chains'
import { parseBounty } from './core/bounty-parser.js'
import { createEvaluationPlan } from './core/evaluation-planner.js'

const $ = s => document.querySelector(s)
const app = $('#app')

const CHAT_ADDRESS = '0x3165Ad535cFde975687fcB1999a7b6F8E9b1C6D0'
const PRESETS = [
  { chain: 'base', id: 1601, label: 'Base #1601 (ChatEVM)' },
  { chain: 'base', id: 1592, label: 'Base #1592' },
  { chain: 'base', id: 1588, label: 'Base #1588' },
  { chain: 'base', id: 1586, label: 'Base #1586' },
  { chain: 'base', id: 1585, label: 'Base #1585' }
]

const answerType = {
  type: 'tuple',
  components: [
    { name: 'read', type: 'bytes' },
    { name: 'reply', type: 'bytes' },
    { name: 'seed', type: 'bytes32' }
  ]
}

const chatAbi = [
  { type: 'function', name: 'card', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'chat', stateMutability: 'view', inputs: [{ name: 'prompt', type: 'bytes' }], outputs: [answerType] },
  {
    type: 'function', name: 'replay', stateMutability: 'view',
    inputs: [{ name: 'prompt', type: 'bytes' }, { name: 'seed', type: 'bytes32' }],
    outputs: [answerType]
  }
]

const client = createPublicClient({
  chain: mainnet,
  transport: fallback([
    http('https://ethereum-rpc.publicnode.com', { timeout: 20000 }),
    http('https://eth.llamarpc.com', { timeout: 20000 }),
    http('https://1rpc.io/eth', { timeout: 20000 })
  ])
})

let activeChain = 'base'
let activeBountyId = 1601
let bounty = null
let selectedClaim = null
let comicPage = 0
let briefcaseOpened = false
let tvChannel = 'auto'
let gavelSmashed = false
  selectedCheckIdx = 0
let selectedCheckIdx = 0
let audit = null

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
})[c])

const decode = hex => new TextDecoder().decode(
  Uint8Array.from(hex.slice(2).match(/.{1,2}/g) || [], b => parseInt(b, 16))
)

function linksIn(text = '') {
  const m = text.match(/https?:\/\/[^\s)<>]+/gi) || []
  return [...new Set(m.map(x => x.replace(/[.,;]+$/, '')))]
}

function githubRepo(text = '') {
  const m = text.match(/https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i)
  return m ? m[1].replace(/\.git$/, '') : ''
}

function websiteLink(text = '') {
  return linksIn(text).find(u =>
    !/github\.com|poidh\.xyz|etherscan\.io|basescan\.org|x\.com|twitter\.com|farcaster/i.test(u)
  ) || ''
}

function normalizeMediaUrl(url = '') {
  if (!url) return ''
  if (url.startsWith('ipfs://')) return `https://ipfs.io/ipfs/${url.slice(7).replace(/^ipfs\//, '')}`
  if (url.startsWith('ar://')) return `https://arweave.net/${url.slice(5)}`
  return url
}

function imageLink(claim) {
  const direct = claim?.image || claim?.thumbnail || claim?.imageUrl
  if (direct) return normalizeMediaUrl(direct)
  const urls = linksIn(claim?.description || '')
  const img = urls.find(x => /\.(png|jpg|jpeg|webp|gif|svg)(\?|$)/i.test(x))
  if (img) return normalizeMediaUrl(img)
  if (claim?.uri) return normalizeMediaUrl(claim.uri)
  return ''
}

async function resolveClaimImage(claim) {
  const raw = imageLink(claim)
  if (!raw || !/^https?:\/\//i.test(raw)) return ''
  if (/\.(png|jpg|jpeg|webp|gif|svg)(\?|$)/i.test(raw)) return raw
  try {
    const res = await fetch(raw, { signal: AbortSignal.timeout(5000) })
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json') || ct.includes('text/plain')) {
      const json = await res.json()
      if (json?.image) return normalizeMediaUrl(json.image)
    }
  } catch {}
  return raw
}

const profileCache = new Map()

function claimAddr(claim) {
  return claim?.issuerAddress || claim?.issuer || ''
}

function claimAvatar(claim) {
  const addr = claimAddr(claim)
  const cached = addr ? profileCache.get(addr.toLowerCase()) : null
  if (cached?.avatar) return cached.avatar
  if (claim?.pfp) return claim.pfp
  if (claim?.avatar) return claim.avatar
  if (addr) return `https://effigy.im/a/${addr}.svg`
  return './favicon.svg'
}

function claimHandle(claim) {
  if (claim?.farcasterHandle) return `@${claim.farcasterHandle}`
  if (claim?.issuerName) return claim.issuerName
  if (claim?.twitterHandle) return `@${claim.twitterHandle}`
  const addr = claimAddr(claim)
  const cached = addr ? profileCache.get(addr.toLowerCase()) : null
  if (cached?.name) return cached.name
  return shortAddr(addr)
}

async function resolveIssuerProfiles(claims = []) {
  await Promise.all(claims.map(async claim => {
    const addr = claimAddr(claim)
    if (!addr) return
    const key = addr.toLowerCase()
    if (profileCache.has(key)) return

    const tryUrls = []
    if (claim?.farcasterHandle) {
      tryUrls.push(`https://api.web3.bio/profile/farcaster/${encodeURIComponent(claim.farcasterHandle)}`)
    }
    tryUrls.push(`https://api.web3.bio/profile/${addr}`)

    for (const url of tryUrls) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
        if (!res.ok) continue
        const data = await res.json()
        const list = Array.isArray(data) ? data : [data]
        const hit = list.find(x => x?.platform === 'farcaster' && x?.avatar) || list.find(x => x?.avatar) || list[0]
        if (hit?.avatar) {
          profileCache.set(key, {
            avatar: normalizeMediaUrl(hit.avatar),
            name: hit.identity || hit.displayName || shortAddr(addr)
          })
          return
        }
      } catch {}
    }

    try {
      const res2 = await fetch(`https://ensdata.net/${addr}?farcaster=true`, { signal: AbortSignal.timeout(5000) })
      if (res2.ok) {
        const d = await res2.json()
        const fcAvatar = d?.farcaster?.pfp_url || d?.avatar_small || d?.avatar || ''
        const name = d?.farcaster?.username ? `@${d.farcaster.username}` : (d?.ens || shortAddr(addr))
        if (fcAvatar) {
          profileCache.set(key, { avatar: normalizeMediaUrl(fcAvatar), name })
          return
        }
      }
    } catch {}

    if (claim?.twitterHandle) {
      profileCache.set(key, {
        avatar: `https://unavatar.io/x/${encodeURIComponent(claim.twitterHandle)}`,
        name: `@${claim.twitterHandle}`
      })
    }
  }))

  if (comicPage === 0) showCover()
  else if (comicPage === 1) renderPage()
}

function shortAddr(addr = '') {
  if (!addr) return 'Unknown'
  return addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr
}

function judgePortrait(mood = 'idle') {
  const badge = { idle: '⚖️', thinking: '🧐', shocked: '❗', happy: '✨', angry: '💢' }[mood] || '⚖️'
  const mouth = {
    idle: '<path d="M52 84 Q70 96 88 84 Q70 90 52 84 Z" fill="#fff" stroke="#0a0a0a" stroke-width="3"/><path d="M58 88 L58 84 M66 90 L66 85 M74 90 L74 85 M82 88 L82 84" stroke="#0a0a0a" stroke-width="2"/>',
    thinking: '<path d="M56 87 Q70 83 84 88" stroke="#0a0a0a" stroke-width="3.5" fill="none"/>',
    shocked: '<ellipse cx="70" cy="88" rx="14" ry="11" fill="#450a0a" stroke="#0a0a0a" stroke-width="3.5"/><path d="M58 84 L62 88 L66 83 L70 88 L74 83 L78 88 L82 84" fill="#fff" stroke="#0a0a0a" stroke-width="1.5"/>',
    happy: '<path d="M48 80 Q70 105 92 80 Z" fill="#450a0a" stroke="#0a0a0a" stroke-width="3.5"/><path d="M52 81 L56 87 L62 81 L68 87 L74 81 L80 87 L86 81 Z" fill="#fff" stroke="#0a0a0a" stroke-width="1.5"/><ellipse cx="70" cy="94" rx="10" ry="5" fill="#fb7185"/>',
    angry: '<path d="M50 92 Q70 76 90 92 Z" fill="#450a0a" stroke="#0a0a0a" stroke-width="3.5"/><path d="M55 90 L60 84 L65 90 L70 84 L75 90 L80 84 L85 90" fill="#fff" stroke="#0a0a0a" stroke-width="1.5"/>'
  }[mood] || ''

  return `
    <div class="judge-wrap mood-${esc(mood)}">
      <svg viewBox="0 0 140 145" width="155" height="160" class="judge-avatar" style="background:#d6c7b2" aria-label="Manga Judge">
        <!-- Crown -->
        <polygon points="44,32 50,12 62,24 70,8 78,24 90,12 96,32" fill="#9333ea" stroke="#0a0a0a" stroke-width="3.5" stroke-linejoin="round"/>
        <rect x="42" y="30" width="56" height="8" rx="3" fill="#facc15" stroke="#0a0a0a" stroke-width="3"/>
        <circle cx="70" cy="21" r="3" fill="#facc15"/>
        <!-- Ears -->
        <circle cx="30" cy="62" r="11" fill="#fca5a5" stroke="#0a0a0a" stroke-width="3.5"/>
        <circle cx="110" cy="62" r="11" fill="#fca5a5" stroke="#0a0a0a" stroke-width="3.5"/>
        <!-- Head -->
        <rect x="34" y="36" width="72" height="66" rx="28" fill="#a16207" stroke="#0a0a0a" stroke-width="4"/>
        <ellipse cx="70" cy="78" rx="28" ry="20" fill="#fed7aa" stroke="#0a0a0a" stroke-width="3"/>
        <!-- Cool Teal-Striped Sunglasses -->
        <rect x="40" y="48" width="27" height="19" rx="5" fill="#0f172a" stroke="#0a0a0a" stroke-width="3.5"/>
        <rect x="73" y="48" width="27" height="19" rx="5" fill="#0f172a" stroke="#0a0a0a" stroke-width="3.5"/>
        <line x1="67" y1="55" x2="73" y2="55" stroke="#0a0a0a" stroke-width="4"/>
        <polygon points="45,51 53,51 47,64 42,64" fill="#2dd4bf"/>
        <polygon points="56,51 62,51 56,64 51,64" fill="#2dd4bf"/>
        <polygon points="78,51 86,51 80,64 75,64" fill="#2dd4bf"/>
        <polygon points="89,51 95,51 89,64 84,64" fill="#2dd4bf"/>
        <!-- Mouth -->
        ${mouth}
        <!-- White Robe + Red Sash -->
        <path d="M22 142 L32 102 L108 102 L118 142 Z" fill="#ffffff" stroke="#0a0a0a" stroke-width="4"/>
        <path d="M36 102 L104 136 L112 126 L48 102 Z" fill="#e11d48" stroke="#0a0a0a" stroke-width="3"/>
        <path d="M32 102 L108 102" stroke="#facc15" stroke-width="4"/>
        <!-- Gavel -->
        <rect x="104" y="88" width="26" height="14" rx="3" fill="#b45309" stroke="#0a0a0a" stroke-width="3.5"/>
        <rect x="114" y="102" width="7" height="28" fill="#78350f" stroke="#0a0a0a" stroke-width="3"/>
      </svg>
      <div class="mood-badge">${badge}</div>
    </div>
  `
}

function defendantPortrait(claim, nervous = true) {
  const pfp = claimAvatar(claim)
  return `
    <div class="defendant-card">
      <div style="position:relative;display:inline-block">
        <img src="${esc(pfp)}" alt="Submitter PFP" class="defendant-pfp" onerror="this.src='./favicon.svg'"/>
        <div style="position:absolute;top:-6px;right:-6px;background:#fff;border:2.5px solid #0a0a0a;border-radius:50%;padding:2px 6px;font-weight:900;font-size:0.9rem">${nervous ? '💧' : '😎'}</div>
      </div>
      <svg viewBox="0 0 140 58" width="140" height="58" style="display:block;margin:-8px auto 0">
        <path d="M28 56 L38 8 L102 8 L112 56 Z" fill="#2563eb" stroke="#0a0a0a" stroke-width="4"/>
        <rect x="82" y="16" width="44" height="32" rx="4" fill="#facc15" stroke="#0a0a0a" stroke-width="3.5"/>
        <rect x="92" y="9" width="18" height="8" rx="2" fill="#f59e0b" stroke="#0a0a0a" stroke-width="2.5"/>
        <text x="89" y="36" font-family="monospace" font-size="10" font-weight="bold" fill="#0a0a0a">PROOF</text>
      </svg>
      <div><span class="briefcase-prop">${esc(shortAddr(claim?.issuer))}</span></div>
    </div>
  `
}

function shell(content) {
  app.innerHTML = `
    <div class="manga-wrap" id="comic-root">
      <header class="manga-header">
        <a class="manga-brand" href="#" id="home-link">
          <span class="brand-stamp">VOL. #1601</span>
          <span>POIDH MANGA COURT<small>CHATEVM × POIDH</small></span>
        </a>
        <div style="display:flex;gap:0.35rem;align-items:center">
          <button class="issue-pill" id="sfx-toggle" style="cursor:pointer;border:2px solid #0a0a0a">${sfxMuted ? '🔇 MUTE' : '🔊 SFX'}</button>
          <div class="issue-pill">${esc(activeChain.toUpperCase())} #${esc(activeBountyId)}</div>
        </div>
      </header>
      <main>${content}</main>
      <footer class="manga-footer">
        <a href="https://poidh.xyz/${esc(activeChain)}/bounty/${esc(activeBountyId)}" target="_blank" rel="noopener">POIDH #${esc(activeBountyId)} ↗</a>
        <a href="https://chatevm.abxfs.app" target="_blank" rel="noopener">CHATEVM (@RyleyOh) ↗</a>
        <a href="https://poidh.xyz" target="_blank" rel="noopener">POIDH.XYZ ↗</a>
        <a href="https://github.com/andryaoe/poidh-oracle" target="_blank" rel="noopener">GITHUB SOURCE ↗</a>
      </footer>
    </div>
  `
  $('#home-link')?.addEventListener('click', e => { e.preventDefault(); showCover() })
  $('#sfx-toggle')?.addEventListener('click', e => {
    const muted = toggleMute()
    e.currentTarget.textContent = muted ? '🔇 MUTE' : '🔊 SFX'
    if (!muted) playSfx('tv')
  })
}

function showCover() {
  comicPage = 0
  const claims = bounty?.claims || []
  const title = bounty?.title || bounty?.name || `POIDH Bounty #${activeBountyId}`

  shell(`
    <section class="manga-page">
      <div class="manga-top-bar">
        <span class="manga-chapter">CHAPTER 01 — PICK YOUR DEFENDANT</span>
        <b>${claims.length} SUBMISSIONS</b>
      </div>
      <div class="manga-grid-cover">
        <div>
          <span class="sfx-burst">DODON!! OBJECTION!</span>
          <h1 class="manga-title">THE 200K-PARAM MANGA COURT</h1>
          <p><b>${esc(title)}</b></p>
          <p>
            Put any POIDH claim on trial in a Japanese-style interactive courtroom comic!
            Inspect the submitter's proof, tune the Courtroom TV, cross-examine
            <b>ChatEVM on Ethereum Mainnet</b>, and smash the gavel.
            <i>Human POIDH voters still decide the official winner.</i>
          </p>
        </div>
        <div class="speed-panel">
          <div class="manga-bubble"><small style="color:#e11d48;display:block">⚡ CHATEVM L1 JUDGE (0x3165...c6d0)</small>ALL RISE! PICK A DEFENDANT FOR ONCHAIN TRIAL!</div>
          ${judgePortrait('idle')}
        </div>
      </div>
    </section>

    <section class="bounty-bar">
      <b>⚖️ LOAD ANY ACTIVE POIDH BOUNTY:</b>
      <div class="bounty-inputs">
        <select id="chain-select">
          <option value="base" ${activeChain === 'base' ? 'selected' : ''}>Base</option>
          <option value="arbitrum" ${activeChain === 'arbitrum' ? 'selected' : ''}>Arbitrum</option>
          <option value="ethereum" ${activeChain === 'ethereum' ? 'selected' : ''}>Ethereum</option>
        </select>
        <input id="bounty-id-input" type="number" min="1" value="${esc(activeBountyId)}" placeholder="Bounty ID">
        <button class="manga-btn" id="load-bounty-btn">LOAD BOUNTY ▶</button>
      </div>
      <div class="preset-row">
        ${PRESETS.map(p => `
          <button class="preset-chip ${p.chain === activeChain && p.id === activeBountyId ? 'active' : ''}" data-chain="${p.chain}" data-id="${p.id}">
            ${esc(p.label)}
          </button>
        `).join('')}
      </div>
    </section>

    <section class="manga-page">
      <div class="manga-top-bar">
        <span class="manga-chapter">DEFENDANT ROSTER</span>
        <b>ZERO CHECKBOXES — AUTO AUDIT</b>
      </div>
      ${claims.length ? `
        <div class="case-grid">
          ${claims.map((claim, i) => `
            <button class="case-card" data-case="${i}">
              <div>
                <div class="case-card-head">
                  <img src="${esc(claimAvatar(claim))}" class="case-mini-pfp" alt="PFP" onerror="this.src='./favicon.svg'"/>
                  <div>
                    <b>CLAIM #${esc(claim.claimId)}</b><br>
                    <small>${esc(claimHandle(claim))}</small>
                  </div>
                  <span class="case-status">${claim.isAccepted ? 'WINNER' : 'TRIAL'}</span>
                </div>
                <h3 style="margin:0.3rem 0">${esc(claim.title || 'UNTITLED CLAIM')}</h3>
                <p style="font-size:0.84rem;color:#333">${esc((claim.description || 'No description.').slice(0, 100))}${(claim.description || '').length > 100 ? '…' : ''}</p>
              </div>
              <b style="color:#e11d48;font-size:0.82rem">OPEN MANGA TRIAL ▶</b>
            </button>
          `).join('')}
        </div>
      ` : `<p><b>No claims submitted to this bounty yet. Try another bounty above!</b></p>`}
    </section>
  `)

  $('#load-bounty-btn').addEventListener('click', () => {
    const chain = $('#chain-select').value
    const id = Number($('#bounty-id-input').value)
    if (id > 0) loadBounty(chain, id)
  })
  document.querySelectorAll('[data-chain]').forEach(b => b.addEventListener('click', () => loadBounty(b.dataset.chain, Number(b.dataset.id))))
  document.querySelectorAll('[data-case]').forEach(b => b.addEventListener('click', () => startTrial(claims[Number(b.dataset.case)])))
}

async function checkUrl(url) {
  if (!url) return { status: 'missing', detail: 'No URL provided.' }
  let parsed
  try { parsed = new URL(url) } catch { return { status: 'invalid', detail: 'Invalid URL.' } }
  try {
    const r = await fetch(parsed.href, { method: 'GET', mode: 'cors', signal: AbortSignal.timeout(8000) })
    return { status: r.ok ? 'verified' : 'unverified', detail: r.ok ? `HTTP ${r.status} Live` : `HTTP ${r.status}` }
  } catch {
    try {
      await fetch(parsed.href, { method: 'GET', mode: 'no-cors', signal: AbortSignal.timeout(8000) })
      return { status: 'verified', detail: 'Live server responded.' }
    } catch { return { status: 'unverified', detail: 'Unreachable or timed out.' } }
  }
}

async function checkGitHub(url) {
  if (!url) return { status: 'missing', detail: 'No GitHub link found.' }
  const repo = githubRepo(url)
  if (!repo) return { status: 'invalid', detail: 'Invalid GitHub URL.' }
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`, { signal: AbortSignal.timeout(8000) })
    if (!r.ok) return { status: 'unverified', detail: `GitHub API HTTP ${r.status}` }
    const d = await r.json()
    return d.private ? { status: 'unverified', detail: 'Repo is private.' } : { status: 'verified', detail: `${d.full_name} (Public · ★ ${d.stargazers_count ?? 0})` }
  } catch { return { status: 'unverified', detail: 'GitHub API unreachable.' } }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'any', 'into',
  'poidh', 'chatevm', 'bounty', 'bounties', 'claim', 'claims', 'onchain',
  'ethereum', 'mainnet', '200k', 'parameter', 'param', 'live', 'app'
])

function buildPrompts(claim, customText = '') {
  if (customText.trim()) {
    const clean = customText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).slice(0, 4)
    const out = []
    for (let i = clean.length; i >= 1; i--) out.push(clean.slice(0, i).join(' '))
    return out
  }
  const words = (claim?.title || claim?.description || 'oracle')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && w.length <= 10 && !STOP_WORDS.has(w))
  const unique = [...new Set(words)].slice(0, 2)
  const list = []
  if (unique.length >= 2) list.push(`rate ${unique[0]} ${unique[1]}`)
  if (unique.length >= 1) list.push(`rate ${unique[0]}`, unique[0])
  list.push('judge')
  return [...new Set(list)]
}

async function callChatEVM(claim, customText = '') {
  const [card, blockNumber] = await Promise.all([
    client.readContract({ address: CHAT_ADDRESS, abi: chatAbi, functionName: 'card' }),
    client.getBlockNumber()
  ])
  const model = JSON.parse(card)
  const candidates = buildPrompts(claim, customText)
  let promptHex = null, answer = null, lastErr = null

  for (const text of candidates) {
    const hex = toHex(text)
    try {
      answer = await client.readContract({ address: CHAT_ADDRESS, abi: chatAbi, functionName: 'chat', args: [hex], gas: 16777216n })
      promptHex = hex
      break
    } catch (e) { lastErr = e }
  }
  if (!answer || !promptHex) throw lastErr || new Error('ChatEVM reverted')

  const replay = await client.readContract({
    address: CHAT_ADDRESS, abi: chatAbi, functionName: 'replay', args: [promptHex, answer.seed], gas: 16777216n
  })

  return {
    model: model.name,
    promptHex,
    prompt: decode(answer.read),
    reply: decode(answer.reply),
    seed: answer.seed,
    blockNumber: blockNumber.toString(),
    replayVerified:
      answer.read.toLowerCase() === replay.read.toLowerCase() &&
      answer.reply.toLowerCase() === replay.reply.toLowerCase()
  }
}

async function startTrial(claim) {
  selectedClaim = claim
  comicPage = 1
  briefcaseOpened = false
  tvChannel = 'auto'
  gavelSmashed = false

  const desc = claim.description || ''
  const repo = githubRepo(desc)
  const website = websiteLink(desc)
  const initialImage = imageLink(claim)
  const github = repo ? `https://github.com/${repo}` : ''

  audit = { loading: true, website, github, image: initialImage, checks: [], score: 0, chat: null, chatError: null }
  renderPage()

  const resolvedImage = await resolveClaimImage(claim)
  const [webRes, gitRes, imgRes] = await Promise.all([
    checkUrl(website),
    checkGitHub(github),
    checkUrl(resolvedImage)
  ])
  let chat = null, chatError = null
  try { chat = await callChatEVM(claim); playSfx('l1') } catch (e) { chatError = e.shortMessage || e.message }

  const bountyText = `${bounty?.title || ''} ${bounty?.name || ''} ${bounty?.description || ''}`
  const isChatEvmBounty = activeBountyId === 1601 || /\bchatevm\b/i.test(bountyText)
  const isSoftwareBounty = !isChatEvmBounty && /\b(github|repository|website|smart contract|dapp|deploy)\b/i.test(bountyText)

  let checks
  if (isChatEvmBounty) {
    checks = [
      { name: 'Live Website Reachable', points: 25, earned: webRes.status === 'verified' ? 25 : 0, detail: website ? `${new URL(website).hostname} — ${webRes.detail}` : webRes.detail },
      { name: 'Public GitHub Repository', points: 20, earned: gitRes.status === 'verified' ? 20 : 0, detail: repo ? `${repo} — ${gitRes.detail}` : gitRes.detail },
      { name: 'Visual / OG Proof', points: 15, earned: imgRes.status === 'verified' ? 15 : 0, detail: imgRes.detail },
      { name: 'ChatEVM Integration', points: 15, earned: /chatevm|0x3165|eth_call|replay/i.test(desc) ? 15 : 5, detail: /chatevm|0x3165|eth_call|replay/i.test(desc) ? 'Referenced in submission.' : 'Not explicitly mentioned.' },
      { name: 'POIDH Integration', points: 15, earned: /poidh|\/data|0x5555|bounty/i.test(desc) ? 15 : 5, detail: /poidh|\/data|0x5555|bounty/i.test(desc) ? 'Referenced in submission.' : 'Not explicitly mentioned.' },
      { name: 'Credits & Links', points: 10, earned: /ryley|chatevm\.abxfs\.app|poidh\.xyz/i.test(desc) ? 10 : 5, detail: /ryley|chatevm\.abxfs\.app|poidh\.xyz/i.test(desc) ? 'Project credits detected.' : 'Add explicit credits to @RyleyOh & poidh.' }
    ]
  } else if (isSoftwareBounty) {
    checks = [
      { name: 'Live Website / App', points: 30, earned: webRes.status === 'verified' ? 30 : 0, detail: website ? `${new URL(website).hostname} — ${webRes.detail}` : webRes.detail },
      { name: 'Open Source GitHub', points: 25, earned: gitRes.status === 'verified' ? 25 : 0, detail: repo ? `${repo} — ${gitRes.detail}` : gitRes.detail },
      { name: 'Visual / Demo Proof', points: 20, earned: imgRes.status === 'verified' ? 20 : 0, detail: imgRes.detail },
      { name: 'ChatEVM L1 Testimony', points: 25, earned: chat ? 25 : 0, detail: chat ? `Block #${chat.blockNumber} — "${chat.reply}"` : 'ChatEVM unavailable.' }
    ]
  } else {
    const bountyWords = [...new Set(
      bountyText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
        .filter(w => w.length >= 4 && !STOP_WORDS.has(w))
    )].slice(0, 8)
    const claimText = `${claim.title || ''} ${desc}`.toLowerCase()
    const matched = bountyWords.filter(w => claimText.includes(w))
    const topicScore = bountyWords.length ? Math.min(30, Math.round((matched.length / Math.min(4, bountyWords.length)) * 30)) : 20

    checks = [
      { name: 'Visual / Photo Proof', points: 40, earned: imgRes.status === 'verified' ? 40 : (webRes.status === 'verified' ? 25 : 0), detail: resolvedImage ? imgRes.detail : webRes.detail },
      { name: `Bounty Topic Match (#${activeBountyId})`, points: 30, earned: Math.max(10, topicScore), detail: matched.length ? `Matched keywords: ${matched.slice(0, 4).join(', ')}` : 'Visual/title relevance requires human eyes.' },
      { name: 'Submission Clarity', points: 15, earned: desc.length > 20 ? 15 : 5, detail: desc.length > 20 ? `${desc.length} chars description.` : 'Very short description.' },
      { name: 'ChatEVM L1 Testimony', points: 15, earned: chat ? 15 : 0, detail: chat ? `Block #${chat.blockNumber}` : 'ChatEVM unavailable.' }
    ]
  }
  const score = checks.reduce((s, x) => s + x.earned, 0)
  audit = { ...audit, loading: false, image: resolvedImage, webRes, gitRes, imgRes, checks, score, chat, chatError }
  renderPage()
}

function navBar() {
  return `
    <div class="comic-nav">
      <button class="manga-btn secondary" id="prev-btn">${comicPage === 1 ? '← ALL DEFENDANTS' : '◀ PREV PAGE'}</button>
      <span class="issue-pill">MANGA PAGE ${comicPage} / 4</span>
      ${comicPage < 4
        ? `<button class="manga-btn ${(comicPage !== 1 || briefcaseOpened) && comicPage !== 4 ? 'guide-cta' : ''}" id="next-btn"><span class="guide-arrow">👉</span>NEXT ▶</button>`
        : `<button class="manga-btn cyan ${gavelSmashed ? 'guide-cta' : ''}" id="done-btn"><span class="guide-arrow">👉</span>NEW CASE ⚖️</button>`}
    </div>
  `
}

function renderPage() {
  const c = selectedClaim
  const s = audit
  const desc = c.description || 'No description provided.'
  let body = ''

  if (comicPage === 1) {
    body = `
      <section class="manga-page">
        <div class="manga-top-bar">
          <span class="manga-chapter">PAGE 1: THE DEFENDANT ENTERS</span>
          <b>CLAIM #${esc(c.claimId)}</b>
        </div>
        <div class="panel-duo">
          <div class="screentone-panel">
            <div class="manga-bubble">"Your Honor! I submitted Claim <b>#${esc(c.claimId)}</b>! Please inspect my proof!"</div>
            ${defendantPortrait(c, !briefcaseOpened)}
            <div style="margin-top:0.8rem">
              ${!briefcaseOpened ? '<div class="guide-hint">👇 TAP TO OPEN PROOF</div><br>' : ''}<button class="manga-btn crimson ${!briefcaseOpened ? 'guide-cta' : ''}" id="slam-btn">${briefcaseOpened ? '✓ BRIEFCASE OPENED!' : '💼 SLAM BRIEFCASE!'}</button>
            </div>
          </div>
          <div class="speed-panel">
            <div class="manga-bubble">"${briefcaseOpened ? 'GULP!! Papers flying everywhere! Put it on the Courtroom TV!' : 'Slam that briefcase on the desk so I can see what you built!'}"</div>
            ${judgePortrait(briefcaseOpened ? 'shocked' : 'idle')}
          </div>
        </div>
        <div class="bounty-bar ${briefcaseOpened ? '' : 'hidden'}" style="margin-top:1rem">
          <span class="sfx-burst">BAM!! *SLAM!*</span>
          <h3>${esc(c.title || 'Untitled Submission')}</h3>
          <p>${esc(desc.slice(0, 350))}${desc.length > 350 ? '…' : ''}</p>
        </div>
      </section>
    `
  } else if (comicPage === 2) {
    const mode = tvChannel === 'auto' ? (s.image ? 'photo' : s.website ? 'web' : 'static') : tvChannel
    let screen = ''
    if (mode === 'photo' && s.image) {
      screen = `<img src="${esc(s.image)}" class="tv-img" alt="Claim proof" onerror="this.outerHTML='<div class=tv-static>Image blocked.<br><a href=${esc(s.image)} target=_blank style=color:#facc15>Open Image ↗</a></div>'"/>`
    } else if (mode === 'web' && s.website) {
      screen = `<iframe src="${esc(s.website)}" class="tv-iframe" sandbox="allow-scripts allow-same-origin" loading="lazy"></iframe>`
    } else {
      screen = `<div class="tv-static">📺 *STATIC NOISE*<br><small>No previewable photo or web URL on this channel.</small></div>`
    }

    body = `
      <section class="manga-page">
        <div class="manga-top-bar">
          <span class="manga-chapter">PAGE 2: THE COURTROOM TV</span>
          <b>TUNE CHANNELS OR CROSS-EXAMINE</b>
        </div>
        <div class="tv-layout">
          <div class="retro-tv">
            <div class="tv-screen">${screen}</div>
            <div class="tv-knobs">
              <button class="tv-knob ${mode === 'web' ? 'active' : ''}" data-ch="web">CH 1: LIVE WEB</button>
              <button class="tv-knob ${mode === 'photo' ? 'active' : ''}" data-ch="photo">CH 2: PHOTO</button>
              <button class="tv-knob ${mode === 'static' ? 'active' : ''}" data-ch="static">CH 3: STATIC</button>
              ${s.website ? `<a href="${esc(s.website)}" target="_blank" rel="noopener" style="color:#facc15;font-weight:900;font-size:0.78rem;margin-left:auto">OPEN SITE ↗</a>` : ''}
            </div>
          </div>
          <div class="speed-panel">
            <div class="manga-bubble">
              ${s.loading
                ? 'Squinting through my sunglasses... calling Ethereum Mainnet...'
                : s.chat
                  ? `<small style="color:#0284c7;display:block">⚡ CHATEVM ETHEREUM L1 REPLY:</small><b>"${esc(s.chat.reply)}"</b>`
                  : `TV tuned! (${esc(s.chatError || 'Ready')})`}
            </div>
            ${judgePortrait(s.loading ? 'thinking' : 'shocked')}
            <div style="margin-top:0.75rem;display:flex;gap:0.4rem;flex-wrap:wrap;justify-content:center">
              <input id="ask-input" class="ask-input" placeholder="Ask Judge (max 4 words)" maxlength="32">
              <button class="manga-btn cyan" id="ask-btn">ASK L1 ▶</button>
            </div>
          </div>
        </div>
      </section>
    `
  } else if (comicPage === 3) {
    const activeCheck = s.checks[selectedCheckIdx] || s.checks[0]
    const castCmd = s.chat
      ? `cast call ${CHAT_ADDRESS} "replay(bytes,bytes32)((bytes,bytes,bytes32))" ${s.chat.promptHex} ${s.chat.seed} --rpc-url https://ethereum-rpc.publicnode.com`
      : ''

    body = `
      <section class="manga-page">
        <div class="manga-top-bar">
          <span class="manga-chapter">PAGE 3: CROSS-EXAMINATION</span>
          <b>TAP ANY PROOF TO INSPECT</b>
        </div>
        ${s.loading ? `<p><b>⚡ Running live checks &amp; Ethereum L1 eth_call...</b></p>` : `
          <div class="duel-meter">
            <div class="duel-labels">
              <span>🛡️ DEFENSE PROOF: ${s.score}%</span>
              <span>⚖️ OBJECTION: ${100 - s.score}%</span>
            </div>
            <div class="duel-track"><div class="duel-fill" id="duel-fill"></div></div>
          </div>

          ${activeCheck ? `
            <div class="judge-mini-strip">
              <span style="font-size:1.3rem">👑</span>
              <span>JUDGE: "<b>${esc(activeCheck.name)}</b> (${activeCheck.earned}/${activeCheck.points}) — ${esc(activeCheck.detail)}"</span>
            </div>
          ` : ''}

          ${s.checks.map((ch, idx) => `
            <div class="check-row interactive ${ch.earned >= ch.points ? 'pass' : 'warn'} ${idx === selectedCheckIdx ? 'selected' : ''}" data-inspect="${idx}" style="animation-delay:${idx * 75}ms">
              <div>
                <span class="stamp-pill ${ch.earned >= ch.points ? 'ok' : 'no'}">${ch.earned >= ch.points ? 'PASS ✓' : 'WARN !'}</span>
                <b>${esc(ch.name)}</b><br>
                <small>${esc(ch.detail)}</small>
              </div>
              <b>${ch.earned}/${ch.points}</b>
            </div>
          `).join('')}

          <div class="l1-box">
            <b>✦ CHATEVM ETHEREUM MAINNET TESTIMONY</b>
            ${s.chat ? `
              <blockquote id="type-reply" data-full="${esc(s.chat.reply)}">"..."</blockquote>
              <p>Prompt (≤12 BPE): <code>${esc(s.chat.prompt)}</code> · Block #${esc(s.chat.blockNumber)} · Replay: <b>${s.chat.replayVerified ? 'VERIFIED' : 'FAILED'}</b></p>
              <div class="l1-actions">
                <button class="manga-btn secondary" id="copy-cast-btn" data-cmd="${esc(castCmd)}">📋 COPY CAST CALL</button>
                <button class="manga-btn cyan" id="reask-l1-btn">🔄 RE-ASK L1</button>
              </div>
            ` : `<p>ChatEVM error: ${esc(s.chatError)}</p>`}
          </div>
        `}
      </section>
    `
  } else {
    const pass = s.score >= 80
    const mid = s.score >= 50 && s.score < 80
    const stampCls = pass ? 'pass' : mid ? 'mid' : 'fail'
    const stampTxt = pass ? 'SUSTAINED! SOLID PROOF!' : mid ? 'HOLD IT! NEEDS WORK!' : 'OVERRULED! WEAK PROOF!'
    const sillyLine = s.chat
      ? `[ChatEVM L1 Block #${s.chat.blockNumber}]: "${s.chat.reply}" — ${pass ? 'Bailiff, frame this onchain proof!' : 'Bring stronger proof next time!'}`
      : 'Court adjourned! Check the evidence score!'

    body = `
      <section class="manga-page">
        <div class="manga-top-bar">
          <span class="manga-chapter">PAGE 4: THE GAVEL SMASH</span>
          <b>FINAL MANGA RULING</b>
        </div>
        <div class="panel-duo">
          <div class="speed-panel">
            <div class="manga-bubble">${gavelSmashed ? esc(sillyLine) : 'Smash the gavel to unseal the Ape King verdict!'}</div>
            ${judgePortrait(gavelSmashed ? (pass ? 'happy' : 'angry') : 'thinking')}
            <div style="margin-top:0.8rem">
              ${!gavelSmashed ? '<div class="guide-hint">👇 TAP FOR VERDICT</div><br>' : ''}<button class="manga-btn crimson ${!gavelSmashed ? 'guide-cta' : ''}" id="gavel-btn">🔨 SMASH THE GAVEL!</button>
            </div>
          </div>
          <div class="screentone-panel">
            ${gavelSmashed ? `
              <span class="sfx-burst">KABOOM!!</span>
              <h2>SCORE: ${s.score} / 100</h2>
              <div class="verdict-stamp ${stampCls}">${stampTxt}</div>
              <p><small>Advisory AI comic ruling only. Per POIDH rules, human bounty creators &amp; voters always decide the real winner.</small></p>
              <button class="manga-btn secondary" id="print-btn">PRINT / SAVE COMIC ▣</button>
              <div style="display:flex;gap:0.4rem;flex-wrap:wrap;justify-content:center;margin-top:0.5rem">
                <button class="manga-btn cyan" id="share-x-btn">𝕏 SHARE TO X</button>
                <button class="manga-btn" id="share-fc-btn" style="background:#8b5cf6;color:#fff">🟪 FARCASTER</button>
              </div>
            ` : `<h3>VERDICT SEALED</h3><p>Click "SMASH THE GAVEL!" to reveal the ruling!</p>`}
          </div>
        </div>
      </section>
    `
  }

  const progress = `
    <div class="story-progress">
      ${[1, 2, 3, 4].map(n => `<div class="story-seg ${n <= comicPage ? 'done' : ''}"></div>`).join('')}
    </div>
  `
  shell(`${progress}${body}${navBar()}`)

  document.querySelectorAll('#prev-btn').forEach(b => b.addEventListener('click', () => {
    if (comicPage <= 1) showCover()
    else { comicPage--; renderPage() }
  }))
  document.querySelectorAll('#next-btn').forEach(b => b.addEventListener('click', () => {
    if (comicPage < 4) { comicPage++; renderPage() }
  }))
  document.querySelectorAll('#done-btn').forEach(b => b.addEventListener('click', showCover))

  $('#slam-btn')?.addEventListener('click', e => { playSfx('slam'); burstStars(e.currentTarget, ['💥', '📄', '⚡']); briefcaseOpened = true; setTimeout(renderPage, 180) })
  document.querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => { playSfx('tv'); tvChannel = b.dataset.ch; renderPage() }))

  $('#ask-btn')?.addEventListener('click', async () => {
    const q = $('#ask-input')?.value?.trim()
    if (!q) return
    $('#ask-btn').disabled = true
    $('#ask-btn').textContent = 'CALLING L1...'
    try {
      audit.chat = await callChatEVM(selectedClaim, q)
      audit.chatError = null
      playSfx('l1')
    } catch (e) { audit.chatError = e.shortMessage || e.message }
    renderPage()
  })

  $('#gavel-btn')?.addEventListener('click', e => {
    playSfx('gavel')
    burstStars(e.currentTarget, ['🔨', '💥', '★', '✨'])
    gavelSmashed = true
    setTimeout(() => {
      renderPage()
      $('#comic-root')?.classList.add('shake')
    }, 180)
  })
  $('#print-btn')?.addEventListener('click', () => window.print())

  $('#share-x-btn')?.addEventListener('click', () => {
    const reply = audit?.chat?.reply ? `"${audit.chat.reply}"` : 'Order in the court!'
    const text = `My POIDH Claim #${selectedClaim?.claimId} got ${audit?.score ?? 0}/100 in POIDH Manga Court! ChatEVM (Ethereum L1) says: ${reply} — Built for @poidhxyz Bounty #1601`
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent('https://poidh-oracle.vercel.app')}`, '_blank', 'noopener')
  })

  $('#share-fc-btn')?.addEventListener('click', () => {
    const reply = audit?.chat?.reply ? `"${audit.chat.reply}"` : 'Order in the court!'
    const text = `POIDH Manga Court verdict for Claim #${selectedClaim?.claimId}: ${audit?.score ?? 0}/100! ChatEVM L1 says: ${reply}`
    window.open(`https://warpcast.com/~/compose?text=${encodeURIComponent(text)}&embeds[]=${encodeURIComponent('https://poidh-oracle.vercel.app')}`, '_blank', 'noopener')
  })

  if (comicPage === 3 && !s.loading) {
    requestAnimationFrame(() => {
      const fill = $('#duel-fill')
      if (fill) fill.style.width = `${s.score}%`
    })

    const quote = $('#type-reply')
    if (quote) {
      const full = quote.dataset.full || ''
      let i = 0
      quote.textContent = '"'
      const timer = setInterval(() => {
        i++
        quote.textContent = `"${full.slice(0, i)}${i < full.length ? '▌' : '"'}`
        if (i >= full.length) clearInterval(timer)
      }, 22)
    }

    document.querySelectorAll('[data-inspect]').forEach(row => {
      row.addEventListener('click', () => {
        selectedCheckIdx = Number(row.dataset.inspect)
        renderPage()
      })
    })

    $('#copy-cast-btn')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      try {
        await navigator.clipboard.writeText(btn.dataset.cmd || '')
        btn.textContent = '✓ COPIED!'
        setTimeout(() => { btn.textContent = '📋 COPY CAST CALL' }, 1500)
      } catch {
        btn.textContent = 'COPY FAILED'
      }
    })

    $('#reask-l1-btn')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      btn.textContent = 'CALLING L1...'
      try {
        audit.chat = await callChatEVM(selectedClaim)
        audit.chatError = null
      } catch (err) {
        audit.chatError = err.shortMessage || err.message
      }
      renderPage()
    })
  }
}

async function loadBounty(chain = 'base', id = 1601) {
  activeChain = chain
  activeBountyId = id
  shell(`<section class="manga-page"><h2>LOADING ${esc(chain.toUpperCase())} BOUNTY #${esc(id)}...</h2></section>`)
  try {
    let res = await fetch(`https://poidh.xyz/${chain}/bounty/${id}/data`, { signal: AbortSignal.timeout(12000) })
    if (!res.ok && chain === 'base' && id === 1601) res = await fetch('./data/bounty-1601.json')
    if (!res.ok) throw new Error(`POIDH HTTP ${res.status}`)
    bounty = await res.json()
    createEvaluationPlan(parseBounty(bounty))
    comicPage = 0
    showCover()
    resolveIssuerProfiles(bounty?.claims || [])
  } catch (e) {
    shell(`<section class="manga-page"><h2>FAILED TO LOAD #${esc(id)}</h2><p>${esc(e.message)}</p><button class="manga-btn" id="retry">BACK TO #1601</button></section>`)
    $('#retry').addEventListener('click', () => loadBounty('base', 1601))
  }
}

loadBounty('base', 1601)
