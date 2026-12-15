const clean = value => String(value || '')
  .replace(/\*\*/g, '')
  .replace(/`/g, '')
  .trim()

function extractSection(markdown, headings) {
  const lines = String(markdown || '').split(/\r?\n/)
  const headingPattern = new RegExp(
    `^#{1,4}\\s*(?:${headings.join('|')})\\s*:?\\s*$`,
    'i'
  )

  const start = lines.findIndex(line => headingPattern.test(line.trim()))
  if (start < 0) return []

  const result = []

  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,4}\s+/.test(lines[i].trim())) break
    result.push(lines[i])
  }

  return result
}

function classify(text) {
  const s = text.toLowerCase()

  if (/\bog\b|open graph|social sharing|social preview/.test(s)) return 'og'
  if (/chatevm|chat evm|ethereum mainnet/.test(s)) return 'chatevm'
  if (/poidh|bounty data|claim data|nft|smart contract/.test(s)) return 'poidh'
  if (/credit|attribution|acknowledgement/.test(s)) return 'credits'
  if (/github|source code|repository|open source/.test(s)) return 'github'
  if (/photograph|photography|photo|picture|portrait/.test(s)) return 'photography'
  if (/\bvideo\b|film|animation|motion graphics/.test(s)) return 'video'
  if (/\bgame\b|gameplay|level|player|playable/.test(s)) return 'game'
  if (/website|web app|browser|deploy|publicly accessible/.test(s)) return 'website'
  if (/design|ui\/ux|interface|visual identity|logo/.test(s)) return 'design'
  if (/code|software|application|program|functionality/.test(s)) return 'code'
  if (/writing|article|essay|\bstory\b|copywriting/.test(s)) return 'writing'
  if (/research|analysis|report|investigation/.test(s)) return 'research'

  return 'general'
}

export function parseBounty(bounty = {}) {
  const description = bounty.description || ''
  const requirementLines = extractSection(description, ['Requirements?', 'Deliverables?'])
  const judgingLines = extractSection(description, ['Judging', 'Judging Criteria', 'Evaluation Criteria', 'Criteria'])

  const sourceLines = requirementLines.length
    ? requirementLines
    : description.split(/\r?\n/).filter(line => /^\s*[-*]\s+/.test(line))

  const requirements = sourceLines
    .map(clean)
    .filter(line => /^[-*]\s+/.test(line))
    .map((line, index) => {
      const text = clean(line.replace(/^[-*]\s+/, ''))
      return {
        id: `req-${index + 1}`,
        text,
        category: classify(text),
        required: true
      }
    })

  const judgingCriteria = judgingLines
    .map(clean)
    .filter(Boolean)
    .map(line => clean(line.replace(/^[-*]\s+/, '')))
    .filter(line => !/^[-*]$/.test(line))

  const combined = `${bounty.title || ''}\n${description}`.toLowerCase()

  const categoryRules = [
    ['photography', /photograph|photography|photo contest|portrait/],
    ['video', /\bvideo\b|film|animation|motion graphics/],
    ['game', /\bgame\b|gameplay|playable/],
    ['website', /website|web app|web application|browser app/],
    ['design', /design|ui\/ux|visual identity/],
    ['code', /software|programming|source code|developer/],
    ['smart-contract', /smart contract|solidity|onchain contract/],
    ['writing', /writing|article|essay|\bstory\b|copywriting/],
    ['research', /research|investigation|analysis report/],
    ['chatevm', /chatevm|chat evm/],
    ['poidh', /\bpoidh\b|bounty data|claim data|nft integration/],
    ['og', /og image|open graph|social sharing image/],
    ['credits', /credit both|project credits|attribution/]
  ]

  const detectedCategories = categoryRules
    .filter(([, pattern]) => pattern.test(combined))
    .map(([name]) => name)

  return {
    bountyId: bounty.id ?? null,
    title: bounty.title || 'Untitled bounty',
    description,
    requirements,
    judgingCriteria,
    detectedCategories: [...new Set(detectedCategories)],
    hasOfficialRequirements: requirementLines.length > 0,
    hasOfficialJudgingCriteria: judgingCriteria.length > 0
  }
}
