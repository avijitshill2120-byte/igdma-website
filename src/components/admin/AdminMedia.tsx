import { ChangeEvent, DragEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Grid,
  Image as ImageIcon,
  Link2,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MediaAsset, useCms } from '../../lib/cmsStore';
import {
  buildImgHtmlSnippet,
  formatBytes,
  generateAltTextFromName,
  scoreMediaSeo,
  slugifyImageFileName,
} from '../../lib/imageSeo';

const FOLDERS = ['All', 'Branding', 'Blog', 'Services', 'Pages', 'Uploads'];
const ACCEPTED_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

type SeoFilterMode = 'all' | 'missing-alt' | 'needs-seo';

interface AdminMediaProps {
  onNotify: (message: string) => void;
}

export function AdminMedia({ onNotify }: AdminMediaProps) {
  const { media, addMedia, uploadMediaFile, updateMedia, deleteMedia, bulkDeleteMedia } = useCms();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [addMode, setAddMode] = useState<'upload' | 'url'>('upload');
  const [folderFilter, setFolderFilter] = useState('All');
  const [seoFilter, setSeoFilter] = useState<SeoFilterMode>('all');
  const [search, setSearch] = useState('');

  const [label, setLabel] = useState('');
  const [altText, setAltText] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Uploads');
  const [optimizeForWeb, setOptimizeForWeb] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const seoMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof scoreMediaSeo>>();
    media.forEach((asset) => {
      map.set(asset.id, scoreMediaSeo(asset));
    });
    return map;
  }, [media]);

  const seoSummary = useMemo(() => {
    let withAlt = 0;
    let optimized = 0;
    let needsSeo = 0;
    let totalScore = 0;
    media.forEach((asset) => {
      const s = seoMap.get(asset.id) ?? scoreMediaSeo(asset);
      if (s.checks.hasAlt) withAlt += 1;
      if (s.checks.optimizedOrNextGen) optimized += 1;
      if (s.score < 80) needsSeo += 1;
      totalScore += s.score;
    });
    return {
      total: media.length,
      withAlt,
      optimized,
      needsSeo,
      avgScore: media.length > 0 ? Math.round(totalScore / media.length) : 0,
    };
  }, [media, seoMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return media.filter((asset) => {
      if (folderFilter !== 'All' && asset.category !== folderFilter) return false;
      const seo = seoMap.get(asset.id);
      if (seoFilter === 'missing-alt' && seo?.checks.hasAlt) return false;
      if (seoFilter === 'needs-seo' && seo && seo.score >= 80) return false;
      if (
        q &&
        !`${asset.label} ${asset.category} ${asset.url} ${asset.altText ?? ''} ${asset.titleText ?? ''} ${asset.caption ?? ''} ${asset.fileName ?? ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [media, folderFilter, seoFilter, search, seoMap]);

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
    let totalSavedBytes = 0;
    let totalOriginalBytes = 0;
    const errors: string[] = [];
    const customLabel = files.length === 1 ? label.trim() : '';
    const customAlt = files.length === 1 ? altText.trim() : '';

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadProgress(
          optimizeForWeb
            ? `Optimizing & uploading ${i + 1} of ${files.length}: ${file.name}`
            : `Uploading ${i + 1} of ${files.length}: ${file.name}`
        );
        try {
          const uploaded = await uploadMediaFile(file, category, {
            label: customLabel || undefined,
            altText: customAlt || undefined,
            optimize: optimizeForWeb,
          });
          successCount += 1;
          if (uploaded.originalSizeBytes && uploaded.sizeBytes) {
            totalOriginalBytes += uploaded.originalSizeBytes;
            if (uploaded.sizeBytes < uploaded.originalSizeBytes) {
              totalSavedBytes += uploaded.originalSizeBytes - uploaded.sizeBytes;
            }
          }
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Upload failed.'}`
          );
        }
      }

      if (successCount > 0) {
        setLabel('');
        setAltText('');
        if (totalSavedBytes > 0 && totalOriginalBytes > 0) {
          const pct = Math.round((totalSavedBytes / totalOriginalBytes) * 100);
          onNotify(
            successCount === 1
              ? `Uploaded & compressed image (saved ${formatBytes(totalSavedBytes)}, -${pct}%).`
              : `Uploaded ${successCount} images (saved ${formatBytes(totalSavedBytes)}, -${pct}%).`
          );
        } else {
          onNotify(
            successCount === 1
              ? 'Uploaded image to Media Library with SEO alt text.'
              : `Uploaded ${successCount} images to Media Library with SEO alt text.`
          );
        }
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
    const derivedName = label.trim() || cleanUrl.split('/').pop()?.split('?')[0] || 'Custom image';
    try {
      await addMedia({
        label: label.trim() || generateAltTextFromName(derivedName) || 'Custom image',
        url: cleanUrl,
        category,
        altText: altText.trim() || generateAltTextFromName(derivedName),
      });
      setLabel('');
      setAltText('');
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
        altText: editing.altText ?? '',
        titleText: editing.titleText ?? '',
        caption: editing.caption ?? '',
        description: editing.description ?? '',
        fileName: editing.fileName ?? '',
      });
      if (previewAsset?.id === editing.id) {
        setPreviewAsset({ ...editing });
      }
      setEditing(null);
      onNotify('Updated image SEO & metadata.');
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

  const handleCopy = (key: string, value: string, toastMessage?: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(key);
    if (toastMessage) onNotify(toastMessage);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const scoreBadgeClass = (level: 'good' | 'fair' | 'needs-work') => {
    if (level === 'good') return 'bg-[#E6F4EA] text-[#137333] border-[#CEEAD6]';
    if (level === 'fair') return 'bg-[#FEF7E0] text-[#B06000] border-[#FEEFC3]';
    return 'bg-[#FCE8E6] text-[#C5221F] border-[#FAD2CF]';
  };

  const savingsPct = (asset: MediaAsset) => {
    if (!asset.originalSizeBytes || !asset.sizeBytes || asset.sizeBytes >= asset.originalSizeBytes) {
      return null;
    }
    return Math.round(((asset.originalSizeBytes - asset.sizeBytes) / asset.originalSizeBytes) * 100);
  };

  const editingSeo = editing ? scoreMediaSeo(editing) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#202124]">
            Media library
          </h1>
          <p className="text-[13px] text-[#5F6368] mt-0.5">
            {media.length} synced assets with lossless-grade WebP optimization and Image SEO scoring.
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

      {/* Image SEO Health Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DADCE0] rounded-xl px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#5F6368]">Avg. Image SEO score</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-[22px] font-semibold text-[#202124] tabular-nums">
              {seoSummary.avgScore}
            </span>
            <span className="text-[12px] text-[#70757A]">/ 100</span>
          </div>
        </div>
        <div className="bg-white border border-[#DADCE0] rounded-xl px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#5F6368]">With alt text</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-[22px] font-semibold text-[#202124] tabular-nums">
              {seoSummary.withAlt}
            </span>
            <span className="text-[12px] text-[#70757A]">of {seoSummary.total}</span>
          </div>
        </div>
        <div className="bg-white border border-[#DADCE0] rounded-xl px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#5F6368]">WebP / optimized</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-[22px] font-semibold text-[#137333] tabular-nums">
              {seoSummary.optimized}
            </span>
            <span className="text-[12px] text-[#70757A]">of {seoSummary.total}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSeoFilter((prev) => (prev === 'needs-seo' ? 'all' : 'needs-seo'))}
          className={`text-left border rounded-xl px-4 py-3 transition-colors cursor-pointer ${
            seoFilter === 'needs-seo'
              ? 'bg-[#FEF7E0] border-[#FDD663]'
              : 'bg-white border-[#DADCE0] hover:border-[#BDC1C6]'
          }`}
        >
          <div className="text-[11.5px] font-medium text-[#5F6368]">Needs SEO attention</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-display text-[22px] font-semibold text-[#B06000] tabular-nums">
              {seoSummary.needsSeo}
            </span>
            <span className="text-[11.5px] font-medium text-[#1A73E8]">
              {seoFilter === 'needs-seo' ? 'Showing' : 'Filter'}
            </span>
          </div>
        </button>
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
              placeholder={addMode === 'upload' ? 'Label (optional)' : 'Label'}
              className="h-9 px-3 rounded-lg border border-[#DADCE0] text-[13px] w-40"
            />
            <input
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="SEO alt text (optional)"
              className="h-9 px-3 rounded-lg border border-[#DADCE0] text-[13px] w-48"
            />
          </div>
        </div>

        {addMode === 'upload' ? (
          <>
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
                      PNG, JPG, WebP, GIF, or AVIF · SEO filename & alt text generated automatically · saved to{' '}
                      <span className="font-medium text-[#202124]">{category}</span>
                    </p>
                  </div>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#5F6368] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={optimizeForWeb}
                onChange={(e) => setOptimizeForWeb(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1A73E8] cursor-pointer"
              />
              <span>
                Optimize for Web (convert to crisp WebP only when smaller — keeps exact original if not)
              </span>
            </label>
          </>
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

        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-[#FCE8E6] border border-[#FAD2CF] px-3 py-2 text-[12.5px] text-[#C5221F]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Folder Tabs, SEO Filter, Search & Bulk Select */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 max-w-full">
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

          <select
            value={seoFilter}
            onChange={(e) => setSeoFilter(e.target.value as SeoFilterMode)}
            className="h-9 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[12.5px] text-[#3C4043]"
            aria-label="Filter by Image SEO status"
          >
            <option value="all">All SEO status</option>
            <option value="missing-alt">Missing alt text</option>
            <option value="needs-seo">Needs SEO (&lt; 80)</option>
          </select>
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
              placeholder="Search label, alt, file…"
              className="h-9 pl-9 pr-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] w-56"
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
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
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
            {search || folderFilter !== 'All' || seoFilter !== 'all'
              ? 'Try clearing your search or switching filters.'
              : 'Upload an image above or add an image URL to get started.'}
          </p>
          {(search || folderFilter !== 'All' || seoFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFolderFilter('All');
                setSeoFilter('all');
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
            const seo = seoMap.get(asset.id) ?? scoreMediaSeo(asset);
            const saved = savingsPct(asset);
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
                    onClick={() => setEditing({ ...asset })}
                    title={seo.missing.length > 0 ? seo.missing.join(' · ') : 'Image SEO optimized'}
                    className={`absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums cursor-pointer ${scoreBadgeClass(
                      seo.level
                    )}`}
                  >
                    SEO {seo.score}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className="w-full aspect-[16/10] bg-[#F8F9FA] border-b border-[#E8EAED] overflow-hidden flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={asset.url}
                      alt={asset.altText || asset.label}
                      referrerPolicy="no-referrer"
                      className={
                        asset.category === 'Branding'
                          ? 'max-h-full max-w-full object-contain p-3'
                          : 'w-full h-full object-cover'
                      }
                    />
                  </button>
                  <div className="p-3.5 space-y-1">
                    <div className="text-[13px] font-medium text-[#202124] truncate">
                      {asset.label}
                    </div>
                    <div className="text-[11.5px] text-[#70757A] flex flex-wrap items-center gap-x-1.5">
                      <span>{asset.category}</span>
                      <span>·</span>
                      <span>{asset.addedAt}</span>
                      {asset.sizeBytes ? (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">{formatBytes(asset.sizeBytes)}</span>
                        </>
                      ) : null}
                      {saved ? (
                        <span className="text-[#137333] font-medium tabular-nums">(-{saved}%)</span>
                      ) : null}
                    </div>
                    {asset.altText ? (
                      <div className="text-[11px] text-[#5F6368] truncate" title={asset.altText}>
                        Alt: {asset.altText}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#C5221F]">Missing alt text</div>
                    )}
                  </div>
                </div>
                <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(`url-${asset.id}`, asset.url)}
                      className="inline-flex items-center gap-1 font-medium text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      {copiedKey === `url-${asset.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-[#1E8E3E]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          URL
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          `html-${asset.id}`,
                          buildImgHtmlSnippet(asset),
                          'Copied SEO <img> HTML tag.'
                        )
                      }
                      className="inline-flex items-center gap-1 font-medium text-[#5F6368] hover:text-[#202124] cursor-pointer"
                      title="Copy SEO-ready <img> tag"
                    >
                      <Code2 className="w-3 h-3" />
                      {copiedKey === `html-${asset.id}` ? 'Copied' : 'HTML'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...asset })}
                      className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                      title="Edit Image SEO & details"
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
                  <th className="py-2.5 px-3">Label & Alt Text</th>
                  <th className="py-2.5 px-3">SEO</th>
                  <th className="py-2.5 px-3">Size / Dims</th>
                  <th className="py-2.5 px-3">Folder</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED]">
                {filtered.map((asset) => {
                  const isSelected = selectedIds.includes(asset.id);
                  const seo = seoMap.get(asset.id) ?? scoreMediaSeo(asset);
                  const saved = savingsPct(asset);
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
                          alt={asset.altText || asset.label}
                          referrerPolicy="no-referrer"
                          onClick={() => setPreviewAsset(asset)}
                          className="w-14 h-9 rounded object-cover border border-[#E8EAED] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="font-medium text-[#202124] truncate">{asset.label}</div>
                        <div className="text-[11.5px] truncate">
                          {asset.altText ? (
                            <span className="text-[#5F6368]">Alt: {asset.altText}</span>
                          ) : (
                            <span className="text-[#C5221F]">Missing alt text</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...asset })}
                          title={seo.missing.join(' · ')}
                          className={`px-2 py-0.5 rounded-full border text-[11.5px] font-semibold tabular-nums cursor-pointer ${scoreBadgeClass(
                            seo.level
                          )}`}
                        >
                          {seo.score}/100
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-[12px] text-[#5F6368] whitespace-nowrap tabular-nums">
                        <div>
                          {asset.sizeBytes ? formatBytes(asset.sizeBytes) : '—'}
                          {saved ? (
                            <span className="ml-1 text-[#137333] font-medium">(-{saved}%)</span>
                          ) : null}
                        </div>
                        {asset.width && asset.height ? (
                          <div className="text-[11px] text-[#70757A]">
                            {asset.width}×{asset.height}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-[#5F6368]">{asset.category}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-[12.5px]">
                          <button
                            type="button"
                            onClick={() => handleCopy(`url-${asset.id}`, asset.url)}
                            className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
                          >
                            {copiedKey === `url-${asset.id}` ? 'Copied' : 'URL'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                `html-${asset.id}`,
                                buildImgHtmlSnippet(asset),
                                'Copied SEO <img> HTML tag.'
                              )
                            }
                            className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                          >
                            {copiedKey === `html-${asset.id}` ? 'Copied' : 'HTML'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing({ ...asset })}
                            className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
                          >
                            SEO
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

      {/* Edit Image SEO & Metadata Modal */}
      {editing && editingSeo && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/45 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-xl bg-white border border-[#DADCE0] rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <h2 className="font-display text-[17px] font-semibold text-[#202124] truncate">
                  Edit Image SEO & metadata
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[11.5px] font-semibold tabular-nums shrink-0 ${scoreBadgeClass(
                    editingSeo.level
                  )}`}
                >
                  SEO {editingSeo.score}/100
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] text-[#5F6368] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-[13px] overflow-y-auto">
              <div className="flex items-center gap-4 p-3 rounded-xl bg-[#F8F9FA] border border-[#E8EAED]">
                <img
                  src={editing.url}
                  alt={editing.altText || editing.label}
                  referrerPolicy="no-referrer"
                  className="w-20 h-14 rounded-lg object-cover border border-[#DADCE0] bg-white shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1 text-[12px] text-[#5F6368]">
                  <div className="font-medium text-[#202124] truncate">
                    {editing.fileName || editing.url.split('/').pop()}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2">
                    {editing.width && editing.height ? (
                      <span>
                        {editing.width}×{editing.height}px
                      </span>
                    ) : null}
                    {editing.sizeBytes ? <span>{formatBytes(editing.sizeBytes)}</span> : null}
                    {editing.originalSizeBytes &&
                    editing.sizeBytes &&
                    editing.sizeBytes < editing.originalSizeBytes ? (
                      <span className="text-[#137333] font-medium">
                        (saved {formatBytes(editing.originalSizeBytes - editing.sizeBytes)}, -
                        {savingsPct(editing)}%)
                      </span>
                    ) : null}
                    {editing.mimeType ? <span className="uppercase">{editing.mimeType.replace('image/', '')}</span> : null}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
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
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[12px] font-medium text-[#5F6368]">
                    Alt text (for Google Images & accessibility)
                  </label>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] tabular-nums ${
                        (editing.altText?.length || 0) > 125 ? 'text-[#C5221F]' : 'text-[#70757A]'
                      }`}
                    >
                      {editing.altText?.length || 0}/125
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing((prev) =>
                          prev
                            ? {
                                ...prev,
                                altText: generateAltTextFromName(prev.label || prev.fileName || ''),
                              }
                            : prev
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-fill
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={editing.altText ?? ''}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, altText: e.target.value } : prev))
                  }
                  placeholder="Describe what the image shows using natural keywords"
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                    Image title attribute
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={editing.titleText ?? ''}
                    onChange={(e) =>
                      setEditing((prev) => (prev ? { ...prev, titleText: e.target.value } : prev))
                    }
                    placeholder="Short hover title"
                    className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[12px] font-medium text-[#5F6368]">SEO filename</label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing((prev) =>
                          prev
                            ? {
                                ...prev,
                                fileName: slugifyImageFileName(
                                  prev.label || prev.fileName || 'image',
                                  prev.mimeType
                                ),
                              }
                            : prev
                        )
                      }
                      className="text-[11px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      Slugify
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={160}
                    value={editing.fileName ?? ''}
                    onChange={(e) =>
                      setEditing((prev) => (prev ? { ...prev, fileName: e.target.value } : prev))
                    }
                    placeholder="keyword-image-name.webp"
                    className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] font-mono text-[12px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">Caption</label>
                <input
                  type="text"
                  maxLength={300}
                  value={editing.caption ?? ''}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, caption: e.target.value } : prev))
                  }
                  placeholder="Optional caption shown below the image"
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                  Description / SEO context
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editing.description ?? ''}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                  }
                  placeholder="Optional long description for internal search and image context"
                  className="w-full px-3 py-2 rounded-lg border border-[#DADCE0]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">URL</label>
                <input
                  type="text"
                  value={editing.url}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, url: e.target.value } : prev))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] font-mono text-[12px]"
                />
              </div>

              {/* Live SEO Checklist */}
              <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3.5 space-y-1.5 text-[12px]">
                <div className="font-semibold text-[#202124] mb-1">Image SEO checklist</div>
                {[
                  { ok: editingSeo.checks.goodAltLength, text: 'Descriptive alt text (10–125 characters)' },
                  { ok: editingSeo.checks.seoFileName, text: 'Lowercase hyphenated SEO filename' },
                  { ok: editingSeo.checks.optimizedOrNextGen, text: 'WebP/AVIF format or under 300 KB' },
                  { ok: editingSeo.checks.hasTitleOrCaption, text: 'Title or caption provided' },
                  { ok: editingSeo.checks.hasDimensions, text: 'Width & height stored (prevents layout shift)' },
                ].map((item) => (
                  <div key={item.text} className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        item.ok ? 'text-[#137333]' : 'text-[#BDC1C6]'
                      }`}
                    />
                    <span className={item.ok ? 'text-[#202124]' : 'text-[#70757A]'}>
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#E8EAED] flex flex-wrap items-center justify-between gap-2 bg-white">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `modal-html-${editing.id}`,
                    buildImgHtmlSnippet(editing),
                    'Copied SEO <img> HTML tag.'
                  )
                }
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                {copiedKey === `modal-html-${editing.id}` ? 'Copied tag' : 'Copy <img> tag'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-9 px-4 rounded-full border border-[#DADCE0] text-[13px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEdit()}
                  className="h-9 px-5 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] cursor-pointer"
                >
                  Save SEO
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
            <div className="px-5 py-3.5 border-b border-[#E8EAED] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-[#202124] truncate">
                  {previewAsset.label}
                </div>
                <div className="text-[12px] text-[#5F6368]">
                  {previewAsset.category} · {previewAsset.addedAt}
                  {previewAsset.width && previewAsset.height
                    ? ` · ${previewAsset.width}×${previewAsset.height}`
                    : ''}
                  {previewAsset.sizeBytes ? ` · ${formatBytes(previewAsset.sizeBytes)}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `preview-html-${previewAsset.id}`,
                      buildImgHtmlSnippet(previewAsset),
                      'Copied SEO <img> HTML tag.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  {copiedKey === `preview-html-${previewAsset.id}` ? 'Copied' : '<img>'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(`preview-url-${previewAsset.id}`, previewAsset.url)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#1A73E8] hover:bg-[#F8F9FA] cursor-pointer"
                >
                  {copiedKey === `preview-url-${previewAsset.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1E8E3E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      URL
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ ...previewAsset })}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  SEO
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
            <div className="bg-[#F8F9FA] p-6 flex flex-col items-center justify-center max-h-[70vh] gap-3">
              <img
                src={previewAsset.url}
                alt={previewAsset.altText || previewAsset.label}
                referrerPolicy="no-referrer"
                className="max-h-[55vh] max-w-full object-contain rounded-lg"
              />
              {previewAsset.altText && (
                <p className="text-[12px] text-[#5F6368] text-center max-w-xl">
                  <span className="font-medium text-[#202124]">Alt:</span> {previewAsset.altText}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
