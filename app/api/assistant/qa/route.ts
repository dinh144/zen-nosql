import { current } from "../../../../lib/auth";
import { catalogueAnswer } from "../../../../lib/assistant/qa";
import { catalogueCopy, parseQuestion, qaEnabled } from "../../../../lib/assistant/qa-contract";

export async function POST(request: Request) {
  if (!qaEnabled()) return new Response(null, { status: 404 });
  const locale = /^en(?:[-,;]|$)/i.test(request.headers.get("Accept-Language") ?? "") ? "en" : "vi";
  const copy = catalogueCopy[locale];
  const user = await current("buyer");
  if (!user) return Response.json({ error: copy.signIn }, { status: 401 });

  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let question;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) {
        await reader.cancel();
        return Response.json({ error: copy.tooLong }, { status: 413 });
      }
      chunks.push(value);
    }
    question = parseQuestion(JSON.parse(Buffer.concat(chunks).toString("utf8")), locale);
  } catch {
    question = null;
  }
  if (!question) return Response.json({ error: copy.invalid }, { status: 400 });

  try {
    const result = await catalogueAnswer(user._id, question.category, question.question, locale);
    if (result) return Response.json(result);
    return Response.json({ error: copy.limited }, { status: 429 });
  } catch {
    return Response.json({ answer: copy.insufficient, citations: [], hybrid: false }, { status: 503 });
  }
}
