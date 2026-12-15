const profile = (id, label, checks, subjective, manualChecks = []) => ({
  id,
  label,
  checks,
  subjective,
  manualChecks
})

export const PROFILE_REGISTRY = {
  photography: profile('photography', 'Photography',
    ['image-presence', 'image-accessibility', 'visual-quality', 'composition', 'lighting', 'originality'],
    true, ['originality', 'composition', 'lighting']),

  video: profile('video', 'Video',
    ['video-presence', 'playback', 'visual-quality', 'audio', 'editing', 'originality'],
    true, ['editing', 'storytelling', 'originality']),

  game: profile('game', 'Game',
    ['game-accessibility', 'runtime', 'controls', 'gameplay', 'stability'],
    true, ['gameplay', 'fun-factor', 'originality']),

  website: profile('website', 'Website',
    ['website-accessibility', 'navigation', 'responsive-layout', 'functionality'],
    true, ['usability', 'visual-quality']),

  design: profile('design', 'Design',
    ['design-assets', 'visual-consistency', 'readability', 'usability'],
    true, ['visual-quality', 'originality']),

  code: profile('code', 'Software / Code',
    ['repository', 'source-code', 'build', 'tests', 'functionality'],
    false, ['code-quality', 'maintainability']),

  github: profile('github', 'GitHub Repository',
    ['repository', 'source-code', 'build', 'tests'],
    false, ['implementation-quality']),

  'smart-contract': profile('smart-contract', 'Smart Contract',
    ['contract-address', 'verified-source', 'network', 'read-functions', 'security-review'],
    false, ['security-review']),

  writing: profile('writing', 'Writing',
    ['text-presence', 'requirement-coverage', 'clarity', 'originality'],
    true, ['clarity', 'originality', 'style']),

  research: profile('research', 'Research',
    ['sources', 'methodology', 'evidence', 'reasoning', 'conclusions'],
    true, ['methodology', 'reasoning']),

  chatevm: profile('chatevm', 'ChatEVM Integration',
    ['contract-address', 'mainnet-network', 'chat-call', 'replay'],
    false, ['meaningful-integration']),

  poidh: profile('poidh', 'POIDH Integration',
    ['bounty-data', 'claim-data', 'contract-interaction', 'nft-data'],
    false, ['meaningful-integration']),

  og: profile('og', 'Open Graph / Social Image',
    ['og-image-presence', 'og-metadata', 'og-image-accessibility'],
    false, ['visual-relevance']),

  credits: profile('credits', 'Credits & Attribution',
    ['credit-presence', 'project-links'],
    false, ['attribution-accuracy']),

  general: profile('general', 'General Submission',
    ['submission-presence', 'evidence-availability'],
    true, ['quality', 'originality', 'requirement-coverage'])
}

export function getProfile(id) {
  return PROFILE_REGISTRY[id] || null
}
