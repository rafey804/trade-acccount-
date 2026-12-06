'use client';

// =============================================================================
// Notes Page — Cyberpunk HUD Intel Vault
// Features: Clipboard Ctrl+V image paste, drag & drop / file upload,
// compact image thumbnails + full-screen Lightbox, trading templates,
// quick-insert toolbar, tag filters, pin, export .md, aligned HUD grid
// =============================================================================

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Pin,
  PinOff,
  Trash2,
  X,
  Save,
  StickyNote,
  Tag,
  Clock,
  Sparkles,
  ImagePlus,
  Copy,
  Check,
  Download,
  ZoomIn,
  FileText,
  Layers,
  Loader2,
  ClipboardPaste,
} from 'lucide-react';
import PageTransition from '@/components/ui/PageTransition';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Note {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  content: string;
  color: string;
  pinned: boolean;
  tags: string[];
}

// ── Image Serialization Helpers (zero DB migration needed) ────────────────────

const IMAGE_MARKER_REGEX = /\n*<!--tcc_images:(\[[\s\S]*?\])-->\s*$/;

function parseNoteContent(raw: string): { text: string; images: string[] } {
  if (!raw) return { text: '', images: [] };
  const match = raw.match(IMAGE_MARKER_REGEX);
  if (!match) return { text: raw, images: [] };
  try {
    const images = JSON.parse(match[1]);
    const text = raw.replace(IMAGE_MARKER_REGEX, '').trimEnd();
    return {
      text,
      images: Array.isArray(images) ? images.filter((u) => typeof u === 'string') : [],
    };
  } catch {
    return { text: raw, images: [] };
  }
}

function serializeNoteContent(text: string, images: string[]): string {
  const cleanText = text.trim();
  if (!images || images.length === 0) return cleanText;
  return `${cleanText}\n\n<!--tcc_images:${JSON.stringify(images)}-->`;
}

// ── Image Upload + Compact Fallback Compression ───────────────────────────────

async function compressImageToDataUrl(file: File, maxWidth = 1100, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', quality));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

async function uploadNoteImage(file: File): Promise<string> {
  // Try Supabase /api/screenshots first
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/screenshots', { method: 'POST', body: formData });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) return data.url;
    }
  } catch {
    // Fallback below
  }
  // Fallback: compact WebP DataURL so paste/upload always works
  return compressImageToDataUrl(file);
}

// ── Color Palette ─────────────────────────────────────────────────────────────

const NOTE_COLORS: { id: string; label: string; dot: string; glow: string }[] = [
  { id: 'default', label: 'Cyan HUD', dot: '#00F0FF', glow: 'rgba(0, 240, 255, 0.14)' },
  { id: 'gold',    label: 'Gold',     dot: '#F5B041', glow: 'rgba(245, 176, 65, 0.14)' },
  { id: 'green',   label: 'Profit',   dot: '#00E676', glow: 'rgba(0, 230, 118, 0.14)' },
  { id: 'red',     label: 'Risk',     dot: '#FF3B5C', glow: 'rgba(255, 59, 92, 0.14)' },
  { id: 'blue',    label: 'Intel',    dot: '#3B82F6', glow: 'rgba(59, 130, 246, 0.14)' },
  { id: 'purple',  label: 'Strategy', dot: '#E040FB', glow: 'rgba(224, 64, 251, 0.14)' },
];

function getColorStyle(colorId: string) {
  return NOTE_COLORS.find((c) => c.id === colorId) ?? NOTE_COLORS[0];
}

// ── Quick Trading Templates ───────────────────────────────────────────────────

const NOTE_TEMPLATES: { label: string; title: string; tags: string[]; body: string }[] = [
  {
    label: 'SMC / ICT Setup',
    title: 'XAU/USD — SMC/ICT Setup',
    tags: ['SMC', 'XAUUSD'],
    body: `• HTF Bias (4H/1H): \n• Key Liquidity (PDH/PDL/EQH): \n• POI (OB / FVG): \n• LTF Confirmation (CHoCH / MSS): \n• Entry / SL / TP: \n• Result & Notes: `,
  },
  {
    label: 'Backtest Log',
    title: 'Backtest Session Log',
    tags: ['Backtest', 'Liquidity'],
    body: `• Pair & Timeframe: \n• Session (London / NY): \n• Setup Rules Met: \n• Outcome (Win / Loss / BE): \n• R:R Achieved: \n• Key Observation: `,
  },
  {
    label: 'Psychology Review',
    title: 'Mindset & Discipline Check',
    tags: ['Psychology', 'Rules'],
    body: `• Emotional State: \n• Rule Followed / Broken: \n• Trigger / Mistake: \n• Action Plan for Next Session: `,
  },
];

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ── Lightbox Modal ────────────────────────────────────────────────────────────

function ImageLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2.5 rounded-xl cursor-pointer transition-colors"
        style={{ background: 'var(--surface-solid)', border: '1px solid var(--cyber-border)', color: 'var(--fg)' }}
        aria-label="Close image preview"
      >
        <X size={18} />
      </button>
      <motion.img
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        src={src}
        alt="Note attachment"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[88vh] rounded-2xl object-contain"
        style={{ border: '1px solid var(--cyber-border)', boxShadow: '0 0 40px rgba(0, 240, 255, 0.2)' }}
      />
    </motion.div>
  );
}

// ── NoteCard ──────────────────────────────────────────────────────────────────

function NoteCard({
  note,
  onClick,
  onDelete,
  onTogglePin,
  onZoomImage,
}: {
  note: Note;
  onClick: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onZoomImage: (url: string) => void;
}) {
  const cs = getColorStyle(note.color);
  const { text, images } = useMemo(() => parseNoteContent(note.content), [note.content]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.22 }}
      onClick={onClick}
      className="cyber-card hud-corners cursor-pointer group flex flex-col justify-between h-full !p-5"
      style={{
        borderColor: note.pinned ? cs.dot : undefined,
        boxShadow: note.pinned ? `0 0 22px ${cs.glow}` : undefined,
      }}
      id={`note-card-${note.id}`}
    >
      {/* Top Accent Strip */}
      <div
        className="absolute top-0 left-6 right-6 h-[2px] rounded-full opacity-75"
        style={{ background: `linear-gradient(90deg, transparent, ${cs.dot}, transparent)` }}
      />

      <div>
        {/* Title Row */}
        <div className="flex items-start justify-between gap-2.5 mb-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className="mt-1.5 w-2 h-2 rounded-full shrink-0"
              style={{ background: cs.dot, boxShadow: `0 0 8px ${cs.dot}` }}
            />
            <h3 className="font-bold text-sm leading-snug line-clamp-2" style={{ color: 'var(--fg)' }}>
              {note.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin();
              }}
              className="p-1.5 rounded-lg transition-colors cursor-pointer"
              style={{
                background: note.pinned ? cs.glow : 'var(--surface-2)',
                color: note.pinned ? cs.dot : 'var(--fg-3)',
              }}
              title={note.pinned ? 'Unpin note' : 'Pin note'}
            >
              {note.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-1.5 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: 'var(--loss)' }}
              title="Delete note"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Content Preview */}
        <p
          className="text-xs leading-relaxed line-clamp-4 whitespace-pre-line mb-3.5"
          style={{ color: 'var(--fg-2)' }}
        >
          {text}
        </p>

        {/* Compact Image Thumbnails (never oversized!) */}
        {images.length > 0 && (
          <div className="flex items-center gap-2 mb-3.5 overflow-hidden">
            {images.slice(0, 3).map((imgUrl, idx) => (
              <div
                key={idx}
                onClick={(e) => {
                  e.stopPropagation();
                  onZoomImage(imgUrl);
                }}
                className="relative w-16 h-12 rounded-lg overflow-hidden shrink-0 group/img border transition-transform hover:scale-105"
                style={{ borderColor: 'var(--cyber-border)', background: 'var(--surface-2)' }}
                title="Click to zoom chart"
              >
                <img src={imgUrl} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                  <ZoomIn size={12} className="text-white" />
                </div>
              </div>
            ))}
            {images.length > 3 && (
              <span
                className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg"
                style={{ background: 'var(--cyber-cyan-dim)', color: 'var(--cyber-cyan)' }}
              >
                +{images.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer: Tags + Timestamp */}
      <div>
        {note.tags && note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {note.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md"
                style={{
                  background: 'var(--surface-2)',
                  color: 'var(--cyber-cyan)',
                  border: '1px solid var(--cyber-border)',
                }}
              >
                #{tag}
              </span>
            ))}
            {note.tags.length > 3 && (
              <span className="text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                +{note.tags.length - 3}
              </span>
            )}
          </div>
        )}

        <div
          className="flex items-center justify-between pt-2.5 text-[10px] font-mono"
          style={{ borderTop: '1px solid var(--border)', color: 'var(--fg-3)' }}
        >
          <span className="flex items-center gap-1.5">
            <Clock size={11} />
            {formatDate(note.updated_at || note.created_at)}
          </span>
          {images.length > 0 && (
            <span style={{ color: 'var(--cyber-cyan)' }}>
              {images.length} IMG{images.length > 1 ? 'S' : ''}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Note Editor Modal ─────────────────────────────────────────────────────────

function NoteModal({
  note,
  onClose,
  onSave,
  onZoomImage,
}: {
  note: Note | null;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    content: string;
    color: string;
    pinned: boolean;
    tags: string[];
  }) => Promise<void>;
  onZoomImage: (url: string) => void;
}) {
  const parsed = useMemo(() => parseNoteContent(note?.content || ''), [note?.content]);

  const [title, setTitle] = useState(note?.title || '');
  const [content, setContent] = useState(parsed.text);
  const [images, setImages] = useState<string[]>(parsed.images);
  const [color, setColor] = useState(note?.color || 'default');
  const [pinned, setPinned] = useState(note?.pinned || false);
  const [tags, setTags] = useState<string[]>(note?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleImageFiles = async (files: FileList | File[]) => {
    const valid = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    setUploadingImg(true);
    setError('');
    try {
      const uploadedUrls: string[] = [];
      for (const file of valid.slice(0, 6)) {
        const url = await uploadNoteImage(file);
        uploadedUrls.push(url);
      }
      setImages((prev) => [...prev, ...uploadedUrls]);
    } catch {
      setError('Could not process one or more images.');
    } finally {
      setUploadingImg(false);
    }
  };

  // Direct Ctrl+V Clipboard Image Paste
  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleImageFiles(imageFiles);
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((c) => `${c}${c ? '\n' : ''}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 10);
  };

  const applyTemplate = (tpl: (typeof NOTE_TEMPLATES)[number]) => {
    if (!title.trim()) setTitle(tpl.title);
    setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${tpl.body}` : tpl.body));
    setTags((prev) => Array.from(new Set([...prev, ...tpl.tags])));
  };

  const addTag = () => {
    const clean = tagInput.trim().replace(/^#/, '');
    if (clean && !tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(`${title}\n\n${content}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportMd = () => {
    const md = `# ${title || 'Untitled Note'}\n\nTags: ${tags.map((t) => `#${t}`).join(' ')}\n\n${content}`;
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'trading-note').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!content.trim() && images.length === 0)) {
      setError('Title and note content (or at least 1 image) are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const serialized = serializeNoteContent(content || 'Chart Screenshot Note', images);
      await onSave({
        id: note?.id,
        title: title.trim(),
        content: serialized,
        color,
        pinned,
        tags,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setSaving(false);
    }
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 18 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        onPaste={handlePaste}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) handleImageFiles(e.dataTransfer.files);
        }}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl p-5 sm:p-6 relative"
        style={{
          background: 'var(--surface-solid)',
          border: `1px solid ${isDragging ? 'var(--cyber-cyan)' : 'var(--cyber-border)'}`,
          boxShadow: '0 24px 60px rgba(0,0,0,0.7), 0 0 30px var(--cyber-cyan-dim)',
        }}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 mb-4 pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--cyber-cyan-dim)', color: 'var(--cyber-cyan)' }}
            >
              <FileText size={16} />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-wide uppercase gradient-text-cyber">
                {note ? 'EDIT INTEL NOTE' : 'NEW INTEL NOTE'}
              </h2>
              <p className="text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                TIP: PRESS CTRL+V ANYWHERE TO PASTE CHART SCREENSHOTS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyText}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: copied ? 'var(--profit)' : 'var(--fg-2)' }}
              title="Copy note text"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: 'var(--fg-2)' }}
              title="Export as Markdown (.md)"
            >
              <Download size={14} />
            </button>
            <button
              type="button"
              onClick={() => setPinned(!pinned)}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{
                background: pinned ? 'var(--cyber-cyan-dim)' : 'var(--surface-2)',
                color: pinned ? 'var(--cyber-cyan)' : 'var(--fg-2)',
              }}
              title={pinned ? 'Unpin' : 'Pin to top'}
            >
              {pinned ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: 'var(--fg-3)' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              className="p-3 rounded-xl text-xs font-mono"
              style={{ background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid rgba(255,59,92,0.3)' }}
            >
              {error}
            </div>
          )}

          {/* Templates Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider mr-1" style={{ color: 'var(--fg-3)' }}>
              TEMPLATES:
            </span>
            {NOTE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all cursor-pointer"
                style={{
                  background: 'var(--surface-2)',
                  color: 'var(--cyber-cyan)',
                  border: '1px solid var(--cyber-border)',
                }}
              >
                + {tpl.label}
              </button>
            ))}
          </div>

          {/* Title */}
          <div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title (e.g. XAU/USD London Sweep Setup)"
              className="form-input font-bold text-base"
              required
              autoFocus
            />
          </div>

          {/* Quick-Insert Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'XAU/USD', val: 'XAU/USD ' },
                { label: 'BTC/USD', val: 'BTC/USD ' },
                { label: '🟢 Bullish', val: '🟢 Bullish ' },
                { label: '🔴 Bearish', val: '🔴 Bearish ' },
                { label: '☑ Check', val: '\n[ ] ' },
                {
                  label: '🕒 Time',
                  val: `[${new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })} PKT] `,
                },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => insertSnippet(btn.val)}
                  className="px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer hover:opacity-80"
                  style={{ background: 'var(--surface-solid)', color: 'var(--fg-2)', border: '1px solid var(--border)' }}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImg}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer"
              style={{
                background: 'var(--cyber-cyan-dim)',
                color: 'var(--cyber-cyan)',
                border: '1px solid rgba(0, 240, 255, 0.35)',
              }}
            >
              {uploadingImg ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />}
              Add Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && handleImageFiles(e.target.files)}
            />
          </div>

          {/* Content Textarea */}
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              placeholder="Write your trading analysis, backtest notes, or press Ctrl+V to paste a chart screenshot..."
              className="form-input resize-y min-h-[150px] leading-relaxed text-sm"
            />
            <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
              <span className="flex items-center gap-1">
                <ClipboardPaste size={11} style={{ color: 'var(--cyber-cyan)' }} />
                Paste (Ctrl+V) or drop images anywhere in this window
              </span>
              <span>{wordCount} words · {content.length} chars</span>
            </div>
          </div>

          {/* Compact Image Strip (Controlled Size) */}
          {(images.length > 0 || uploadingImg) && (
            <div
              className="p-3 rounded-xl"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--cyber-border)' }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: 'var(--cyber-cyan)' }}>
                  ATTACHED CHARTS ({images.length}) — CLICK TO ZOOM
                </span>
                {uploadingImg && (
                  <span className="text-[10px] font-mono flex items-center gap-1" style={{ color: 'var(--cyber-cyan)' }}>
                    <Loader2 size={11} className="animate-spin" /> Processing image...
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {images.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative w-24 h-18 rounded-xl overflow-hidden group border shrink-0"
                    style={{ borderColor: 'var(--cyber-border)', background: '#05070D' }}
                  >
                    <img
                      src={url}
                      alt={`Chart ${idx + 1}`}
                      onClick={() => onZoomImage(url)}
                      className="w-full h-full object-cover cursor-pointer transition-transform group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center bg-black/75 text-white opacity-90 hover:bg-red-600 transition-colors cursor-pointer"
                      title="Remove image"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tags + Color Accent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--fg-3)' }}>
                Tags
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Add tag + Enter"
                  className="form-input text-xs !py-1.5"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3 rounded-xl text-xs font-mono font-bold cursor-pointer"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--cyber-cyan)' }}
                >
                  Add
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md"
                      style={{ background: 'var(--cyber-cyan-dim)', color: 'var(--cyber-cyan)' }}
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                        className="cursor-pointer hover:opacity-75"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--fg-3)' }}>
                HUD Accent
              </label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    title={c.label}
                    className="w-7 h-7 rounded-lg flex items-center justify-center transition-transform cursor-pointer"
                    style={{
                      background: c.glow,
                      border: `2px solid ${color === c.id ? c.dot : 'transparent'}`,
                      transform: color === c.id ? 'scale(1.1)' : 'scale(1)',
                    }}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.dot }} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving || uploadingImg} className="btn-cyber">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{saving ? 'SAVING...' : note ? 'UPDATE NOTE' : 'SAVE NOTE'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteConfirmModal({
  note,
  onCancel,
  onConfirm,
}: {
  note: Note;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [deleting, setDeleting] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl p-6"
        style={{
          background: 'var(--surface-solid)',
          border: '1px solid rgba(255, 59, 92, 0.35)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
        }}
      >
        <h3 className="text-base font-bold mb-2" style={{ color: 'var(--fg)' }}>
          Delete Note?
        </h3>
        <p className="text-xs mb-5" style={{ color: 'var(--fg-2)' }}>
          Are you sure you want to delete <strong style={{ color: 'var(--fg)' }}>{note.title}</strong>? This cannot be undone.
        </p>
        <div className="flex justify-end gap-2.5">
          <button onClick={onCancel} className="btn-secondary text-xs">
            Cancel
          </button>
          <button
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              await onConfirm();
              setDeleting(false);
            }}
            className="btn-danger text-xs"
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Main Notes Page ───────────────────────────────────────────────────────────

export default function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [editNote, setEditNote] = useState<Note | 'new' | null>(null);
  const [deleteNote, setDeleteNote] = useState<Note | null>(null);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  const fetchNotes = useCallback(async () => {
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await fetch(`/api/notes${q}`);
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes || []);
      }
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchNotes, 220);
    return () => clearTimeout(t);
  }, [fetchNotes]);

  const handleSave = async (payload: {
    id?: string;
    title: string;
    content: string;
    color: string;
    pinned: boolean;
    tags: string[];
  }) => {
    const method = payload.id ? 'PUT' : 'POST';
    const res = await fetch('/api/notes', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save note');
    }
    await fetchNotes();
  };

  const handleDelete = async () => {
    if (!deleteNote) return;
    await fetch('/api/notes', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: deleteNote.id }),
    });
    setDeleteNote(null);
    await fetchNotes();
  };

  const handleTogglePin = async (note: Note) => {
    await fetch('/api/notes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: note.id,
        title: note.title,
        content: note.content,
        color: note.color,
        pinned: !note.pinned,
        tags: note.tags,
      }),
    });
    await fetchNotes();
  };

  // Extract unique tags for quick filter pills
  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags?.forEach((t) => set.add(t)));
    return Array.from(set).slice(0, 8);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (activeFilter === 'ALL') return true;
      if (activeFilter === 'PINNED') return n.pinned;
      if (activeFilter === 'WITH_IMAGES') return parseNoteContent(n.content).images.length > 0;
      return n.tags?.includes(activeFilter);
    });
  }, [notes, activeFilter]);

  const pinnedNotes = filteredNotes.filter((n) => n.pinned);
  const regularNotes = filteredNotes.filter((n) => !n.pinned);
  const withImagesCount = useMemo(
    () => notes.filter((n) => parseNoteContent(n.content).images.length > 0).length,
    [notes]
  );

  return (
    <PageTransition>
      <div className="space-y-5">
        {/* ── Cyberpunk HUD Header ───────────────────────────────────────── */}
        <div className="cyber-card-glow hud-corners cyber-scan-line !p-4 sm:!p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: 'var(--cyber-cyan-dim)',
                  border: '1px solid rgba(0, 240, 255, 0.35)',
                  boxShadow: '0 0 20px var(--cyber-cyan-dim)',
                }}
              >
                <StickyNote size={20} style={{ color: 'var(--cyber-cyan)' }} />
              </div>
              <div>
                <h1 className="text-lg sm:text-2xl font-black tracking-tight gradient-text-cyber">
                  INTEL NOTES VAULT
                </h1>
                <p className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--fg-3)' }}>
                  {notes.length} NOTES · {notes.filter((n) => n.pinned).length} PINNED · {withImagesCount} WITH CHARTS
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex items-center sm:w-64">
                <Search
                  size={14}
                  className="absolute left-3.5 pointer-events-none"
                  style={{ color: 'var(--cyber-cyan)' }}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search notes..."
                  className="form-input text-xs font-mono"
                  style={{ paddingLeft: '2.4rem' }}
                  id="notes-search-input"
                />
              </div>
              <button
                onClick={() => setEditNote('new')}
                className="btn-cyber justify-center"
                id="add-note-btn"
              >
                <Plus size={15} />
                <span>Add Note</span>
              </button>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-3.5" style={{ borderTop: '1px solid var(--cyber-border)' }}>
            {[
              { id: 'ALL', label: `All (${notes.length})` },
              { id: 'PINNED', label: `Pinned (${notes.filter((n) => n.pinned).length})` },
              { id: 'WITH_IMAGES', label: `With Charts (${withImagesCount})` },
            ].map((pill) => {
              const active = activeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => setActiveFilter(pill.id)}
                  className="px-3 py-1 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer"
                  style={{
                    background: active ? 'var(--cyber-cyan-dim)' : 'var(--surface-2)',
                    color: active ? 'var(--cyber-cyan)' : 'var(--fg-2)',
                    border: `1px solid ${active ? 'rgba(0, 240, 255, 0.4)' : 'var(--border)'}`,
                  }}
                >
                  {pill.label}
                </button>
              );
            })}

            {allTags.map((tag) => {
              const active = activeFilter === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setActiveFilter(active ? 'ALL' : tag)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all cursor-pointer"
                  style={{
                    background: active ? 'var(--cyber-magenta-dim)' : 'var(--surface-2)',
                    color: active ? 'var(--cyber-magenta)' : 'var(--fg-3)',
                    border: `1px solid ${active ? 'rgba(224, 64, 251, 0.4)' : 'var(--border)'}`,
                  }}
                >
                  <Tag size={10} />
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Loading Skeleton ───────────────────────────────────────────── */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="cyber-card h-48 animate-shimmer" />
            ))}
          </div>
        )}

        {/* ── Empty State ────────────────────────────────────────────────── */}
        {!loading && filteredNotes.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="cyber-card flex flex-col items-center justify-center py-16 gap-3 text-center"
          >
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ background: 'var(--cyber-cyan-dim)', border: '1px solid var(--cyber-border)' }}
            >
              <Sparkles size={24} style={{ color: 'var(--cyber-cyan)' }} />
            </div>
            <p className="font-bold text-sm" style={{ color: 'var(--fg)' }}>
              {search || activeFilter !== 'ALL' ? 'No matching notes found' : 'No notes yet'}
            </p>
            <p className="text-xs font-mono" style={{ color: 'var(--fg-3)' }}>
              Create your first note — you can paste chart screenshots directly with Ctrl+V!
            </p>
            <button onClick={() => setEditNote('new')} className="btn-cyber mt-2" id="empty-add-note-btn">
              <Plus size={14} /> Create Note
            </button>
          </motion.div>
        )}

        {/* ── Pinned Section ─────────────────────────────────────────────── */}
        {!loading && pinnedNotes.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Pin size={13} style={{ color: 'var(--cyber-cyan)' }} />
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest neon-text-cyan">
                Pinned Intel
              </span>
              <div className="flex-1 hud-divider" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              <AnimatePresence>
                {pinnedNotes.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    onClick={() => setEditNote(note)}
                    onDelete={() => setDeleteNote(note)}
                    onTogglePin={() => handleTogglePin(note)}
                    onZoomImage={(url) => setZoomedImg(url)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </section>
        )}

        {/* ── All / Other Notes Section ──────────────────────────────────── */}
        {!loading && regularNotes.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Layers size={13} style={{ color: 'var(--fg-3)' }} />
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--fg-3)' }}>
                {pinnedNotes.length > 0 ? 'Other Notes' : 'All Notes'}
              </span>
              <div className="flex-1 hud-divider" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              <AnimatePresence>
                {regularNotes.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    onClick={() => setEditNote(note)}
                    onDelete={() => setDeleteNote(note)}
                    onTogglePin={() => handleTogglePin(note)}
                    onZoomImage={(url) => setZoomedImg(url)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </section>
        )}
      </div>

      {/* ── Modals ──────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {editNote !== null && (
          <NoteModal
            key="note-modal"
            note={editNote === 'new' ? null : editNote}
            onClose={() => setEditNote(null)}
            onSave={handleSave}
            onZoomImage={(url) => setZoomedImg(url)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteNote && (
          <DeleteConfirmModal
            key="delete-modal"
            note={deleteNote}
            onCancel={() => setDeleteNote(null)}
            onConfirm={handleDelete}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {zoomedImg && <ImageLightbox src={zoomedImg} onClose={() => setZoomedImg(null)} />}
      </AnimatePresence>
    </PageTransition>
  );
}
