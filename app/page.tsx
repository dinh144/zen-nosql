import { redirect, notFound } from "next/navigation";
import { roleHome } from "./navigation";
import { stripeReady } from "../lib/stripe";
import { example } from "../lib/search";
import { ownedScene } from "../lib/scene-library";
import { orders } from "../lib/db";
import { validSku } from "../lib/model";
import { authenticate, current, logout } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import Workspace from "./workspace";
import { pageTitle } from "./page-title";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return { ...pageTitle(await searchParams, "Studio", "Studio"), title: "zen · Studio" };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ scene?: string; offer?: string; signIn?: string; invalid?: string; payment?: string | string[]; theme?: string; lang?: string }> }) {
  const account = await current();
  const { payment, theme, lang, scene, offer, signIn, invalid } = await searchParams;
  const paid = account?.role === "buyer" && typeof payment === "string" &&
    /^[a-f0-9-]{36}$/.test(payment) &&
    await orders.findOne({ _id: payment, buyer: account._id, state: "paid" }, { projection: { _id: 1 } });
  if (account && account.role !== "buyer") redirect(roleHome(account.role, { lang, theme }));
  const latest = account && scene ? await ownedScene(account._id, scene) : null;
  if (scene !== undefined && !latest) notFound();
  const requestedOffer = !latest && validSku(offer) ? offer : undefined;
  const sample = await example(requestedOffer);
  const en = lang === "en";
  const returnQuery = new URLSearchParams({ lang: en ? "en" : "vi" });
  if (theme === "light" || theme === "dark") returnQuery.set("theme", theme);
  if (requestedOffer) returnQuery.set("offer", requestedOffer);
  const returnUrl = "/?" + returnQuery;
  async function login(data: FormData) {
    "use server";
    const result = await authenticate(data);
    redirect(result ? returnUrl : returnUrl + "&invalid=1");
  }

  async function signOut() {
    "use server";
    await logout();
    redirect(returnUrl);
  }

  return <>
    {account && <noscript>
      <form action={signOut} className="relative z-50">
        <button type="submit">{en ? "Sign out" : "Đăng xuất"}</button>
      </form>
    </noscript>}
    {!account && <noscript>
      <form action={login} className="studio-no-script">
        <label>Email<input type="email" autoComplete="username" name="email" required maxLength={254} /></label>
        <label>{en ? "Password" : "Mật khẩu"}<input type="password" name="password" autoComplete="current-password" required minLength={10} maxLength={128} /></label>
        {invalid === "1" && <p role="alert">{en ? "Check your email and password." : "Kiểm tra lại email và mật khẩu."}</p>}
        <button type="submit" name="mode" value="login">{en ? "Sign in" : "Đăng nhập"}</button>
        <button type="submit" name="mode" value="register">{en ? "Create account" : "Tạo tài khoản"}</button>
      </form>
    </noscript>}
    <Workspace
      key={latest?._id ?? requestedOffer ?? "sample"}
      report={null}
      ready={stripeReady}
      sample={sample}
      requestedOffer={sample.some(({ offers }) => offers.some(({ sku }) => sku === requestedOffer)) ? requestedOffer : undefined}
      openSignIn={signIn === "1" && !account}
      account={account}
      inlineEdits={process.env.ZEN_INLINE_EDITS === "1"}
      textEdits={process.env.ZEN_TEXT_EDITS === "1"}
      catalogueQa={qaEnabled()}
      latest={latest}
      initialLang={lang === "en" ? 1 : 0}
      payment={paid ? "paid" : payment === "unverified" ? "unverified" : null}
    />
  </>;
}
