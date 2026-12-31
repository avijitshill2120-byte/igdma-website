import { ChangeEvent, DragEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Grid,
  Image as ImageIcon,
  Link2,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MediaAsset, useCms } from '../../lib/cmsStore';

const FOLDERS = ['All', 'Branding', 'Blog', 'Services', 'Pages', 'Uploads'];
const ACCEPTED_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

interface AdminMediaProps {
  onNotify: (message: string) => void;
}

export function AdminMedia({ onNotify }: AdminMediaProps) {
  const { media, addMedia, uploadMediaFile, updateMedia, deleteMedia, bulkDeleteMedia } = useCms();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [addMode, setAddMode] = useState<'upload' | 'url'>('upload');
  const [folderFilter, setFolderFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Uploads');
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editing, setEditing] = useState<MediaAsset | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return media.filter((asset) => {
      if (folderFilter !== 'All' && asset.category !== folderFilter) return false;
      if (q && !`${asset.label} ${asset.category} ${asset.url}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [media, folderFilter, search]);

  const selectedVisibleCount = useMemo(
    () => selectedIds.filter((id) => media.some((m) => m.id === id)).length,
    [selectedIds, media]
  );

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((asset) => selectedIds.includes(asset.id));

  const validateUrl = (value: string) => {
    if (
      !value ||
      (!value.startsWith('http://') && !value.startsWith('https://') && !value.startsWith('/'))
    ) {
      return 'Enter a valid image URL (https://... or /uploads/...).';
    }
    if (value.length > 2048) {
      return 'Image URL must be 2048 characters or fewer.';
    }
    return null;
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);

    let successCount = 0;
    const errors: string[] = [];
    const customLabel = files.length === 1 ? label.trim() : '';

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
        try {
          await uploadMediaFile(file, category, customLabel || undefined);
          successCount += 1;
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Upload failed.'}`
          );
        }
      }

      if (successCount > 0) {
        setLabel('');
        onNotify(
          successCount === 1
            ? 'Uploaded image to Media Library.'
            : `Uploaded ${successCount} images to Media Library.`
        );
      }
      if (errors.length > 0) {
        setError(errors.join(' '));
      }
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      void handleUploadFiles(event.target.files);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!uploading) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (uploading) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void handleUploadFiles(event.dataTransfer.files);
    }
  };

  const handleAddUrl = async (event: FormEvent) => {
    event.preventDefault();
    const cleanUrl = url.trim();
    const validationError = validateUrl(cleanUrl);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    try {
      await addMedia({ label: label.trim() || 'Custom image', url: cleanUrl, category });
      setLabel('');
      setUrl('');
      onNotify('Added image to Media Library.');
    } catch {
      setError('Could not save media URL to Firestore.');
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const validationError = validateUrl(editing.url.trim());
    if (validationError) {
      onNotify(validationError);
      return;
    }
    try {
      await updateMedia(editing.id, {
        label: editing.label,
        category: editing.category,
        url: editing.url,
      });
      setEditing(null);
      onNotify('Updated media metadata.');
    } catch {
      onNotify('Could not update media metadata.');
    }
  };

  const handleDeleteOne = async (asset: MediaAsset) => {
    setDeleting(true);
    try {
      await deleteMedia(asset.id);
      setConfirmDeleteId(null);
      setSelectedIds((prev) => prev.filter((id) => id !== asset.id));
      if (previewAsset?.id === asset.id) {
        setPreviewAsset(null);
      }
      onNotify(`Deleted "${asset.label}".`);
    } catch {
      onNotify('Could not delete media asset.');
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    try {
      const removed = await bulkDeleteMedia(selectedIds);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      onNotify(
        removed === 1 ? 'Deleted 1 media asset.' : `Deleted ${removed} media assets.`
      );
    } catch {
      onNotify('Could not delete selected media assets.');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setConfirmBulkDelete(false);
  };

  const toggleSelectAllFiltered = () => {
    setConfirmBulkDelete(false);
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((a) => a.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      filtered.forEach((a) => next.add(a.id));
      setSelectedIds(Array.from(next));
    }
  };

  const handleCopy = (id: string, assetUrl: string) => {
    navigator.clipboard?.writeText(assetUrl).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#202124]">
            Media library
          </h1>
          <p className="text-[13px] text-[#5F6368] mt-0.5">
            {media.length} synced assets across blog posts, services, and brand pages.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12.5px] font-medium cursor-pointer ${
              viewMode === 'grid' ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12.5px] font-medium cursor-pointer ${
              viewMode === 'list' ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            List
          </button>
        </div>
      </div>

      {/* Add Media Panel: Direct Upload & URL */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg text-[12.5px]">
            <button
              type="button"
              onClick={() => {
                setAddMode('upload');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                addMode === 'upload'
                  ? 'bg-white text-[#202124] shadow-sm'
                  : 'text-[#5F6368] hover:text-[#202124]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload files
            </button>
            <button
              type="button"
              onClick={() => {
                setAddMode('url');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                addMode === 'url'
                  ? 'bg-white text-[#202124] shadow-sm'
                  : 'text-[#5F6368] hover:text-[#202124]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Add by URL
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-[12px] font-medium text-[#5F6368]">Folder</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[13px]"
            >
              {FOLDERS.filter((f) => f !== 'All').map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={addMode === 'upload' ? 'Optional label (single file)' : 'Label'}
              className="h-9 px-3 rounded-lg border border-[#DADCE0] text-[13px] w-48"
            />
          </div>
        </div>

        {addMode === 'upload' ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#1A73E8] bg-[#E8F0FE]/60'
                : 'border-[#DADCE0] bg-[#F8F9FA] hover:border-[#BDC1C6]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="w-6 h-6 text-[#1A73E8] animate-spin" />
                <p className="text-[13.5px] font-medium text-[#202124]">
                  {uploadProgress || 'Uploading…'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[13.5px] font-medium text-[#202124]">
                    Drag and drop images here, or{' '}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[#1A73E8] hover:underline font-semibold cursor-pointer"
                    >
                      browse files
                    </button>
                  </p>
                  <p className="text-[12px] text-[#5F6368] mt-1">
                    PNG, JPG, WebP, GIF, or AVIF · up to 8 MB each · saved to{' '}
                    <span className="font-medium text-[#202124]">{category}</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleAddUrl(e)}
            className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
          >
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://... or /uploads/..."
              className="flex-1 h-9 px-3 rounded-lg border border-[#DADCE0] text-[13px]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 h-9 px-5 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add URL
            </button>
          </form>
        )}

        {error && <p className="text-[12.5px] text-[#D93025]">{error}</p>}
      </div>

      {/* Folder Tabs, Search & Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg text-[12.5px] overflow-x-auto no-scrollbar max-w-full">
          {FOLDERS.map((folder) => (
            <button
              key={folder}
              type="button"
              onClick={() => setFolderFilter(folder)}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                folderFilter === folder
                  ? 'bg-white text-[#202124] shadow-sm'
                  : 'text-[#5F6368] hover:text-[#202124]'
              }`}
            >
              {folder}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {filtered.length > 0 && (
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#5F6368] cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                className="w-3.5 h-3.5 accent-[#1A73E8] cursor-pointer"
              />
              Select all
            </label>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search media…"
              className="h-9 pl-9 pr-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] w-52"
            />
          </div>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedVisibleCount > 0 && (
        <div className="bg-[#FEF7E0] border border-[#FDD663] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <span className="font-medium text-[#202124]">
            {selectedVisibleCount} {selectedVisibleCount === 1 ? 'item' : 'items'} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setConfirmBulkDelete(false);
              }}
              className="h-8 px-3 rounded-full border border-[#DADCE0] bg-white text-[#5F6368] hover:text-[#202124] text-[12.5px] cursor-pointer"
            >
              Clear
            </button>
            {confirmBulkDelete ? (
              <>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleBulkDelete()}
                  className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-[#D93025] text-white text-[12.5px] font-medium hover:bg-[#B3261E] cursor-pointer disabled:opacity-60"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  Confirm delete ({selectedVisibleCount})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-8 px-3 rounded-full border border-[#DADCE0] bg-white text-[12.5px] cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-[#D93025] text-white text-[12.5px] font-medium hover:bg-[#B3261E] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete selected
              </button>
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#DADCE0] rounded-xl py-14 px-6 text-center">
          <div className="w-11 h-11 rounded-full bg-[#F1F3F4] text-[#5F6368] flex items-center justify-center mx-auto mb-3">
            <ImageIcon className="w-5 h-5" />
          </div>
          <p className="text-[14px] font-medium text-[#202124]">No media assets found</p>
          <p className="text-[12.5px] text-[#5F6368] mt-1">
            {search || folderFilter !== 'All'
              ? 'Try clearing your search or switching folders.'
              : 'Upload an image above or add an image URL to get started.'}
          </p>
          {(search || folderFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFolderFilter('All');
              }}
              className="mt-4 h-8 px-4 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map((asset) => {
            const isSelected = selectedIds.includes(asset.id);
            return (
              <div
                key={asset.id}
                className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                  isSelected ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/20' : 'border-[#DADCE0]'
                }`}
              >
                <div className="relative">
                  <label
                    className="absolute top-2.5 left-2.5 z-10 w-6 h-6 rounded-md bg-white/95 border border-[#DADCE0] shadow-xs flex items-center justify-center cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(asset.id)}
                      className="w-3.5 h-3.5 accent-[#1A73E8] cursor-pointer"
                      aria-label={`Select ${asset.label}`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className="w-full aspect-[16/10] bg-[#F8F9FA] border-b border-[#E8EAED] overflow-hidden flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={asset.url}
                      alt={asset.label}
                      referrerPolicy="no-referrer"
                      className={
                        asset.category === 'Branding'
                          ? 'max-h-full max-w-full object-contain p-3'
                          : 'w-full h-full object-cover'
                      }
                    />
                  </button>
                  <div className="p-3.5">
                    <div className="text-[13px] font-medium text-[#202124] truncate">
                      {asset.label}
                    </div>
                    <div className="text-[12px] text-[#70757A] mt-0.5">
                      {asset.category} · {asset.addedAt}
                    </div>
                  </div>
                </div>
                <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2 text-[12px]">
                  <button
                    type="button"
                    onClick={() => handleCopy(asset.id, asset.url)}
                    className="inline-flex items-center gap-1 font-medium text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    {copiedId === asset.id ? (
                      <>
                        <Check className="w-3 h-3 text-[#1E8E3E]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy URL
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...asset })}
                      className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                      title="Edit details"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === asset.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleDeleteOne(asset)}
                          className="font-semibold text-[#D93025] hover:underline cursor-pointer disabled:opacity-60"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(asset.id)}
                        className="text-[#D93025] hover:opacity-80 cursor-pointer"
                        title="Delete asset"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368] font-medium">
                  <th className="py-2.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="w-3.5 h-3.5 accent-[#1A73E8] cursor-pointer"
                      aria-label="Select all media"
                    />
                  </th>
                  <th className="py-2.5 px-3">Preview</th>
                  <th className="py-2.5 px-3">Label</th>
                  <th className="py-2.5 px-3">Folder</th>
                  <th className="py-2.5 px-3">Added</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED]">
                {filtered.map((asset) => {
                  const isSelected = selectedIds.includes(asset.id);
                  return (
                    <tr
                      key={asset.id}
                      className={isSelected ? 'bg-[#E8F0FE]/40' : 'hover:bg-[#F8F9FA]'}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(asset.id)}
                          className="w-3.5 h-3.5 accent-[#1A73E8] cursor-pointer"
                          aria-label={`Select ${asset.label}`}
                        />
                      </td>
                      <td className="py-2.5 px-3 w-20">
                        <img
                          src={asset.url}
                          alt={asset.label}
                          referrerPolicy="no-referrer"
                          onClick={() => setPreviewAsset(asset)}
                          className="w-14 h-9 rounded object-cover border border-[#E8EAED] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#202124]">{asset.label}</div>
                        <div className="text-[11.5px] font-mono text-[#70757A] max-w-sm truncate">
                          {asset.url}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#5F6368]">{asset.category}</td>
                      <td className="py-2.5 px-3 text-[#5F6368] tabular-nums">{asset.addedAt}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-[12.5px]">
                          <button
                            type="button"
                            onClick={() => handleCopy(asset.id, asset.url)}
                            className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
                          >
                            {copiedId === asset.id ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing({ ...asset })}
                            className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                          >
                            Edit
                          </button>
                          {confirmDeleteId === asset.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void handleDeleteOne(asset)}
                                className="font-semibold text-[#D93025] hover:underline cursor-pointer disabled:opacity-60"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(asset.id)}
                              className="text-[#D93025] hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/45 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DADCE0] rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#202124]">
                Edit media asset
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] text-[#5F6368] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">Label</label>
                <input
                  type="text"
                  value={editing.label}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">Folder</label>
                <select
                  value={editing.category}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, category: e.target.value } : prev))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white"
                >
                  {FOLDERS.filter((f) => f !== 'All').map((folder) => (
                    <option key={folder} value={folder}>
                      {folder}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">URL</label>
                <input
                  type="text"
                  value={editing.url}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, url: e.target.value } : prev))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-9 px-4 rounded-full border border-[#DADCE0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEdit()}
                  className="h-9 px-5 rounded-full bg-[#1A73E8] text-white font-medium hover:bg-[#1765CC] cursor-pointer"
                >
                  Save changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Preview */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/80 flex items-center justify-center p-6"
          onClick={() => setPreviewAsset(null)}
        >
          <div
            className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E8EAED] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-[#202124] truncate">
                  {previewAsset.label}
                </div>
                <div className="text-[12px] text-[#5F6368]">
                  {previewAsset.category} · {previewAsset.addedAt}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(previewAsset.id, previewAsset.url)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#1A73E8] hover:bg-[#F8F9FA] cursor-pointer"
                >
                  {copiedId === previewAsset.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1E8E3E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy URL
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteOne(previewAsset)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#FAD2CF] bg-[#FCE8E6] text-[12.5px] font-medium text-[#C5221F] hover:bg-[#FAD2CF] cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  className="p-1.5 rounded-full hover:bg-[#F1F3F4] text-[#5F6368] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="bg-[#F8F9FA] p-6 flex items-center justify-center max-h-[70vh]">
              <img
                src={previewAsset.url}
                alt={previewAsset.label}
                referrerPolicy="no-referrer"
                className="max-h-[60vh] max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
