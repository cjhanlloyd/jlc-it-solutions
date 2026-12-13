// One homepage social-proof list: approved reviews first, then admin testimonials, capped.
// Reviews fill at most the slots the testimonials leave (never fewer than half), so testimonials keep showing as reviews grow.
import type { PublicReview } from './Stars';

export type Testimonial = { quote: string; name: string; occasion: string; photoUrl: string | null };
export type ProofItem = { kind: 'review'; r: PublicReview } | { kind: 'testimonial'; t: Testimonial };

export function socialProof(reviews: PublicReview[], testimonials: Testimonial[], max = 6): ProofItem[] {
  const keep = Math.max(max - testimonials.length, Math.ceil(max / 2));
  return [...reviews.slice(0, keep).map((r) => ({ kind: 'review' as const, r })), ...testimonials.map((t) => ({ kind: 'testimonial' as const, t }))].slice(0, max);
}
