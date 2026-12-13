// One homepage social-proof list: approved reviews first, then admin testimonials, capped.
import type { PublicReview } from './Stars';

export type Testimonial = { quote: string; name: string; occasion: string; photoUrl: string | null };
export type ProofItem = { kind: 'review'; r: PublicReview } | { kind: 'testimonial'; t: Testimonial };

export function socialProof(reviews: PublicReview[], testimonials: Testimonial[], max = 6): ProofItem[] {
  return [...reviews.map((r) => ({ kind: 'review' as const, r })), ...testimonials.map((t) => ({ kind: 'testimonial' as const, t }))].slice(0, max);
}
