import { type NextRequest, NextResponse } from "next/server";
import { createSupabaseAdmin, formatSupabaseError } from "@/lib/supabaseAdmin";

export async function POST(req: NextRequest) {
  const adminSession = req.cookies.get("admin_session");
  if (!adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const mode = body?.mode === "hard" ? "hard" : "archive";

    if (!id) {
      return NextResponse.json({ error: "Missing event id" }, { status: 400 });
    }

    const supabase = createSupabaseAdmin();

    const delByEvent = async (table: string) => {
      const { error } = await supabase.from(table).delete().eq("event_id", id);
      // 42P01 = undefined_table — optional feature tables may not exist
      if (error && (error as { code?: string }).code !== "42P01") {
        throw Object.assign(new Error(formatSupabaseError(error)), {
          table,
          cause: error,
        });
      }
    };

    if (mode === "archive") {
      await delByEvent("event_participants");
      await delByEvent("batches");
      await delByEvent("invitation_cards");
      await delByEvent("invitation_card_batches");
      await delByEvent("event_sponsors");

      const { error: updateError } = await supabase
        .from("events")
        .update({
          is_published: false,
          description: null,
          image_url: null,
          sponsor_logos: null,
        })
        .eq("id", id);

      if (updateError) {
        throw new Error(formatSupabaseError(updateError));
      }

      return NextResponse.json({
        ok: true,
        mode: "archive",
        message: "Event archived. Tickets were preserved.",
      });
    }

    // Hard delete — children first to satisfy FKs (service role bypasses RLS)
    const { error: ticketsError } = await supabase
      .from("tickets")
      .delete()
      .eq("event_id", id);
    if (ticketsError) throw new Error(formatSupabaseError(ticketsError));

    await delByEvent("ticket_types");
    await delByEvent("event_participants");
    await delByEvent("batches");
    await delByEvent("invitation_cards");
    await delByEvent("invitation_card_batches");
    await delByEvent("event_sponsors");

    const { error: eventError } = await supabase.from("events").delete().eq("id", id);
    if (eventError) throw new Error(formatSupabaseError(eventError));

    return NextResponse.json({
      ok: true,
      mode: "hard",
      message: "Event permanently deleted (including tickets).",
    });
  } catch (err) {
    console.error("[ADMIN DELETE EVENT]", err);
    return NextResponse.json(
      { error: formatSupabaseError(err) },
      { status: 500 }
    );
  }
}
