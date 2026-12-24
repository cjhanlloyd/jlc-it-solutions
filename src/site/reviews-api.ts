// Published reviews (GET /api/reviews?limit=N), requested once per page load and limit, shared by every caller.
export type PublicReview = { displayName: string; rating: number; body: string; date: string };
export type ReviewData = { average: number | null; count: number; reviews: PublicReview[] };

const memo = new Map<number, Promise<ReviewData>>();
const ready = new Map<number, ReviewData>();
/** The reviews, if this page load already fetched them for this limit. */
export const reviewsNow = (limit: number) => ready.get(limit) ?? null;

export function fetchReviews(limit: number): Promise<ReviewData> {
  let p = memo.get(limit);
  if (!p) {
    p = fetch(`/api/reviews?limit=${limit}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('reviews'))))
      .then((d: ReviewData) => { ready.set(limit, d); return d; })
      .catch((e) => { memo.delete(limit); throw e; }); // a failed request is retried by the next caller
    memo.set(limit, p);
  }
  return p;
}
