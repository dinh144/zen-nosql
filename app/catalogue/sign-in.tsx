"use client";

import { Button } from "../../components/ui/button";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { signIn } from "../actions";
import type { Filters } from "./header";
import "./sign-in.css";

export default function CatalogueSignIn({ lang, theme, secondary = false, assistant = false }: Pick<Filters, "lang" | "theme"> & { secondary?: boolean; assistant?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const t = (vi: string, english: string) => lang === "vi" ? vi : english;
  const [error, setError] = useState(false);
  const [, submit, pending] = useActionState(async (_: void, data: FormData) => {
    const account = await signIn(data);
    if (!account) {
      setError(true);
      dialog.current?.querySelector("input")?.focus();
      return;
    }
    if (assistant && location.pathname === "/" && account.role === "buyer") {
      location.reload();
      return;
    }
    // Setting the session cookie refreshes the current catalogue or comparison.
    if (account.role !== "buyer") location.assign("/?" + new URLSearchParams({ lang, theme }));
  }, undefined);

  useEffect(() => {
    const popup = dialog.current;
    return () => {
      // A buyer session removes both the dialog and its trigger during refresh.
      if (!popup?.open) return;
      const heading = document.querySelector<HTMLElement>("main h1");
      if (heading && !document.querySelector("dialog[open]")) {
        heading.tabIndex = -1;
        heading.focus();
      }
    };
  }, []);
  return (
    <>
      <Button variant={assistant ? "default" : "zen"} type="button" className={assistant ? "mt-3" : secondary ? "browse-secondary-signin" : "dir-g-button"} onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        setError(false);
        dialog.current?.showModal();
      }}>
        {t("Đăng nhập", "Sign in")}
      </Button>
      <dialog ref={dialog} className="browse-login" aria-labelledby={titleId}
        onCancel={event => { if (pending) event.preventDefault(); }} onClick={(event) => {
        if (pending || event.target !== event.currentTarget) return;
        // Both the backdrop and the dialog padding target the dialog itself.
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          event.currentTarget.close();
        }
      }}>
        <div className="browse-heading">
          <h2 id={titleId}>{t("Đăng nhập", "Sign in")}</h2>
          <Button variant="zen" type="button" disabled={pending} onClick={() => dialog.current?.close()}>{t("Đóng", "Close")}</Button>
        </div>
        <form action={submit}>
          <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
          <label>{t("Mật khẩu", "Password")}
            <input name="password" type="password" autoComplete="current-password" required minLength={10} maxLength={128} />
          </label>
          {error && <p role="alert">{t("Kiểm tra lại email và mật khẩu.", "Check your email and password.")}</p>}
          <Button variant="zen" type="submit" className="dir-g-button" name="mode" value="login" disabled={pending}>{t("Đăng nhập", "Sign in")}</Button>
          <Button variant="zen" type="submit" name="mode" value="register" disabled={pending}>{t("Tạo tài khoản", "Create account")}</Button>
        </form>
      </dialog>
    </>
  );
}
