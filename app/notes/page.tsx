'use client';

// =============================================================================
// Notes Page — Cyberpunk HUD Intel Vault (Large Inline Rich Document Editor)
// Features: Large readable editor modal, inline Ctrl+V image paste at exact
// cursor line, drag & drop / file upload, compact inline images + zoom Lightbox,
// trading templates, quick-insert toolbar, tag filters, pin, export .md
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
  Undo2,
  Redo2,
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

// ── Content / Inline Image Parsers (zero DB migration needed) ─────────────────

const LEGACY_IMAGE_MARKER_REGEX = /\n*<!--tcc_images:(\[[\s\S]*?\])-->\s*$/;
const INLINE_MD_IMAGE_REGEX = /!\[[^\]]*\]\(([^)]+)\)/g;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInlineImgHtml(url: string): string {
  const safeUrl = escapeHtml(url);
  return `<span class="tcc-inline-img-wrap" contenteditable="false" data-img-url="${safeUrl}"><img src="${safeUrl}" alt="Chart" /><button type="button" class="tcc-inline-img-del" title="Remove image">×</button></span>`;
}

/**
 * Parses stored note.content (supports both inline `![chart](url)` and legacy
 * `<!--tcc_images:[...]-->`) into clean card preview text + image list.
 */
function parseNoteSummary(raw: string): { text: string; images: string[] } {
  if (!raw) return { text: '', images: [] };

  let working = raw;
  const images: string[] = [];

  // Extract inline markdown images
  working = working.replace(INLINE_MD_IMAGE_REGEX, (_, url: string) => {
    if (url) images.push(url);
    return '';
  });

  // Extract legacy footer images if any
  const legacyMatch = working.match(LEGACY_IMAGE_MARKER_REGEX);
  if (legacyMatch) {
    try {
      const parsed = JSON.parse(legacyMatch[1]);
      if (Array.isArray(parsed)) {
        for (const u of parsed) {
          if (typeof u === 'string' && !images.includes(u)) images.push(u);
        }
      }
    } catch {
      /* ignore */
    }
    working = working.replace(LEGACY_IMAGE_MARKER_REGEX, '');
  }

  return {
    text: working.replace(/\n{3,}/g, '\n\n').trim(),
    images,
  };
}

/**
 * Converts stored note.content into HTML for the contentEditable inline editor.
 */
function contentToEditorHtml(raw: string): string {
  if (!raw) return '';

  let working = raw;
  const legacyImages: string[] = [];

  const legacyMatch = working.match(LEGACY_IMAGE_MARKER_REGEX);
  if (legacyMatch) {
    try {
      const parsed = JSON.parse(legacyMatch[1]);
      if (Array.isArray(parsed)) {
        parsed.forEach((u) => typeof u === 'string' && legacyImages.push(u));
      }
    } catch {
      /* ignore */
    }
    working = working.replace(LEGACY_IMAGE_MARKER_REGEX, '').trimEnd();
  }

  // Split by inline markdown image tokens while preserving text
  const parts: string[] = [];
  let lastIndex = 0;
  const regex = new RegExp(INLINE_MD_IMAGE_REGEX.source, 'g');
  let m: RegExpExecArray | null;

  while ((m = regex.exec(working)) !== null) {
    if (m.index > lastIndex) {
      parts.push(escapeHtml(working.slice(lastIndex, m.index)).replace(/\n/g, '<br>'));
    }
    parts.push(buildInlineImgHtml(m[1]));
    lastIndex = m.index + m[0].length;
  }

  if (lastIndex < working.length) {
    parts.push(escapeHtml(working.slice(lastIndex)).replace(/\n/g, '<br>'));
  }

  for (const url of legacyImages) {
    parts.push('<br>', buildInlineImgHtml(url));
  }

  return parts.join('');
}

/**
 * Walks the contentEditable DOM and serializes text + inline images to Markdown.
 */
function serializeEditorToMarkdown(root: HTMLElement): { markdown: string; plainText: string; imageCount: number } {
  let out = '';
  let plain = '';
  let imageCount = 0;

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent || '';
      out += txt;
      plain += txt;
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;

    if (el.classList.contains('tcc-inline-img-wrap')) {
      const url = el.getAttribute('data-img-url') || el.querySelector('img')?.getAttribute('src') || '';
      if (url) {
        imageCount++;
        const needsLeadingNewline = out.length > 0 && !out.endsWith('\n');
        out += `${needsLeadingNewline ? '\n' : ''}![chart](${url})\n`;
      }
      return;
    }

    if (el.tagName === 'BR') {
      out += '\n';
      plain += '\n';
      return;
    }

    const isBlock = ['DIV', 'P', 'LI'].includes(el.tagName);
    if (isBlock && out.length > 0 && !out.endsWith('\n')) {
      out += '\n';
      plain += '\n';
    }

    el.childNodes.forEach(walk);

    if (isBlock && !out.endsWith('\n')) {
      out += '\n';
      plain += '\n';
    }
  };

  root.childNodes.forEach(walk);

  return {
    markdown: out.replace(/\n{3,}/g, '\n\n').trim(),
    plainText: plain.trim(),
    imageCount,
  };
}

// ── Image Upload + Bulletproof Compression Fallback ───────────────────────────

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageToDataUrl(blob: Blob, maxWidth = 1100, quality = 0.78): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas context unavailable'));
          ctx.drawImage(img, 0, 0, w, h);
          const webp = canvas.toDataURL('image/webp', quality);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = objectUrl;
    });
    return dataUrl;
  } catch {
    return fileToDataUrl(blob);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadNoteImage(file: File): Promise<string> {
  // Read bytes first so clipboard/drag-drop handles never expire across awaits
  const bytes = await file.arrayBuffer();
  const mime = file.type && file.type.startsWith('image/') ? file.type : 'image/png';
  const safeFile = new File([bytes], file.name || `chart-${Date.now()}.png`, { type: mime });

  try {
    const formData = new FormData();
    formData.append('file', safeFile);
    const res = await fetch('/api/screenshots', { method: 'POST', body: formData });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) return data.url;
    }
  } catch {
    // Fallback below
  }
  return compressImageToDataUrl(safeFile);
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
  const { text, images } = useMemo(() => parseNoteSummary(note.content), [note.content]);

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

        {/* Compact Image Thumbnails */}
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
              {images.length} CHART{images.length > 1 ? 'S' : ''}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Large Inline Rich Note Editor Modal ───────────────────────────────────────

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
  const [title, setTitle] = useState(note?.title || '');
  const [color, setColor] = useState(note?.color || 'default');
  const [pinned, setPinned] = useState(note?.pinned || false);
  const [tags, setTags] = useState<string[]>(note?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ words: 0, chars: 0, images: 0 });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const draftKey = `tcc_note_draft_${note?.id || 'new'}`;
  const initialContentRef = useRef<string>(note?.content || '');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);

  // Undo / Redo history stack for text + inline images
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const inputTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(historyIdxRef.current >= 0 && historyIdxRef.current < historyRef.current.length - 1);
  }, []);

  const pushHistory = useCallback(() => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const stack = historyRef.current;
    const idx = historyIdxRef.current;
    if (idx >= 0 && stack[idx] === html) return;

    const next = stack.slice(0, idx + 1);
    next.push(html);
    if (next.length > 80) next.shift();
    historyRef.current = next;
    historyIdxRef.current = next.length - 1;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const updateStats = useCallback(() => {
    if (!editorRef.current) return;
    const { plainText, imageCount } = serializeEditorToMarkdown(editorRef.current);
    const words = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
    setStats({ words, chars: plainText.length, images: imageCount });

    const { markdown } = serializeEditorToMarkdown(editorRef.current);
    const dirty = markdown !== initialContentRef.current.trim();
    if (dirty) setIsDirty(true);
    try {
      localStorage.setItem(draftKey, JSON.stringify({ title, markdown, color, pinned, tags, ts: Date.now() }));
    } catch {
      /* ignore quota */
    }
  }, [color, draftKey, pinned, tags, title]);

  const handleUndo = useCallback(() => {
    if (!editorRef.current || historyIdxRef.current <= 0) return;
    if (inputTimerRef.current) {
      clearTimeout(inputTimerRef.current);
      inputTimerRef.current = null;
    }
    historyIdxRef.current -= 1;
    editorRef.current.innerHTML = historyRef.current[historyIdxRef.current] ?? '';
    editorRef.current.focus();
    const range = document.createRange();
    range.selectNodeContents(editorRef.current);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    savedRangeRef.current = range.cloneRange();
    updateStats();
    syncHistoryFlags();
  }, [syncHistoryFlags, updateStats]);

  const handleRedo = useCallback(() => {
    if (!editorRef.current || historyIdxRef.current >= historyRef.current.length - 1) return;
    if (inputTimerRef.current) {
      clearTimeout(inputTimerRef.current);
      inputTimerRef.current = null;
    }
    historyIdxRef.current += 1;
    editorRef.current.innerHTML = historyRef.current[historyIdxRef.current] ?? '';
    editorRef.current.focus();
    const range = document.createRange();
    range.selectNodeContents(editorRef.current);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    savedRangeRef.current = range.cloneRange();
    updateStats();
    syncHistoryFlags();
  }, [syncHistoryFlags, updateStats]);

  // Initialize editor HTML once on mount
  useEffect(() => {
    if (!editorRef.current) return;
    const initialHtml = contentToEditorHtml(note?.content || '');
    editorRef.current.innerHTML = initialHtml;
    historyRef.current = [initialHtml];
    historyIdxRef.current = 0;
    syncHistoryFlags();
    updateStats();
  }, [note, syncHistoryFlags, updateStats]);

  // Track cursor selection inside editor so toolbar/async uploads insert at exact line
  const saveSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const insertNodeAtCursor = (node: Node) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const sel = window.getSelection();
    let range = savedRangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    // Capture anchor BEFORE insertNode because DocumentFragment empties itself on insertNode
    const anchor = node instanceof DocumentFragment ? node.lastChild : node;

    range.deleteContents();
    range.insertNode(node);

    // Place cursor right after inserted node
    if (anchor && editor.contains(anchor)) {
      const afterRange = document.createRange();
      afterRange.setStartAfter(anchor);
      afterRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(afterRange);
      savedRangeRef.current = afterRange.cloneRange();
    }
    updateStats();
    pushHistory();
  };

  const insertInlineImage = (url: string) => {
    const wrap = document.createElement('span');
    wrap.className = 'tcc-inline-img-wrap';
    wrap.contentEditable = 'false';
    wrap.setAttribute('data-img-url', url);

    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Chart';

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'tcc-inline-img-del';
    del.title = 'Remove image';
    del.textContent = '×';

    wrap.appendChild(img);
    wrap.appendChild(del);

    const frag = document.createDocumentFragment();
    frag.appendChild(wrap);
    frag.appendChild(document.createTextNode(' '));
    insertNodeAtCursor(frag);
  };

  const handleImageFiles = async (files: FileList | File[]) => {
    const valid = Array.from(files).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name));
    if (valid.length === 0) return;

    saveSelection();
    setUploadingImg(true);
    setError('');
    try {
      // Snapshot all files synchronously before any async network calls
      const buffered = await Promise.all(
        valid.slice(0, 6).map(async (f) => {
          const buf = await f.arrayBuffer();
          return new File([buf], f.name || `chart-${Date.now()}.png`, { type: f.type || 'image/png' });
        })
      );
      for (const file of buffered) {
        const url = await uploadNoteImage(file);
        insertInlineImage(url);
      }
    } catch (err) {
      setError(err instanceof Error ? `Image error: ${err.message}` : 'Could not process one or more images.');
    } finally {
      setUploadingImg(false);
    }
  };

  // Direct Ctrl+V Clipboard Image Paste right at cursor line
  const handlePaste = async (e: React.ClipboardEvent) => {
    const dt = e.clipboardData;
    if (!dt) return;

    const imageFiles: File[] = [];
    if (dt.items) {
      for (let i = 0; i < dt.items.length; i++) {
        const item = dt.items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
    }
    if (imageFiles.length === 0 && dt.files && dt.files.length > 0) {
      for (let i = 0; i < dt.files.length; i++) {
        if (dt.files[i].type.startsWith('image/')) {
          imageFiles.push(dt.files[i]);
        }
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleImageFiles(imageFiles);
      return;
    }

    // Check if clipboard HTML has an <img> tag (e.g., copied image from a web page)
    const html = dt.getData('text/html');
    if (html) {
      const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (imgMatch && imgMatch[1]) {
        e.preventDefault();
        saveSelection();
        insertInlineImage(imgMatch[1]);
        return;
      }
    }

    // Plain text paste so external formatting doesn't pollute HUD theme
    if (e.target === editorRef.current || editorRef.current?.contains(e.target as Node)) {
      const text = dt.getData('text/plain');
      if (text) {
        e.preventDefault();
        insertNodeAtCursor(document.createTextNode(text));
      }
    }
  };

  const handleEditorInput = () => {
    updateStats();
    if (inputTimerRef.current) clearTimeout(inputTimerRef.current);
    inputTimerRef.current = setTimeout(() => {
      pushHistory();
    }, 350);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
    }
  };

  // Handle clicks inside editor (zoom image or delete image)
  const handleEditorClick = (e: React.MouseEvent) => {
    saveSelection();
    const target = e.target as HTMLElement;
    if (target.classList.contains('tcc-inline-img-del')) {
      e.preventDefault();
      e.stopPropagation();
      target.closest('.tcc-inline-img-wrap')?.remove();
      updateStats();
      pushHistory();
      return;
    }
    if (target.tagName === 'IMG' && target.closest('.tcc-inline-img-wrap')) {
      const src = (target as HTMLImageElement).src;
      if (src) onZoomImage(src);
    }
  };

  const insertSnippet = (snippet: string) => {
    insertNodeAtCursor(document.createTextNode(snippet));
  };

  const applyTemplate = (tpl: (typeof NOTE_TEMPLATES)[number]) => {
    if (!title.trim()) setTitle(tpl.title);
    if (editorRef.current) {
      const hasContent = editorRef.current.innerText.trim().length > 0;
      const textToInsert = hasContent ? `\n\n${tpl.body}` : tpl.body;
      editorRef.current.focus();
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      savedRangeRef.current = range;
      insertNodeAtCursor(document.createTextNode(textToInsert));
    }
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
    if (!editorRef.current) return;
    const { plainText } = serializeEditorToMarkdown(editorRef.current);
    navigator.clipboard.writeText(`${title}\n\n${plainText}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportMd = () => {
    if (!editorRef.current) return;
    const { markdown } = serializeEditorToMarkdown(editorRef.current);
    const md = `# ${title || 'Untitled Note'}\n\nTags: ${tags.map((t) => `#${t}`).join(' ')}\n\n${markdown}`;
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'trading-note').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAttemptClose = () => {
    const currentMd = editorRef.current ? serializeEditorToMarkdown(editorRef.current).markdown : '';
    const hasUnsaved =
      isDirty ||
      title !== (note?.title || '') ||
      currentMd !== (note?.content || '').trim() ||
      color !== (note?.color || 'default') ||
      pinned !== (note?.pinned || false) ||
      JSON.stringify(tags) !== JSON.stringify(note?.tags || []);

    if (hasUnsaved) {
      setConfirmDiscard(true);
    } else {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      onClose();
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!editorRef.current) return;
    const { markdown, imageCount } = serializeEditorToMarkdown(editorRef.current);

    if (!title.trim() || (!markdown && imageCount === 0)) {
      setError('Title and note content (or at least 1 image) are required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        id: note?.id,
        title: title.trim(),
        content: markdown,
        color,
        pinned,
        tags,
      });
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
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
        className="w-[96vw] max-w-5xl h-[90vh] flex flex-col rounded-2xl p-4 sm:p-6 relative overflow-hidden"
        style={{
          background: 'var(--surface-solid)',
          border: `1px solid ${isDragging ? 'var(--cyber-cyan)' : 'var(--cyber-border)'}`,
          boxShadow: '0 24px 70px rgba(0,0,0,0.75), 0 0 36px var(--cyber-cyan-dim)',
        }}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between gap-3 pb-3 mb-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--cyber-cyan-dim)', color: 'var(--cyber-cyan)' }}
            >
              <FileText size={17} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-wide uppercase gradient-text-cyber">
                {note ? 'EDIT INTEL DOCUMENT' : 'NEW INTEL DOCUMENT'}
              </h2>
              <p className="text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                PASTE (CTRL+V) CHARTS DIRECTLY ON ANY LINE · CLICK IMAGE TO ZOOM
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
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: 'var(--fg-2)' }}
              title="Export as Markdown (.md)"
            >
              <Download size={15} />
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
              {pinned ? <PinOff size={15} /> : <Pin size={15} />}
            </button>
            <button
              type="button"
              onClick={handleAttemptClose}
              className="p-2 rounded-lg transition-colors cursor-pointer"
              style={{ background: 'var(--surface-2)', color: 'var(--fg-3)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Unsaved Changes Confirmation Banner */}
        <AnimatePresence>
          {confirmDiscard && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-3 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 shrink-0"
              style={{
                background: 'var(--gold-dim)',
                border: '1px solid var(--gold-border)',
              }}
            >
              <span className="text-xs font-mono font-bold" style={{ color: 'var(--gold)' }}>
                You have unsaved changes. Save before closing?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="px-3 py-1 rounded-lg text-xs font-mono font-semibold cursor-pointer"
                  style={{ background: 'var(--surface-2)', color: 'var(--fg)' }}
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem(draftKey);
                    } catch {
                      /* ignore */
                    }
                    onClose();
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-mono font-semibold cursor-pointer"
                  style={{ background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid rgba(255,59,92,0.3)' }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit()}
                  disabled={saving}
                  className="btn-cyber !py-1 !px-3 !text-[11px]"
                >
                  {saving ? 'Saving...' : 'Save & Close'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-3">
          {error && (
            <div
              className="p-2.5 rounded-xl text-xs font-mono shrink-0"
              style={{ background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid rgba(255,59,92,0.3)' }}
            >
              {error}
            </div>
          )}

          {/* Title + Templates */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 shrink-0">
            <div className="lg:col-span-7">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Document title (e.g. XAU/USD London Sweep Setup)"
                className="form-input font-bold text-base"
                required
                autoFocus
              />
            </div>
            <div className="lg:col-span-5 flex flex-wrap items-center lg:justify-end gap-1.5">
              {NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold transition-all cursor-pointer"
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
          </div>

          {/* Quick-Insert Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl shrink-0"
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
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertSnippet(btn.val)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold transition-colors cursor-pointer hover:opacity-80"
                  style={{ background: 'var(--surface-solid)', color: 'var(--fg-2)', border: '1px solid var(--border)' }}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {uploadingImg && (
                <span className="text-[11px] font-mono flex items-center gap-1" style={{ color: 'var(--cyber-cyan)' }}>
                  <Loader2 size={12} className="animate-spin" /> Inserting...
                </span>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleUndo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: 'var(--surface-solid)', color: 'var(--fg-2)', border: '1px solid var(--border)' }}
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleRedo}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                className="p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ background: 'var(--surface-solid)', color: 'var(--fg-2)', border: '1px solid var(--border)' }}
              >
                <Redo2 size={13} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingImg}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer"
                style={{
                  background: 'var(--cyber-cyan-dim)',
                  color: 'var(--cyber-cyan)',
                  border: '1px solid rgba(0, 240, 255, 0.35)',
                }}
              >
                <ImagePlus size={13} />
                Insert Image at Cursor
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    handleImageFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          </div>

          {/* Spacious Inline Rich Editor Area */}
          <div className="flex-1 min-h-0 flex flex-col">
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              onInput={handleEditorInput}
              onKeyDown={handleEditorKeyDown}
              onKeyUp={saveSelection}
              onMouseUp={saveSelection}
              onClick={handleEditorClick}
              data-placeholder="Start writing your trading analysis... Put your cursor on any line and press Ctrl+V to paste a chart image right there!"
              className="tcc-inline-editor flex-1 overflow-y-auto p-4 sm:p-5 rounded-xl"
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--cyber-border)',
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[10px] font-mono shrink-0" style={{ color: 'var(--fg-3)' }}>
              <span className="flex items-center gap-1.5">
                <ClipboardPaste size={11} style={{ color: 'var(--cyber-cyan)' }} />
                Images insert inline at your cursor · Hover an image to remove · Click to zoom
              </span>
              <span>
                {stats.words} words · {stats.chars} chars · {stats.images} inline chart{stats.images !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {/* Bottom Bar: Tags + HUD Accent + Save */}
          <div
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 shrink-0"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <div className="flex flex-wrap items-center gap-3">
              {/* Tags */}
              <div className="flex items-center gap-1.5">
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
                  placeholder="Add tag..."
                  className="form-input text-xs !py-1.5 !w-36"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--cyber-cyan)' }}
                >
                  +Tag
                </button>
              </div>

              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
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

              {/* Color Dots */}
              <div className="flex items-center gap-1.5 pl-1">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    title={c.label}
                    className="w-6 h-6 rounded-md flex items-center justify-center transition-transform cursor-pointer"
                    style={{
                      background: c.glow,
                      border: `2px solid ${color === c.id ? c.dot : 'transparent'}`,
                      transform: color === c.id ? 'scale(1.1)' : 'scale(1)',
                    }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button type="button" onClick={handleAttemptClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving || uploadingImg} className="btn-cyber">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? 'SAVING...' : note ? 'UPDATE NOTE' : 'SAVE NOTE'}</span>
              </button>
            </div>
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

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags?.forEach((t) => set.add(t)));
    return Array.from(set).slice(0, 8);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (activeFilter === 'ALL') return true;
      if (activeFilter === 'PINNED') return n.pinned;
      if (activeFilter === 'WITH_IMAGES') return parseNoteSummary(n.content).images.length > 0;
      return n.tags?.includes(activeFilter);
    });
  }, [notes, activeFilter]);

  const pinnedNotes = filteredNotes.filter((n) => n.pinned);
  const regularNotes = filteredNotes.filter((n) => !n.pinned);
  const withImagesCount = useMemo(
    () => notes.filter((n) => parseNoteSummary(n.content).images.length > 0).length,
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
              Create your first note — paste chart screenshots directly on any line with Ctrl+V!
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
