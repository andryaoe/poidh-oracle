const EXCLUDED_HOSTS = [
  'poidh.xyz',
  'etherscan.io',
  'basescan.org',
  'arbiscan.io',
  'x.com',
  'twitter.com',
  'farcaster.xyz'
]

export const STATUS = {
  VERIFIED: 'verified',
  PARTIAL: 'partial',
  UNVERIFIED: 'unverified',
  MISSING: 'missing',
  FAILED: 'failed'
}

export function linksIn(text = '') {
  const matches = String(text).match(/https?:\/\/[^\s)<>]+/gi) || []
  return [...new Set(matches.map(x => x.replace(/[.,;]+$/, '')))]
}

export function githubRepo(text = '') {
  const match = String(text).match(
    /https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i
  )
  return match ? match[1].replace(/\.git$/, '').replace(/\/$/, '') : ''
}

function sectionLines(markdown, heading) {
  const lines = String(markdown || '').split(/\r?\n/)
  const start = lines.findIndex(line =>
    new RegExp(`^#{1,3}\\s*${heading}\\s*$`, 'i').test(line.trim())
  )

  if (start < 0) return []

  const result = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,3}\s+/.test(lines[i].trim())) break
    result.push(lines[i])
  }
  return result
}

export function parseRequirements(description = '') {
  const source = sectionLines(description, 'Requirements')
  const lines = source.length
    ? source
    : String(description).split(/\r?\n/)

  const items = lines
    .map(line => line.trim())
    .filter(line => /^[-*]\s+/.test(line))
    .map(line => line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)

  return items.map((text, index) => ({
    id: `req-${index + 1}`,
    text,
    category: classifyRequirement(text),
    required: true
  }))
}

export function parseJudgingCriteria(description = '') {
  const lines = sectionLines(description, 'Judging')
  return lines
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim())
}

function classifyRequirement(text = '') {
  const value = text.toLowerCase()

  if (/chatevm|chat evm|ethereum mainnet|onchain model/.test(value)) {
    return 'chatevm'
  }
  if (/poidh|bounty data|claim data|smart contract|nft/.test(value)) {
    return 'poidh'
  }
  if (/website|publicly accessible|deploy/.test(value)) {
    return 'website'
  }
  if (/github|source code|open source|repository/.test(value)) {
    return 'github'
  }
  if (/\bog\b|social sharing|image/.test(value)) {
    return 'og'
  }
  if (/credit|link to both|attribution/.test(value)) {
    return 'credits'
  }
  return 'general'
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    if (url.username || url.password) return null

    const host = url.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) return null

    return url
  } catch {
    return null
  }
}

async function probeUrl(value, timeoutMs = 9000) {
  const url = safeHttpUrl(value)
  if (!url) {
    return {
      status: value ? STATUS.FAILED : STATUS.MISSING,
      detail: value ? 'URL tidak valid atau alamat lokal ditolak.' : 'URL tidak tersedia.',
      url: value || null
    }
  }

  try {
    const response = await fetch(url.href, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs)
    })

    return {
      status: response.ok ? STATUS.VERIFIED : STATUS.UNVERIFIED,
      detail: response.ok
        ? `HTTP ${response.status}; server merespons. Ini belum membuktikan fitur website berfungsi.`
        : `HTTP ${response.status}; akses belum berhasil diverifikasi.`,
      httpStatus: response.status,
      contentType: response.headers.get('content-type') || '',
      finalUrl: response.url,
      url: url.href
    }
  } catch (error) {
    return {
      status: STATUS.UNVERIFIED,
      detail: `Tidak dapat diperiksa dari lingkungan ini: ${error.message}. Bisa disebabkan CORS, jaringan, atau timeout.`,
      url: url.href
    }
  }
}

async function inspectGithub(repo) {
  if (!repo) {
    return {
      status: STATUS.MISSING,
      detail: 'Link repository GitHub tidak ditemukan.'
    }
  }

  const endpoint = `https://api.github.com/repos/${repo}`

  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(9000)
    })

    if (response.status === 404) {
      return {
        status: STATUS.UNVERIFIED,
        detail: 'GitHub API tidak menemukan repository publik. Bisa juga karena batas akses API.',
        repo
      }
    }

    if (!response.ok) {
      return {
        status: STATUS.UNVERIFIED,
        detail: `GitHub API HTTP ${response.status}.`,
        repo
      }
    }

    const data = await response.json()
    if (data.private) {
      return {
        status: STATUS.FAILED,
        detail: 'Repository bersifat private.',
        repo
      }
    }

    let readme = null
    let readmeStatus = STATUS.UNVERIFIED

    try {
      const rawUrl =
        `https://raw.githubusercontent.com/${data.full_name}/${data.default_branch}/README.md`

      const readmeResponse = await fetch(rawUrl, {
        signal: AbortSignal.timeout(9000)
      })

      if (readmeResponse.ok) {
        readme = (await readmeResponse.text()).slice(0, 30000)
        readmeStatus = STATUS.VERIFIED
      } else {
        readmeStatus = STATUS.MISSING
      }
    } catch {
      readmeStatus = STATUS.UNVERIFIED
    }

    return {
      status: STATUS.VERIFIED,
      detail: `Repository publik ditemukan: ${data.full_name}.`,
      repo: data.full_name,
      htmlUrl: data.html_url,
      description: data.description || '',
      defaultBranch: data.default_branch,
      stars: data.stargazers_count,
      updatedAt: data.updated_at,
      readmeStatus,
      readmeSignals: readme ? {
        mentionsChatEVM: /chatevm|chat evm/i.test(readme),
        mentionsPoidh: /poidh/i.test(readme),
        mentionsDeployment: /deploy|live app|website/i.test(readme)
      } : null,
      readmePreview: readme ? readme.slice(0, 1200) : null
    }
  } catch (error) {
    return {
      status: STATUS.UNVERIFIED,
      detail: `GitHub API tidak dapat diakses: ${error.message}`,
      repo
    }
  }
}

function findWebsite(urls) {
  return urls.find(value => {
    try {
      const host = new URL(value).hostname.toLowerCase()
      return !EXCLUDED_HOSTS.some(item =>
        host === item || host.endsWith(`.${item}`)
      ) && !/github\.com$/.test(host)
    } catch {
      return false
    }
  }) || ''
}

function findImage(urls, claim) {
  return urls.find(value =>
    /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(value)
  ) || (claim.uri || '')
}

export async function collectClaimEvidence(claim) {
  const description = claim.description || ''
  const urls = linksIn(description)
  const repo = githubRepo(description)
  const website = findWebsite(urls)
  const image = findImage(urls, claim)

  const [websiteResult, githubResult, imageResult, claimUriResult] =
    await Promise.all([
      probeUrl(website),
      inspectGithub(repo),
      image ? probeUrl(image) : Promise.resolve({
        status: STATUS.MISSING,
        detail: 'URL gambar atau OG image tidak ditemukan.'
      }),
      claim.uri ? probeUrl(claim.uri) : Promise.resolve({
        status: STATUS.MISSING,
        detail: 'URI claim tidak tersedia.'
      })
    ])

  const text = `${claim.title || ''}\n${description}`.toLowerCase()

  return {
    claimId: claim.claimId,
    title: claim.title || 'Untitled claim',
    accepted: Boolean(claim.isAccepted),
    claimant: claim.issuerAddress || null,
    profileUrl: claim.profileUrl || null,
    source: {
      claimUri: claim.uri || null,
      descriptionUrls: urls
    },
    claimsInDescription: {
      mentionsChatEVM: /chatevm|chat evm/i.test(text),
      mentionsPoidh: /poidh/i.test(text),
      mentionsEthereumMainnet: /ethereum mainnet|mainnet/i.test(text),
      mentionsCredits: /credit|courtesy|built with|powered by/i.test(text)
    },
    website: websiteResult,
    github: githubResult,
    image: imageResult,
    claimUri: claimUriResult,
    inspectedAt: new Date().toISOString()
  }
}

function assessRequirement(requirement, evidence) {
  const category = requirement.category
  const claims = evidence.claimsInDescription

  if (category === 'website') {
    return {
      status: evidence.website.status,
      reason: evidence.website.detail,
      proof: evidence.website.url || null
    }
  }

  if (category === 'github') {
    return {
      status: evidence.github.status,
      reason: evidence.github.detail,
      proof: evidence.github.htmlUrl || null
    }
  }

  if (category === 'og') {
    return {
      status: evidence.image.status === STATUS.VERIFIED
        ? STATUS.UNVERIFIED
        : evidence.image.status,
      reason: evidence.image.status === STATUS.VERIFIED
        ? 'File gambar dapat diakses, tetapi metadata OG dan kesesuaian desain belum diperiksa.'
        : evidence.image.detail,
      proof: evidence.image.url || null
    }
  }

  if (category === 'chatevm') {
    const readme = evidence.github.readmeSignals
    const hasSignals = claims.mentionsChatEVM || readme?.mentionsChatEVM

    return {
      status: hasSignals ? STATUS.UNVERIFIED : STATUS.MISSING,
      reason: hasSignals
        ? 'ChatEVM disebut dalam deskripsi atau README. Integrasi kontrak dan pemanggilan model oleh submission belum dibuktikan.'
        : 'Tidak ditemukan indikasi ChatEVM dalam deskripsi atau README.',
      proof: evidence.github.htmlUrl || null
    }
  }

  if (category === 'poidh') {
    const readme = evidence.github.readmeSignals
    const hasSignals = claims.mentionsPoidh || readme?.mentionsPoidh

    return {
      status: hasSignals ? STATUS.UNVERIFIED : STATUS.MISSING,
      reason: hasSignals
        ? 'POIDH disebut dalam deskripsi atau README. Penggunaan aktual data, claim, NFT, atau kontrak belum dibuktikan.'
        : 'Tidak ditemukan indikasi POIDH dalam deskripsi atau README.',
      proof: evidence.github.htmlUrl || null
    }
  }

  if (category === 'credits') {
    return {
      status: claims.mentionsCredits ? STATUS.UNVERIFIED : STATUS.MISSING,
      reason: claims.mentionsCredits
        ? 'Ada indikasi atribusi dalam deskripsi. Tautan dan atribusi aktual perlu diperiksa.'
        : 'Atribusi belum terdeteksi secara otomatis.',
      proof: null
    }
  }

  return {
    status: STATUS.UNVERIFIED,
    reason: 'Requirement ini memerlukan pemeriksaan kontekstual atau manual.',
    proof: null
  }
}

export function evaluateClaim(requirements, evidence) {
  const assessments = requirements.map(requirement => ({
    requirementId: requirement.id,
    requirement: requirement.text,
    category: requirement.category,
    ...assessRequirement(requirement, evidence)
  }))

  const counts = Object.values(STATUS).reduce((result, status) => {
    result[status] = assessments.filter(item => item.status === status).length
    return result
  }, {})

  const verified = counts[STATUS.VERIFIED] || 0
  const partial = counts[STATUS.PARTIAL] || 0
  const unverified = counts[STATUS.UNVERIFIED] || 0
  const failed = counts[STATUS.FAILED] || 0
  const missing = counts[STATUS.MISSING] || 0

  return {
    claimId: evidence.claimId,
    title: evidence.title,
    assessments,
    counts,
    evidenceCompleteness: assessments.length
      ? Math.round((verified / assessments.length) * 100)
      : 0,
    summary: {
      verified,
      partial,
      unverified,
      failed,
      missing,
      total: assessments.length
    },
    verdict: failed > 0
      ? 'NEEDS_REVIEW'
      : missing > 0 || unverified > 0
        ? 'EVIDENCE_INCOMPLETE'
        : 'EVIDENCE_CHECKS_PASSED',
    disclaimer: 'Ini adalah hasil pemeriksaan bukti otomatis, bukan penilaian kualitas final atau keputusan pemenang.'
  }
}

export function rankEvidenceReports(reports) {
  return [...reports].sort((a, b) => {
    const x = a.summary
    const y = b.summary

    if (x.verified !== y.verified) return y.verified - x.verified
    if (x.failed !== y.failed) return x.failed - y.failed
    if (x.missing !== y.missing) return x.missing - y.missing
    if (x.unverified !== y.unverified) return x.unverified - y.unverified
    return a.claimId - b.claimId
  }).map((report, index) => ({
    ...report,
    evidenceRank: index + 1
  }))
}

export async function inspectBounty(bounty) {
  const requirements = parseRequirements(bounty.description || '')
  const judgingCriteria = parseJudgingCriteria(bounty.description || '')
  const claims = Array.isArray(bounty.claims) ? bounty.claims : []

  const evidence = await Promise.all(
    claims.map(claim => collectClaimEvidence(claim))
  )

  const reports = evidence.map(item =>
    evaluateClaim(requirements, item)
  )

  return {
    bounty: {
      id: bounty.id,
      onChainId: bounty.onChainId,
      chainId: bounty.chainId,
      title: bounty.title,
      status: bounty.status,
      acceptingClaims: bounty.acceptingClaims,
      url: bounty.url
    },
    requirements,
    judgingCriteria,
    evidence,
    ranking: rankEvidenceReports(reports),
    inspectedAt: new Date().toISOString(),
    limitations: [
      'URL yang dapat diakses tidak membuktikan seluruh fitur website berfungsi.',
      'Metadata GitHub tidak membuktikan kualitas atau kelengkapan source code.',
      'Penyebutan ChatEVM atau POIDH bukan bukti integrasi aktual.',
      'Pemeriksaan OG image belum membuktikan metadata OG benar dan sesuai bounty.',
      'Kualitas kreatif, UX, dan orisinalitas memerlukan evaluasi kontekstual.'
    ]
  }
}
