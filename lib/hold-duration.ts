export const holdDuration = 45 * 60 * 1000;

// Allow one minute beyond Stripe's 30-minute minimum for creating a new session.
export function checkoutMode(created: Date, saved: boolean, now = Date.now()) {
  const remaining = Math.floor((created.getTime() + holdDuration) / 1000) - Math.floor(now / 1000);
  if (remaining <= 0) return "wait";
  if (saved) return "reopen";
  return remaining >= 31 * 60 ? "create" : "wait";
}
