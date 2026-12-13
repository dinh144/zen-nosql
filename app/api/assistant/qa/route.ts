import { current } from "../../../../lib/auth";
import { catalogueAnswer } from "../../../../lib/assistant/qa";
import { insufficient, parseQuestion, qaEnabled } from "../../../../lib/assistant/qa-contract";

export async function POST(request: Request) {
  if (!qaEnabled()) return new Response(null, { status: 404 });
  const user = await current("buyer");
  if (!user) return Response.json({ error: "Bạn cần đăng nhập để hỏi danh mục." }, { status: 401 });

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
        return Response.json({ error: "Câu hỏi quá dài." }, { status: 413 });
      }
      chunks.push(value);
    }
    question = parseQuestion(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    question = null;
  }
  if (!question) return Response.json({ error: "Hãy chọn danh mục và nhập câu hỏi." }, { status: 400 });

  try {
    const result = await catalogueAnswer(user._id, question.category, question.question);
    if (result) return Response.json(result);
    return Response.json({ error: "Bạn đã hết lượt hỏi trong giờ này." }, { status: 429 });
  } catch {
    return Response.json({ answer: insufficient, citations: [], hybrid: false }, { status: 503 });
  }
}
