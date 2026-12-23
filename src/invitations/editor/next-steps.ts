// What the customer is told will happen after "Place order".
export function whatHappensNext(kind: 'template' | 'custom', isPromo: boolean): string[] {
  const pay = 'Pay with the QR code on the next page and upload your receipt.';
  return kind === 'custom'
    ? [pay, 'We check your payment.', 'Our designer sends you a first draft to approve before it goes live.']
    : [pay, 'We check your payment (Mon–Sat, 8 AM–5 PM).', `Your ${isPromo ? 'promo page' : 'invitation'} link arrives by email.`];
}
