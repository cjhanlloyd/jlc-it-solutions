// The two requests a customer makes: start a draft from what they built, then check it out.
// send(path, body) posts to the invitations API. A refused draft is returned as is.
export async function draftCheckout(send, { designSlug, packageKey, colorScheme, details, photos, style, extras, giftQr, logo, designerNotes, ...buyer }) {
  const made = await send('/api/invitations/draft', { designSlug, packageKey, turnstileToken: 'good-token',
    seed: { colorScheme, details, photos, style, extras, giftQr, logo, designerNotes } });
  if (made.status !== 201) return made;
  return send('/api/invitations/checkout', { ...buyer, draftToken: (await made.json()).token });
}
