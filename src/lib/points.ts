/** A bullet point without its bold marks. */
export const plain = (point: string): string => point.replaceAll('**', '')

/**
 * Cuts an explanation into bullet points, one per sentence. A question stays with its answer: "Missed your exit? Go around again".
 * A full stop only ends a sentence when a new one starts after it, so "0.08%" stays whole.
 */
export const sentences = (text: string): string[] =>
  text.replace(/([.!]["')]?)\s+(?=["'(]?[A-Z0-9])/g, '$1\n').split('\n').map((s) => s.replace(/\.$/, ''))
