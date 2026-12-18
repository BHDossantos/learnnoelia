import { supabaseServer } from "@/lib/supabase/server";
import { readingSteps, studySheet } from "@/lib/reading-steps";

export const dynamic = "force-dynamic";
const PRIVATE = { "Cache-Control": "private, no-store" };
const TIERS = new Set(["bronze", "silver", "gold", "platinum"]);
// Match the ContentLesson branches in LessonPlayer, not quizzes/code/vocab/roleplay.
const READABLE = new Set(["reading", "writing", "grammar", "listening", "speaking"]);
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function error(code: string, status: number) {
  return Response.json({ error: code }, { status, headers: PRIVATE });
}

export async function GET(request: Request) {
  try {
    const supabase = await supabaseServer();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return error("sign_in_required", 401);

    const { data: plan, error: planError } = await supabase
      .from("subscriptions").select("status,tier").eq("user_id", user.id).maybeSingle();
    if (planError) return error("plan_unavailable", 503);
    if (!plan || plan.status !== "active" || !TIERS.has(plan.tier ?? "")) {
      return error("active_bronze_or_higher_required", 403);
    }

    const { searchParams } = new URL(request.url);
    const lessonId = searchParams.get("lessonId") ?? "";
    const courseId = searchParams.get("courseId") ?? "";
    const format = searchParams.get("format");
    if (!UUID.test(lessonId) || !UUID.test(courseId) || (format !== "practice" && format !== "explanations")) {
      return error("invalid_lesson_or_format", 400);
    }
    // Same user-scoped client and course/lesson constraints as the online lesson.
    const { data: lesson, error: lessonError } = await supabase
      .from("lessons").select("title,body,kind").eq("id", lessonId).eq("course_id", courseId).maybeSingle();
    if (lessonError) return error("lesson_unavailable", 503);
    if (!lesson || !READABLE.has(lesson.kind) || !readingSteps(lesson.body).length) {
      return error("lesson_not_found", 404);
    }
    const filename = lesson.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 70) || "lesson";
    return new Response(studySheet(lesson.title, lesson.body, format === "explanations"), {
      headers: {
        ...PRIVATE,
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename + "-" + format + '.md"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return error("download_unavailable", 503);
  }
}
