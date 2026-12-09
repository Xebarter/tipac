"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from '@/lib/supabaseClient';

interface GalleryImage {
  id: string;
  url: string;
  filename: string;
  original_name: string;
  created_at: string;
}

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

interface UploadStatus {
  message: string;
  isError?: boolean;
}

export default function AdminGalleryManagement() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<HTMLDivElement>(null);

  const loadImages = useCallback(async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('gallery_images')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const nextImages = data || [];
      setImages(nextImages);
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const validIds = new Set(nextImages.map((image) => image.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validIds.has(id)) next.add(id);
        });
        return next;
      });
      setUploadStatus(null); // Clear any previous status on reload
    } catch (error) {
      console.error("Error loading images:", error);
      setUploadStatus({ message: "Error loading images. Please refresh.", isError: true });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const uploadSingleFile = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/admin/api/gallery/supabase", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error || `Upload failed (${response.status})`);
    }
  };

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploadStatus(null);

      const validFiles: File[] = [];
      const validationErrors: string[] = [];

      for (const file of files) {
        if (!ALLOWED_TYPES.includes(file.type)) {
          validationErrors.push(`"${file.name}": invalid file type`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE) {
          validationErrors.push(`"${file.name}": exceeds 5MB limit`);
          continue;
        }
        validFiles.push(file);
      }

      if (validFiles.length === 0) {
        setUploadStatus({
          message:
            validationErrors.join("; ") ||
            "No valid images selected. Only JPEG, PNG, GIF, and WebP up to 5MB are allowed.",
          isError: true,
        });
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      try {
        setIsUploading(true);
        let successCount = 0;
        const uploadErrors = [...validationErrors];

        for (let i = 0; i < validFiles.length; i++) {
          const file = validFiles[i];
          setUploadStatus({
            message: `Uploading ${i + 1} of ${validFiles.length}: ${file.name}`,
          });

          try {
            await uploadSingleFile(file);
            successCount++;
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "Upload failed";
            uploadErrors.push(`"${file.name}": ${message}`);
          }
        }

        if (successCount === validFiles.length && uploadErrors.length === 0) {
          setUploadStatus({
            message: `${successCount} image${successCount === 1 ? "" : "s"} uploaded successfully!`,
          });
        } else if (successCount > 0) {
          setUploadStatus({
            message: `${successCount} of ${validFiles.length} uploaded. ${uploadErrors.join("; ")}`,
            isError: uploadErrors.length > 0,
          });
        } else {
          setUploadStatus({
            message: uploadErrors.join("; "),
            isError: true,
          });
        }

        if (fileInputRef.current) fileInputRef.current.value = "";
        await loadImages();
      } catch (error) {
        console.error("Upload error:", error);
        setUploadStatus({
          message:
            error instanceof Error
              ? error.message
              : "Upload failed. Please try again.",
          isError: true,
        });
      } finally {
        setIsUploading(false);
      }
    },
    [loadImages],
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>) => {
      let files: FileList | File[] | null = null;

      if ("target" in e && e.target instanceof HTMLInputElement) {
        files = e.target.files;
      } else if ("dataTransfer" in e) {
        files = e.dataTransfer?.files ?? null;
      }

      if (!files || files.length === 0) return;
      void handleFiles(files);
    },
    [handleFiles],
  );

  // Drag and drop handlers
  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragRef.current) {
      dragRef.current.classList.add('bg-blue-50', 'border-blue-300');
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragRef.current) {
      dragRef.current.classList.remove('bg-blue-50', 'border-blue-300');
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragRef.current) {
      dragRef.current.classList.remove('bg-blue-50', 'border-blue-300');
    }
    handleFileChange(e);
  }, [handleFileChange]);

  const toggleImageSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const allSelected = images.length > 0 && selectedIds.size === images.length;
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (prev.size === images.length) {
        return new Set();
      }
      return new Set(images.map((image) => image.id));
    });
  }, [images]);

  const deleteImagesByIds = async (ids: string[], confirmMessage: string) => {
    if (ids.length === 0) return;
    if (!confirm(confirmMessage)) return;

    try {
      setIsDeleting(true);
      const response = await fetch("/admin/api/gallery/supabase", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || `Delete failed (${response.status})`);
      }

      const deletedCount =
        typeof payload?.deletedCount === "number" ? payload.deletedCount : ids.length;
      setUploadStatus({
        message:
          deletedCount === 1
            ? "1 image deleted successfully."
            : `${deletedCount} images deleted successfully.`,
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      await loadImages();
    } catch (error) {
      console.error("Delete error:", error);
      setUploadStatus({
        message: error instanceof Error ? error.message : "Delete failed. Please try again.",
        isError: true,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteImage = async (id: string, filename: string) => {
    await deleteImagesByIds(
      [id],
      `Are you sure you want to delete "${filename}"? This action cannot be undone.`
    );
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    const count = ids.length;
    await deleteImagesByIds(
      ids,
      `Are you sure you want to delete ${count} selected image${count === 1 ? "" : "s"}? This action cannot be undone.`
    );
  };

  const triggerFileInput = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  }, []);

  useEffect(() => {
    loadImages();
  }, [loadImages]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <span className="ml-2 text-lg">Loading gallery...</span>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gallery Management</h1>
          <p className="text-gray-600">Upload and manage your gallery images</p>
        </div>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <svg className="-ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
          </svg>
          Upload Images
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFileChange}
          disabled={isUploading}
        />
      </div>

      {/* Upload drop zone */}
      <div
        ref={dragRef}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className="mb-8 border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-gray-50 transition-colors"
      >
        <svg
          className="mx-auto h-12 w-12 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <p className="mt-2 text-sm font-medium text-gray-900">
          {isUploading ? "Uploading..." : "Drag and drop images here"}
        </p>
        <p className="mt-1 text-xs text-gray-500">
          or click to browse — select multiple JPEG, PNG, GIF, or WebP files (max 5MB each)
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <dt className="text-sm font-medium text-gray-500 truncate">Total Images</dt>
            <dd className="mt-1 text-3xl font-semibold text-gray-900">{images.length}</dd>
          </div>
        </div>
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <dt className="text-sm font-medium text-gray-500 truncate">Storage Used</dt>
            <dd className="mt-1 text-3xl font-semibold text-gray-900">
              {(images.length * 0.5).toFixed(1)} MB
            </dd>
          </div>
        </div>
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <dt className="text-sm font-medium text-gray-500 truncate">Last Upload</dt>
            <dd className="mt-1 text-3xl font-semibold text-gray-900">
              {images.length > 0 ? new Date(images[0].created_at).toLocaleDateString() : 'N/A'}
            </dd>
          </div>
        </div>
      </div>

      {/* Upload Area */}
      {uploadStatus && (
        <div className={`mb-6 p-4 rounded-md ${uploadStatus.isError ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
          <div className="flex items-center">
            {uploadStatus.isError ? (
              <svg className="h-5 w-5 mr-3" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="h-5 w-5 mr-3" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            )}
            <p className="text-sm font-medium">{uploadStatus.message}</p>
          </div>
        </div>
      )}

      {/* Gallery Grid */}
      <div className="bg-white shadow-sm rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-medium text-gray-900">All Images</h2>
            {images.length > 0 && (
              <label className="inline-flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={toggleSelectAll}
                  disabled={isDeleting || isUploading}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                {allSelected ? "Deselect all" : "Select all"}
              </label>
            )}
            {selectedIds.size > 0 && (
              <span className="text-sm text-gray-500">
                {selectedIds.size} selected
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                disabled={isDeleting || isUploading}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isDeleting
                  ? "Deleting..."
                  : `Delete selected (${selectedIds.size})`}
              </button>
            )}
            <div className="relative">
              <select className="block appearance-none bg-white border border-gray-300 text-gray-700 py-2 px-4 pr-8 rounded leading-tight focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm">
                <option>Sort by Newest</option>
                <option>Sort by Oldest</option>
                <option>Sort by Name (A-Z)</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-700">
                <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                  <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-blue-500 border-t-transparent"></div>
            <p className="mt-3 text-gray-600">Loading your images...</p>
          </div>
        ) : images.length === 0 ? (
          <div className="p-12 text-center">
            <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">No images yet</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by uploading your first images.</p>
            <div className="mt-6">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <svg className="-ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                </svg>
                Upload Images
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 p-6">
            {images.map((image) => {
              const isSelected = selectedIds.has(image.id);
              return (
              <div
                key={image.id}
                className={`group relative bg-white rounded-lg overflow-hidden border transition-all duration-200 ${
                  isSelected
                    ? "border-blue-500 ring-2 ring-blue-200 shadow-md"
                    : "border-gray-200 hover:shadow-md"
                }`}
              >
                <div className="absolute top-3 left-3 z-10">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleImageSelection(image.id)}
                    disabled={isDeleting || isUploading}
                    aria-label={`Select ${image.original_name}`}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 bg-white/90"
                  />
                </div>
                <div className="aspect-w-16 aspect-h-9 bg-gray-100 overflow-hidden">
                  <img
                    src={image.url}
                    alt={image.original_name}
                    className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>
                <div className="p-4">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{image.original_name}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {new Date(image.created_at).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                    <div className="ml-2 flex-shrink-0 flex">
                      <a
                        href={image.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-gray-400 hover:text-gray-500 p-1"
                        title="View full size"
                      >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      </a>
                      <button
                        onClick={() => handleDeleteImage(image.id, image.original_name)}
                        disabled={isDeleting || isUploading}
                        className="text-gray-400 hover:text-red-500 p-1 disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Delete image"
                      >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}