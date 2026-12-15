import fs from 'node:fs'
import { inspectBounty } from './src/engine.js'

const bounty = JSON.parse(
  fs.readFileSync('data/bounty-1601.json', 'utf8')
)

console.log('POIDH ORACLE — EVIDENCE INVESTIGATION')
console.log('Bounty:', bounty.id, bounty.title)
console.log('Claims:', bounty.claims?.length || 0)
console.log('\nInspecting evidence. Please wait...\n')

const report = await inspectBounty(bounty)

fs.mkdirSync('reports', { recursive: true })
fs.writeFileSync(
  'reports/bounty-1601-evidence.json',
  JSON.stringify(report, null, 2)
)

console.log('=== REQUIREMENTS ===')
for (const item of report.requirements) {
  console.log(`[${item.category}] ${item.text}`)
}

console.log('\n=== CLAIM EVIDENCE RANKING ===')
for (const item of report.ranking) {
  console.log('\n#' + item.evidenceRank, 'CLAIM', item.claimId)
  console.log(item.title)
  console.log('Verified:', item.summary.verified)
  console.log('Unverified:', item.summary.unverified)
  console.log('Missing:', item.summary.missing)
  console.log('Failed:', item.summary.failed)
  console.log('Evidence completeness:', item.evidenceCompleteness + '%')
  console.log('Status:', item.verdict)
}

console.log('\n=== EVIDENCE DETAILS ===')
for (const item of report.evidence) {
  console.log('\nCLAIM', item.claimId)
  console.log('Website:', item.website.status, item.website.detail)
  console.log('GitHub:', item.github.status, item.github.detail)
  console.log('README:', item.github.readmeStatus)
  console.log('Image:', item.image.status, item.image.detail)
  console.log('Claim URI:', item.claimUri.status, item.claimUri.detail)
}

console.log('\nReport saved: reports/bounty-1601-evidence.json')
console.log('IMPORTANT: Evidence ranking is NOT a winner decision.')
