/** 依据三档：判断「能不能核对」，不是立场倾向。 */
export type EvidenceTier = 'strong' | 'weak' | 'missing'

export function evidenceOf(sourceCount: number): EvidenceTier {
  if (sourceCount >= 2) return 'strong'
  if (sourceCount === 1) return 'weak'
  return 'missing'
}
