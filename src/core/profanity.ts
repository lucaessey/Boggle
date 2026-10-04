import { DataSet, englishDataset, englishRecommendedTransformers, pattern, RegExpMatcher } from 'obscenity'

// Shared by player names, submitted words, and both board solvers. Keep the
// filter local so the same rules apply offline and in the solver worker.
const dataset = new DataSet()
  .addAll(englishDataset)
  .addPhrase((phrase) => phrase.addPattern(pattern`nazi`))
  .addPhrase((phrase) => phrase.addPattern(pattern`|damn`))
  .addPhrase((phrase) => phrase.addPattern(pattern`|hell|`))
  .addPhrase((phrase) => phrase.addPattern(pattern`|crap|`).addPattern(pattern`|crap[?]ing|`).addPattern(pattern`|crappy|`))

const terms = dataset.build()
const matcher = new RegExpMatcher({
  ...terms,
  ...englishRecommendedTransformers,
  // These ordinary words/names contain fragments the preset otherwise flags.
  whitelistedTerms: [...(terms.whitelistedTerms ?? []), 'cockpit', 'dickinson', 'artisanal', 'annal'],
})

export function containsProfanity(text: string): boolean {
  const normalized = text.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
  if (matcher.hasMatch(normalized)) return true
  // Also catch separated letters ("s.h.i.t", "f u c k") while leaving the
  // original available to the preset's number/symbol substitution checks.
  const compact = normalized.replace(/[^\p{L}\p{N}]/gu, '')
  return compact !== normalized && matcher.hasMatch(compact)
}
