import fs from 'node:fs'
import assert from 'node:assert/strict'

import {
  parseRequirements,
  parseJudgingCriteria,
  githubRepo,
  linksIn,
  evaluateClaim,
  STATUS
} from './src/engine.js'

const bounty = JSON.parse(
  fs.readFileSync('data/bounty-1601.json', 'utf8')
)

const requirements = parseRequirements(bounty.description)
const criteria = parseJudgingCriteria(bounty.description)

console.log('\n=== REQUIREMENT PARSER ===')
console.log('Requirements:', requirements.length)
for (const item of requirements) {
  console.log(`${item.id} [${item.category}] ${item.text}`)
}

assert.equal(requirements.length, 7)
assert.ok(requirements.some(x => x.category === 'chatevm'))
assert.ok(requirements.some(x => x.category === 'poidh'))
assert.ok(requirements.some(x => x.category === 'github'))
assert.ok(criteria.length > 0)

console.log('\n=== LINK PARSER ===')
assert.equal(
  githubRepo('Code: https://github.com/example/project (MIT)'),
  'example/project'
)
assert.ok(linksIn('Play: https://example.com/').length === 1)
console.log('Link extraction: PASS')

console.log('\n=== RULE ENGINE ===')

const mockEvidence = {
  claimId: 999,
  title: 'Test submission',
  claimsInDescription: {
    mentionsChatEVM: true,
    mentionsPoidh: true,
    mentionsEthereumMainnet: true,
    mentionsCredits: true
  },
  website: {
    status: STATUS.VERIFIED,
    detail: 'HTTP 200',
    url: 'https://example.com'
  },
  github: {
    status: STATUS.VERIFIED,
    detail: 'Public repository found',
    htmlUrl: 'https://github.com/example/project',
    readmeSignals: {
      mentionsChatEVM: true,
      mentionsPoidh: true,
      mentionsDeployment: true
    }
  },
  image: {
    status: STATUS.VERIFIED,
    detail: 'Image reachable',
    url: 'https://example.com/og.png'
  }
}

const report = evaluateClaim(requirements, mockEvidence)

assert.equal(report.summary.total, 7)
assert.ok(
  report.assessments.find(x => x.category === 'chatevm').status
    !== STATUS.VERIFIED
)
assert.ok(
  report.assessments.find(x => x.category === 'poidh').status
    !== STATUS.VERIFIED
)

console.log('Total requirements:', report.summary.total)
console.log('Evidence counts:', report.summary)
console.log('Verdict:', report.verdict)
console.log('Integration claims are NOT auto-verified: PASS')

console.log('\nALL ENGINE TESTS PASSED')
