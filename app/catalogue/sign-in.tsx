"use client";

import { Button } from "../../components/ui/button";
import { useEffect, useId, useRef, useState } from "react";
import AccountForm from "../account-form";
import type { Filters } from "./header";
import "./sign-in.css";

export default function CatalogueSignIn({ lang, theme, secondary = false, assistant = false, create = false }: Pick<Filters, "lang" | "theme"> & { secondary?: boolean; assistant?: boolean; create?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const t = (vi: string, english: string) => lang === "vi" ? vi : english;
  const [register, setRegister] = useState(false);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);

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
        setOpen(true);
        setRegister(create);
        dialog.current?.showModal();
      }}>
        {create ? t("Tạo tài khoản", "Create account") : t("Đăng nhập", "Sign in")}
      </Button>
      <dialog ref={dialog} className="browse-login" aria-labelledby={titleId} onClose={() => setOpen(false)}
        onCancel={event => { if (pending) event.preventDefault(); }} onClick={(event) => {
        if (pending || event.target !== event.currentTarget) return;
        // Both the backdrop and the dialog padding target the dialog itself.
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          event.currentTarget.close();
        }
      }}>
        <div className="browse-heading">
          <h2 id={titleId}>{register ? t("Tạo tài khoản", "Create account") : t("Đăng nhập", "Sign in")}</h2>
          <Button variant="zen" type="button" disabled={pending} onClick={() => dialog.current?.close()}>{t("Đóng", "Close")}</Button>
        </div>
        {open && <AccountForm en={lang === "en"} register={register} switchMode={setRegister} onPending={setPending} onSuccess={account => {
          if (account.role !== "buyer") location.assign((account.role === "admin" ? "/admin?" : "/seller/inventory?") + new URLSearchParams({ lang, theme }));
        }} />}
      </dialog>
    </>
  );
}
