export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build")
    return;
  const { expireHolds } = await import("./lib/expire-holds");
  const { removeStaleRaces } = await import("./lib/stock");
  let running = false;
  async function sweep() {
    if (running) return;
    running = true;
    try {
      await removeStaleRaces().catch(() => console.error("Could not remove expired race records"));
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
