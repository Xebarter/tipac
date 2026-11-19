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

export async function DELETE(request: NextRequest) {
  const adminSession = request.cookies.get("admin_session");
  if (!adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await request.json();

    if (!id) {
      return NextResponse.json({ error: "Image ID is required" }, { status: 400 });
    }

    const supabase = createSupabaseAdmin();

    const { data: image, error: fetchError } = await supabase
      .from("gallery_images")
      .select("filename")
      .eq("id", id)
      .single();

    if (fetchError) throw fetchError;

    if (!image) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    // Support both legacy paths (`gallery/…`) and current (`images/…` or bare filename)
    const storagePath = image.filename.includes("/")
      ? image.filename
      : `images/${image.filename}`;
    const legacyPath = image.filename.includes("/")
      ? null
      : `gallery/${image.filename}`;

    const { error: deleteStorageError } = await supabase.storage
      .from("gallery")
      .remove([storagePath, ...(legacyPath ? [legacyPath] : [])]);

    if (deleteStorageError) throw deleteStorageError;

    const { error: deleteRecordError } = await supabase
      .from("gallery_images")
      .delete()
      .eq("id", id);

    if (deleteRecordError) throw deleteRecordError;

    return NextResponse.json({ message: "Image deleted successfully" }, { status: 200 });
  } catch (error) {
    console.error("Error deleting image from Supabase:", error);
    return NextResponse.json(
      { error: formatSupabaseError(error) || "Failed to delete image" },
      { status: 500 }
    );
  }
}