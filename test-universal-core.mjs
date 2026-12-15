import assert from 'node:assert/strict'
import { parseBounty } from './src/core/bounty-parser.js'
import { createEvaluationPlan } from './src/core/evaluation-planner.js'

const cases = [
  {
    name: 'PHOTOGRAPHY',
    bounty: {
      id: 1,
      title: 'Best Photography Contest',
      description: `
## Requirements
- Submit an original photograph
- Include image source

## Judging
- Composition
- Lighting
- Creativity
`
    },
    expected: ['photography']
  },
  {
    name: 'VIDEO',
    bounty: {
      id: 2,
      title: 'Create a short film',
      description: `
## Requirements
- Submit a video
- Include original audio

## Judging
- Storytelling
- Editing
`
    },
    expected: ['video']
  },
  {
    name: 'GAME',
    bounty: {
      id: 3,
      title: 'Build a browser game',
      description: `
## Requirements
- Create a playable game
- Publish a public website
- Include source code on GitHub

## Judging
- Gameplay
- Creativity
- User experience
`
    },
    expected: ['game', 'website', 'code', 'github']
  },
  {
    name: 'CHAT EVM + POIDH',
    bounty: {
      id: 1601,
      title: 'Build the coolest thing using ChatEVM x poidh',
      description: `
## Requirements
- Both ChatEVM and poidh must play meaningful roles
- Use ChatEVM on Ethereum Mainnet
- Integrate POIDH contracts and claim data
- Deploy a public website
- Publish source code on GitHub
- Include a custom social sharing (OG) image referencing this poidh bounty
- Credit both projects

## Judging
- Creativity
- Execution
- User experience
`
    },
    expected: ['website', 'github', 'chatevm', 'poidh', 'og', 'credits']
  }
]

for (const item of cases) {
  const parsed = parseBounty(item.bounty)
  const plan = createEvaluationPlan(parsed)

  for (const id of item.expected) {
    assert.ok(
      plan.profiles.some(profile => profile.id === id),
      `${item.name}: missing profile ${id}`
    )
  }

  assert.ok(plan.checks.length > 0)
  console.log(`${item.name}:`, plan.profiles.map(profile => profile.id))
}

const oracle = parseBounty(cases[3].bounty)
const oraclePlan = createEvaluationPlan(oracle)

assert.equal(oraclePlan.rubric.source, 'official-bounty')
assert.deepEqual(oraclePlan.rubric.criteria, [
  'Creativity',
  'Execution',
  'User experience'
])

assert.ok(oraclePlan.checkGroups.automatic.includes('chat-call'))
assert.ok(oraclePlan.checkGroups.automatic.includes('bounty-data'))
assert.ok(oraclePlan.checkGroups.automatic.includes('og-metadata'))
assert.ok(oraclePlan.checkGroups.manual.includes('meaningful-integration'))

const unknown = createEvaluationPlan(parseBounty({
  id: 99,
  title: 'Community challenge',
  description: 'Submit your best contribution.'
}))

assert.ok(unknown.profiles.some(profile => profile.id === 'general'))

const noRubric = createEvaluationPlan(parseBounty({
  id: 100,
  title: 'Open challenge',
  description: 'Build something useful.'
}))

assert.equal(noRubric.rubric.source, 'proposed')
assert.equal(noRubric.officialRubric, false)
assert.ok(noRubric.rubric.proposedCriteria.length > 0)

console.log('ORACLE CHECKS:', oraclePlan.checks)
console.log('OFFICIAL RUBRIC:', oraclePlan.rubric)
console.log('DIMENSIONS:', oraclePlan.dimensions.map(item => item.id))
console.log('\nALL UNIVERSAL CORE TESTS PASSED')
