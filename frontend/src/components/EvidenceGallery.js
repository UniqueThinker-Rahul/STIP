'use client';

import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Download,
  ExternalLink,
  Eye,
  X,
  Paperclip
} from 'lucide-react';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv', 'ogg', 'mkv', 'avi']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'aac', 'm4a', 'flac', 'oga']);

export const getBackendOrigin = () => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
  return apiUrl.replace(/\/api(\/v\d+)?\/?$/i, '').replace(/\/$/, '');
};

export const extractFileName = (file) => {
  if (!file) return '';
  if (typeof file === 'string') return file;
  return file.filename || file.name || file.url || '';
};

export const getDisplayFileName = (file) => {
  const raw = extractFileName(file);
  if (!raw) return 'Attachment';
  const base = raw.split('/').pop() || raw;
  return base.replace(/^(?:LM-|HR-)?\d{10,}-\d+-/, '') || base;
};

export const getEvidenceUrl = (file) => {
  const raw = extractFileName(file);
  if (!raw) return '#';
  if (/^https?:\/\//i.test(raw)) return raw;

  const cleanPath = raw.replace(/^\/+/, '');
  const origin = getBackendOrigin();
  if (cleanPath.startsWith('uploads/')) {
    return `${origin}/${cleanPath.split('/').map(encodeURIComponent).join('/')}`;
  }
  return `${origin}/uploads/${encodeURIComponent(cleanPath)}`;
};

const getFileCategory = (fileName = '') => {
  const clean = fileName.split('?')[0].split('#')[0];
  const ext = clean.includes('.') ? clean.split('.').pop().toLowerCase() : '';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  return 'document';
};

export const resolveEvidenceItems = (files = [], evidenceDetails = []) => {
  const detailMap = new Map();
  if (Array.isArray(evidenceDetails)) {
    evidenceDetails.forEach((d) => {
      if (d?.filename) {
        detailMap.set(d.filename, d.uploadedByRole === 'HR_ADMIN' ? 'HR_ADMIN' : 'LINE_MANAGER');
      }
    });
  }

  const seen = new Set();
  const items = [];

  (Array.isArray(files) ? files : []).forEach((f) => {
    const rawName = extractFileName(f);
    if (!rawName || seen.has(rawName)) return;
    seen.add(rawName);
    const baseName = rawName.split('/').pop() || rawName;
    const prefixRole = baseName.startsWith('HR-')
      ? 'HR_ADMIN'
      : baseName.startsWith('LM-')
        ? 'LINE_MANAGER'
        : null;
    const explicitRole = typeof f === 'object' && f?.uploadedByRole ? f.uploadedByRole : null;
    items.push({
      file: f,
      filename: rawName,
      uploadedByRole: prefixRole || detailMap.get(rawName) || explicitRole || 'LINE_MANAGER'
    });
  });

  if (Array.isArray(evidenceDetails)) {
    evidenceDetails.forEach((d) => {
      if (!d?.filename || seen.has(d.filename)) return;
      seen.add(d.filename);
      items.push({
        file: d.filename,
        filename: d.filename,
        uploadedByRole: d.uploadedByRole === 'HR_ADMIN' ? 'HR_ADMIN' : 'LINE_MANAGER'
      });
    });
  }

  return items;
};

export function EvidenceSourceFilter({ files = [], evidenceDetails = [], value = 'ALL', onChange }) {
  const items = resolveEvidenceItems(files, evidenceDetails);
  const lmCount = items.filter((i) => i.uploadedByRole === 'LINE_MANAGER').length;
  const hrCount = items.filter((i) => i.uploadedByRole === 'HR_ADMIN').length;

  return (
    <select
      aria-label="Filter evidence by submitter"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      className="border border-[#D5CEBF] bg-[#FAF8F4] hover:border-[#0D2B55] text-[#0D2B55] rounded-lg px-2.5 py-1 text-[11px] font-semibold outline-none focus:border-[#0D2B55] cursor-pointer transition-colors"
    >
      <option value="ALL">All Evidence ({items.length})</option>
      <option value="LINE_MANAGER">Line Manager ({lmCount})</option>
      <option value="HR_ADMIN">HR Admin ({hrCount})</option>
    </select>
  );
}

export default function EvidenceGallery({
  files = [],
  evidenceDetails = [],
  sourceFilter = 'ALL',
  emptyText = 'No documents or images uploaded.'
}) {
  const [previewImage, setPreviewImage] = useState(null);
  const [downloadingIdx, setDownloadingIdx] = useState(null);

  const allItems = resolveEvidenceItems(files, evidenceDetails);
  const filteredItems = sourceFilter === 'ALL'
    ? allItems
    : allItems.filter((item) => item.uploadedByRole === sourceFilter);

  if (filteredItems.length === 0) {
    const emptyMsg =
      allItems.length > 0 && sourceFilter === 'LINE_MANAGER'
        ? 'No evidence submitted by Line Manager.'
        : allItems.length > 0 && sourceFilter === 'HR_ADMIN'
          ? 'No evidence submitted by HR Admin.'
          : emptyText;
    return <span className="text-slate-500 italic text-xs">{emptyMsg}</span>;
  }

  const handleDownload = async (file, idx) => {
    const url = getEvidenceUrl(file);
    const displayName = getDisplayFileName(file);
    if (!url || url === '#') return;

    try {
      setDownloadingIdx(idx);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = displayName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingIdx(null);
    }
  };

  return (
    <>
      <div className="space-y-3">
        {filteredItems.map((item, idx) => {
          const { file, filename, uploadedByRole } = item;
          const url = getEvidenceUrl(file);
          const displayName = getDisplayFileName(file);
          const category = getFileCategory(displayName || filename);
          const isHr = uploadedByRole === 'HR_ADMIN';

          return (
            <div
              key={`${filename}-${idx}`}
              className="rounded-lg border border-[#E2DDD4] bg-[#FAF8F4] overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-b border-[#E2DDD4]">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {category === 'image' && <ImageIcon size={15} className="text-blue-600 shrink-0" />}
                  {category === 'video' && <Film size={15} className="text-purple-600 shrink-0" />}
                  {category === 'audio' && <Music size={15} className="text-amber-600 shrink-0" />}
                  {category === 'document' && <FileText size={15} className="text-[#0D2B55] shrink-0" />}
                  <span className="text-xs font-medium text-slate-800 truncate" title={displayName}>
                    {displayName}
                  </span>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isHr
                        ? 'bg-amber-50 text-[#92400E] border-amber-200'
                        : 'bg-blue-50 text-[#0D2B55] border-blue-200'
                    }`}
                  >
                    {isHr ? 'HR Admin' : 'Line Manager'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {category === 'image' && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ url, name: displayName })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2DDD4] bg-[#FAF8F4] hover:bg-[#F0ECE1] text-[#0D2B55] text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Eye size={12} /> View
                    </button>
                  )}
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2DDD4] bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition-colors"
                  >
                    <ExternalLink size={12} /> Open
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDownload(file, idx)}
                    disabled={downloadingIdx === idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <Download size={12} />
                    {downloadingIdx === idx ? 'Saving...' : 'Download'}
                  </button>
                </div>
              </div>

              {category === 'image' && (
                <div className="p-2.5 flex justify-center bg-[#FAF8F4]">
                  <img
                    src={url}
                    alt={displayName}
                    onClick={() => setPreviewImage({ url, name: displayName })}
                    className="max-h-56 w-auto rounded border border-[#E2DDD4] object-contain cursor-pointer hover:opacity-95 transition-opacity bg-white"
                  />
                </div>
              )}

              {category === 'video' && (
                <div className="p-2.5 bg-black/95 flex justify-center">
                  <video
                    controls
                    preload="metadata"
                    src={url}
                    className="w-full max-h-64 rounded"
                  >
                    Your browser does not support embedded video playback.
                  </video>
                </div>
              )}

              {category === 'audio' && (
                <div className="p-2.5 bg-[#FAF8F4]">
                  <audio controls preload="metadata" src={url} className="w-full h-9">
                    Your browser does not support audio playback.
                  </audio>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {previewImage && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-[#0D2B55] text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-semibold truncate">
                <Paperclip size={14} />
                <span className="truncate">{previewImage.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1 rounded-full hover:bg-white/15 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-3 bg-slate-900 flex items-center justify-center overflow-auto">
              <img
                src={previewImage.url}
                alt={previewImage.name}
                className="max-w-full max-h-[78vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
