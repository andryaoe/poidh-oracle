import { PROFILE_REGISTRY } from '../profiles/registry.js'

export function createEvaluationPlan(parsedBounty = {}) {
  const selected = new Set()

  for (const category of parsedBounty.detectedCategories || []) {
    if (PROFILE_REGISTRY[category]) selected.add(category)
  }

  for (const requirement of parsedBounty.requirements || []) {
    if (requirement.category !== 'general' && PROFILE_REGISTRY[requirement.category]) {
      selected.add(requirement.category)
    }
  }

  if (selected.size === 0) selected.add('general')

  const profiles = [...selected].map(id => {
    const item = PROFILE_REGISTRY[id]

    return {
      id: item.id,
      label: item.label,
      checks: [...item.checks],
      subjective: item.subjective,
      manualChecks: [...item.manualChecks]
    }
  })

  const checks = [...new Set(profiles.flatMap(item => item.checks))]
  const manualChecks = [...new Set(profiles.flatMap(item => item.manualChecks))]
  const requirements = (parsedBounty.requirements || []).map(item => ({
    ...item,
    profile: PROFILE_REGISTRY[item.category] ? item.category : 'general'
  }))

  const officialRubric = parsedBounty.hasOfficialJudgingCriteria === true

  return {
    bountyId: parsedBounty.bountyId ?? null,
    title: parsedBounty.title || 'Untitled bounty',

    profiles,
    checks,
    manualChecks,
    requirements,

    rubric: {
      source: officialRubric ? 'official-bounty' : 'proposed',
      approved: officialRubric,
      criteria: officialRubric
        ? [...(parsedBounty.judgingCriteria || [])]
        : [],
      proposedCriteria: officialRubric
        ? []
        : ['Requirement coverage', 'Execution quality', 'Evidence quality', 'Originality']
    },

    dimensions: [
      {
        id: 'compliance',
        label: 'Compliance',
        description: 'Pemenuhan persyaratan wajib bounty.'
      },
      {
        id: 'quality',
        label: 'Quality',
        description: 'Kualitas karya berdasarkan rubrik penilaian.'
      },
      {
        id: 'evidence',
        label: 'Evidence Confidence',
        description: 'Seberapa kuat bukti yang berhasil diverifikasi.'
      },
      {
        id: 'integrity',
        label: 'Integrity',
        description: 'Pemeriksaan konsistensi dan potensi manipulasi bukti.'
      }
    ],

    checkGroups: {
      automatic: checks,
      aiReview: profiles
        .filter(item => item.subjective)
        .map(item => item.id),
      manual: manualChecks
    },

    needsRuleEvaluation: true,
    needsAIReview: profiles.some(item => item.subjective),
    needsManualReview: true,

    officialRubric,
    rubricSource: officialRubric
      ? 'official-bounty'
      : 'proposed-ai-rubric'
  }
}
