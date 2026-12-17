import { NextResponse } from "next/server";
import { z } from "zod";
import { saveAnswer } from "@/lib/exams/attempts";
import { asStudent } from "@/lib/exams/http";

const body = z.object({ selectedOptionId: z.string().max(40).nullable(), markedForReview: z.boolean() });

export async function PUT(req: Request, ctx: RouteContext<"/api/attempts/[id]/answers/[questionKey]">): Promise<Response> {
  const { id, questionKey } = await ctx.params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad answer.", code: "invalid" }, { status: 400 });
  return asStudent(async (user) => ({ ...(await saveAnswer(user.id, id, questionKey, parsed.data)), serverNow: new Date().toISOString() }));
}
