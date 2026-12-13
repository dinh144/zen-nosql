"use client";

import { useState, type FormEvent } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { signIn } from "../actions";
import Bag from "../cart";
import type { Offer } from "../../lib/match";
import { dirGMoney as money } from "./dir-g-frame";

export default function DirGCheckout({ buyer, ready, items, total, dark, close }: {
  buyer: boolean; ready: boolean; items: Offer[]; total: number; dark: boolean; close: () => void;
}) {
  const [signedIn, setSignedIn] = useState(buyer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("mode", "login");
    setBusy(true);
    setError(false);
    try {
      const account = await signIn(data);
      setSignedIn(account?.role === "buyer");
      setError(account?.role !== "buyer");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (signedIn) return <div className={"app b live dir-g-bag" + (dark ? " dark" : "")}>
    <Bag lang={0} items={items} ready={ready} close={close} onPose={() => {}} onPending={() => {}} />
  </div>;

  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="dir-g-overlay" />
      <Dialog.Popup className="dir-g-login" data-theme={dark ? "dark" : "light"}>
        <Dialog.Close className="dir-g-icon" aria-label="Đóng giỏ hàng" disabled={busy}><X /></Dialog.Close>
        <Dialog.Title>Xem lại bộ đã chọn</Dialog.Title>
        <Dialog.Description>{items.length} món · {money(total)} · {ready ? "Thanh toán thử" : "Giữ hàng"}</Dialog.Description>
        <form onSubmit={login}>
          <label>Email <input type="email" name="email" required autoComplete="email" /></label>
          <label>Mật khẩu <input type="password" name="password" required autoComplete="current-password" /></label>
          {error && <p role="alert">Không thể đăng nhập bằng tài khoản người mua.</p>}
          <button className="dir-g-button" type="submit" disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập để tiếp tục"}</button>
        </form>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
