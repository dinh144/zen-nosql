import { readFile } from "node:fs/promises";
import { current } from "../../../lib/auth";
import { scenes } from "../../../lib/db";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params,
    user = await current("buyer");
  if (
    !user ||
    !/^[-a-f0-9]{36}$/.test(id) ||
    !(await scenes.findOne({ _id: id, buyer: user._id }))
  )
    return new Response(null, { status: 404 });
  const data = await readFile(".photos/" + id).catch(() => null);
  return data
    ? new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
