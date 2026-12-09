import { type NextRequest, NextResponse } from "next/server";
import { createSupabaseAdmin, formatSupabaseError } from "@/lib/supabaseAdmin";

export async function GET(req: NextRequest) {
  const adminSession = req.cookies.get("admin_session");
  if (!adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createSupabaseAdmin();
    const { data, error } = await supabase
      .from("gallery_images")
      .select("filename")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const filenames = data?.map((img) => img.filename) || [];
    return NextResponse.json({ images: filenames });
  } catch (error) {
    console.error("Error fetching gallery images from Supabase:", error);
    return NextResponse.json(
      { error: formatSupabaseError(error) || "Failed to fetch gallery images" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminSession = request.cookies.get("admin_session");
  if (!adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only JPEG, PNG, GIF, and WebP images are allowed." },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File too large. Maximum file size is 5MB." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();
    const ext = (file.name.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const filePath = `images/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext || "jpg"}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("gallery")
      .upload(filePath, buffer, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const {
      data: { publicUrl },
    } = supabase.storage.from("gallery").getPublicUrl(filePath);

    const { data: imageData, error: insertError } = await supabase
      .from("gallery_images")
      .insert({
        url: publicUrl,
        filename: filePath,
        original_name: file.name,
      })
      .select()
      .single();

    if (insertError) {
      await supabase.storage.from("gallery").remove([filePath]);
      throw insertError;
    }

    return NextResponse.json(
      {
        message: "Image uploaded successfully",
        image: imageData,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error uploading image to Supabase:", error);
    return NextResponse.json(
      { error: formatSupabaseError(error) || "Failed to upload image" },
      { status: 500 }
    );
  }
}

function storagePathsForFilename(filename: string): string[] {
  // Support both legacy paths (`gallery/…`) and current (`images/…` or bare filename)
  if (filename.includes("/")) {
    return [filename];
  }
  return [`images/${filename}`, `gallery/${filename}`];
}

export async function DELETE(request: NextRequest) {
  const adminSession = request.cookies.get("admin_session");
  if (!adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
      : typeof body.id === "string" && body.id
        ? [body.id]
        : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Image ID or IDs are required" },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();

    const { data: images, error: fetchError } = await supabase
      .from("gallery_images")
      .select("id, filename")
      .in("id", ids);

    if (fetchError) throw fetchError;

    if (!images || images.length === 0) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const storagePaths = images.flatMap((image) =>
      storagePathsForFilename(image.filename)
    );

    const { error: deleteStorageError } = await supabase.storage
      .from("gallery")
      .remove(storagePaths);

    if (deleteStorageError) throw deleteStorageError;

    const deletedIds = images.map((image) => image.id);
    const { error: deleteRecordError } = await supabase
      .from("gallery_images")
      .delete()
      .in("id", deletedIds);

    if (deleteRecordError) throw deleteRecordError;

    const count = deletedIds.length;
    return NextResponse.json(
      {
        message:
          count === 1
            ? "Image deleted successfully"
            : `${count} images deleted successfully`,
        deletedCount: count,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error deleting image from Supabase:", error);
    return NextResponse.json(
      { error: formatSupabaseError(error) || "Failed to delete image" },
      { status: 500 }
    );
  }
}