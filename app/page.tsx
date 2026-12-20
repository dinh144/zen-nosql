import { redirect, notFound } from "next/navigation";
import { preferences, roleHome } from "./navigation";
import Landing from "./landing";
import { stripeReady } from "../lib/stripe";
import { example } from "../lib/search";
import { ownedScene } from "../lib/scene-library";
import { orders } from "../lib/db";
import { validSku } from "../lib/model";
import { authenticate, current, logout } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import Workspace from "./workspace";
import { pageTitle } from "./page-title";
import { authErrors, type AuthError } from "../lib/forms/commerce";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return { ...pageTitle(await searchParams, "Studio", "Studio"), title: "zen · Studio" };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ studio?: string; scene?: string; offer?: string; signIn?: string; invalid?: string; payment?: string | string[]; theme?: string; lang?: string }> }) {
  const account = await current();
  const { payment, theme, lang, scene, offer, signIn, invalid, studio } = await searchParams;
  const paid = account?.role === "buyer" && typeof payment === "string" &&
    /^[a-f0-9-]{36}$/.test(payment) &&
    await orders.findOne({ _id: payment, buyer: account._id, state: "paid" }, { projection: { _id: 1 } });
  if (account && account.role !== "buyer") redirect(roleHome(account.role, { lang, theme }));
  const latest = account && scene ? await ownedScene(account._id, scene) : null;
  if (scene !== undefined && !latest) notFound();
  const requestedOffer = !latest && validSku(offer) ? offer : undefined;
  const landing = !account && studio !== "1" && !requestedOffer && !signIn && !invalid;
  const sample = landing ? [] : await example(requestedOffer);
  const en = lang === "en";
  const returnQuery = new URLSearchParams({ lang: en ? "en" : "vi" });
  if (theme === "light" || theme === "dark") returnQuery.set("theme", theme);
  if (requestedOffer) returnQuery.set("offer", requestedOffer);
  const returnUrl = "/?" + returnQuery;
  const register = signIn === "register";
  const reason = invalid && Object.hasOwn(authErrors, invalid) ? invalid as AuthError : undefined;
  async function login(data: FormData) {
    "use server";
    const result = await authenticate(data);
    if ("error" in result) redirect(returnUrl + (data.get("mode") === "register" ? "&signIn=register" : "") + "&invalid=" + result.error);
    redirect(result.account.role === "buyer" ? returnUrl : roleHome(result.account.role, { lang, theme }));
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
      <form action={login} className="studio-no-script" noValidate>
        <h2>{register ? en ? "Create account" : "Tạo tài khoản" : en ? "Sign in" : "Đăng nhập"}</h2>
        <label>Email<input type="email" autoComplete="username" name="email" required maxLength={254} /></label>
        <label>{en ? "Password" : "Mật khẩu"}<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} required minLength={10} maxLength={128} /></label>
        {register && <><p>{authErrors.password[en ? 1 : 0]}</p><label>{en ? "Confirm password" : "Nhập lại mật khẩu"}<input type="password" name="confirmation" autoComplete="new-password" required maxLength={128} /></label></>}
        {reason && <p role="alert">{authErrors[reason][en ? 1 : 0]}</p>}
        <button type="submit" name="mode" value={register ? "register" : "login"}>{register ? en ? "Create account" : "Tạo tài khoản" : en ? "Sign in" : "Đăng nhập"}</button>
        <a href={register ? returnUrl : returnUrl + "&signIn=register"}>{register ? en ? "Sign in" : "Đăng nhập" : en ? "Create account" : "Tạo tài khoản"}</a>
      </form>
    </noscript>}
    {landing ? <Landing query={preferences({ lang, theme })} catalogue={qaEnabled()} /> : <Workspace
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
    />}
  </>;
}
