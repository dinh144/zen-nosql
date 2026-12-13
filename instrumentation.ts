export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build")
    return;
  const { expireHolds } = await import("./lib/expire-holds");
  let running = false;
  async function sweep() {
    if (running) return;
    running = true;
    try {
      await expireHolds();
    } catch {
      console.error("Could not scan expired checkout holds");
    } finally {
      running = false;
    }
  }
  void sweep();
  setInterval(sweep, 60_000).unref();
}
