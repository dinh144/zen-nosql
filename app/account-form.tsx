"use client";

import { useId, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { authErrors, type AuthError } from "../lib/forms/commerce";
import type { Account } from "../lib/model";
import { signIn } from "./actions";
import "./account-form.css";

export default function AccountForm({ en, register, switchMode, onSuccess, onPending }: {
  en: boolean; register: boolean; switchMode: (register: boolean) => void;
  onSuccess: (account: Account) => void; onPending?: (pending: boolean) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<AuthError>();
  const [pending, setPending] = useState(false);
  const hint = useId();
  const errorId = useId();
  const field = error === "confirmation" || error === "password" ? error : "email";
  const invalid = (name: string) => error && name === field ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  const login = en ? "Sign in" : "Đăng nhập";
  const create = en ? "Create account" : "Tạo tài khoản";
  return <form className="zen-auth" ref={form} noValidate onSubmit={async event => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    data.set("mode", register ? "register" : "login");
    setPending(true);
    onPending?.(true);
    try {
      const result = await signIn(data);
      if ("account" in result) return onSuccess(result.account);
      setError(result.error);
      const target = result.error === "confirmation" || result.error === "password" ? result.error : "email";
      form.current?.querySelector<HTMLInputElement>(`[name=${target}]`)?.focus();
    } finally {
      setPending(false);
      onPending?.(false);
    }
  }}>
    <div className="auth-mode">
      <span>{register ? en ? "Already registered?" : "Đã có tài khoản?" : en ? "New to zen?" : "Lần đầu đến zen?"}</span>
      <Button variant="zen" type="button" data-register={!register || undefined} data-login={register || undefined}
        disabled={pending} onClick={() => {
          switchMode(!register);
          setError(undefined);
          form.current?.querySelector<HTMLInputElement>("[name=email]")?.focus();
        }}>{register ? login : create}</Button>
    </div>
    <label>Email<Input name="email" type="email" required autoComplete="username" maxLength={254} {...invalid("email")} /></label>
    <label>{en ? "Password" : "Mật khẩu"}<Input name="password" type="password" required autoComplete={register ? "new-password" : "current-password"}
      minLength={10} maxLength={128} aria-describedby={register ? hint : undefined} {...invalid("password")} /></label>
    {register && <>
      <span id={hint}>{authErrors.password[en ? 1 : 0]}</span>
      <label>{en ? "Confirm password" : "Nhập lại mật khẩu"}<Input name="confirmation" type="password" required autoComplete="new-password" maxLength={128} {...invalid("confirmation")} /></label>
    </>}
    {error && <p role="alert" id={errorId}>{authErrors[error][en ? 1 : 0]}</p>}
    <Button variant="zen" type="submit" name="mode" value={register ? "register" : "login"} disabled={pending} className="auth-submit">
      {pending ? en ? "Please wait…" : "Đang xử lý…" : register ? create : login}
    </Button>
  </form>;
}
