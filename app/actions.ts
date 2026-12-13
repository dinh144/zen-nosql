"use server";
import { authenticate, logout } from "../lib/auth";
export async function signIn(data: FormData) {
  return authenticate(data);
}
export async function signOut() {
  await logout();
}
