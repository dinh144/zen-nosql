"use client";

import { Button } from "../../components/ui/button";
import { toast, Toaster } from "@/components/ui/toast";
import { useState } from "react";

export default function CopyReceipt({ id, en }: { id: string; en: boolean }) {
  const [status, setStatus] = useState("");
  async function copy() {
    setStatus("");
    try {
      await navigator.clipboard.writeText(id);
      toast.add({ type: "success", title: en ? "Receipt ID copied." : "Đã sao chép mã đơn." });
    } catch {
      setStatus(en ? "Couldn’t copy. Open Full receipt ID to select it." : "Không sao chép được. Hãy mở Mã đơn đầy đủ để chọn mã.");
    }
  }
  return <>
    <Toaster />
    <Button variant="zen" type="button" className="purchase-link" onClick={copy}>
      {en ? "Copy receipt ID" : "Sao chép mã đơn"}
    </Button>
    {status && <span className="purchase-copy-status" role="alert">{status}</span>}
  </>;
}
