import { db } from "../lib/db.ts";

export default function assertTestDatabase() {
  if (db.databaseName !== "goc_e2e") throw Error("Playwright must use goc_e2e");
}
