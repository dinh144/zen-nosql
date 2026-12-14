"use client";

import { useActionState, useRef } from "react";
import { signIn } from "../actions";
import type { Filters } from "./header";

export default function CatalogueSignIn({ lang, theme, secondary = false }: Filters & { secondary?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const t = (vi: string, english: string) => lang === "vi" ? vi : english;
  const [error, submit, pending] = useActionState(async (_: boolean, data: FormData) => {
    const account = await signIn(data);
    if (!account) return true;
    // Setting the session cookie refreshes the current catalogue or comparison.
    if (account.role !== "buyer") location.assign("/?" + new URLSearchParams({ lang, theme }));
    return false;
  }, false);
  return (
    <>
      <button className={secondary ? "browse-secondary-signin" : "dir-g-button"} onClick={() => dialog.current?.showModal()}>
        {t("Đăng nhập", "Sign in")}
      </button>
      <dialog ref={dialog} className="browse-login" aria-labelledby="browse-login-title">
        <div className="browse-heading">
          <h2 id="browse-login-title">{t("Đăng nhập", "Sign in")}</h2>
          <button onClick={() => dialog.current?.close()}>{t("Đóng", "Close")}</button>
        </div>
        <form action={submit}>
          <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
          <label>{t("Mật khẩu", "Password")}
            <input name="password" type="password" autoComplete="current-password" required minLength={10} maxLength={128} />
          </label>
          {error && <p role="alert">{t("Kiểm tra lại email và mật khẩu.", "Check your email and password.")}</p>}
          <button className="dir-g-button" name="mode" value="login" disabled={pending}>{t("Đăng nhập", "Sign in")}</button>
          <button name="mode" value="register" disabled={pending}>{t("Tạo tài khoản", "Create account")}</button>
        </form>
      </dialog>
    </>
  );
}
