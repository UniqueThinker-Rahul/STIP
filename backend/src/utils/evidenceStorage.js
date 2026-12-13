const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const BUCKET_NAME = 'disciplinary_evidence';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.ogv': 'video/ogg',
  '.ogg': 'audio/ogg',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain'
};

const getBucket = () => {
  if (!mongoose.connection || !mongoose.connection.db) {
    throw new Error('MongoDB connection is not ready for GridFS operations.');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME
  });
};

const buildUniqueEvidenceFilename = (originalname = 'evidence', rolePrefix = '') => {
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const sanitizedName = String(originalname || 'evidence')
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9.\-]/g, '') || 'file';
  return `${rolePrefix}${uniqueSuffix}-${sanitizedName}`;
};

const resolveContentType = (filename, explicitMime) => {
  if (explicitMime && explicitMime !== 'application/octet-stream') {
    return explicitMime;
  }
  const ext = path.extname(String(filename || '')).toLowerCase();
  return MIME_BY_EXT[ext] || explicitMime || 'application/octet-stream';
};

const uploadBufferToGridFS = (file, rolePrefix = '', extraMetadata = {}) => {
  return new Promise((resolve, reject) => {
    try {
      const bucket = getBucket();
      const filename = buildUniqueEvidenceFilename(file.originalname, rolePrefix);
      const contentType = resolveContentType(filename, file.mimetype);

      const uploadStream = bucket.openUploadStream(filename, {
        contentType,
        metadata: {
          originalname: file.originalname,
          contentType,
          size: file.size || file.buffer?.length || 0,
          rolePrefix,
          ...extraMetadata
        }
      });

      uploadStream.on('error', reject);
      uploadStream.on('finish', () => resolve(filename));
      uploadStream.end(file.buffer);
    } catch (err) {
      reject(err);
    }
  });
};

const saveUploadedEvidenceToDB = async (files = [], rolePrefix = '', extraMetadata = {}) => {
  if (!Array.isArray(files) || files.length === 0) return [];
  const savedFilenames = [];
  for (const file of files) {
    if (!file || !file.buffer) continue;
    const filename = await uploadBufferToGridFS(file, rolePrefix, extraMetadata);
    savedFilenames.push(filename);
  }
  return savedFilenames;
};

const findEvidenceFileInGridFS = async (filename) => {
  const bucket = getBucket();
  const docs = await bucket.find({ filename }).sort({ uploadDate: -1 }).limit(1).toArray();
  return docs[0] || null;
};

const streamEvidenceFromGridFS = (req, res, fileDoc) => {
  const bucket = getBucket();
  const fileSize = Number(fileDoc.length || 0);
  const contentType = resolveContentType(
    fileDoc.filename,
    fileDoc.contentType || fileDoc.metadata?.contentType
  );
  const safeName = path.basename(String(fileDoc.filename || 'evidence')).replace(/"/g, '');

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const rangeHeader = req.headers.range;
  if (rangeHeader && fileSize > 0) {
    const match = String(rangeHeader).match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const requestedEnd = match[2] ? parseInt(match[2], 10) : fileSize - 1;
      const end = Math.min(requestedEnd, fileSize - 1);

      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
        return res.end();
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', end - start + 1);

      // GridFSBucket openDownloadStream `end` option is exclusive
      const downloadStream = bucket.openDownloadStream(fileDoc._id, { start, end: end + 1 });
      downloadStream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
      });
      return downloadStream.pipe(res);
    }
  }

  res.status(200);
  res.setHeader('Content-Length', fileSize);
  const downloadStream = bucket.openDownloadStream(fileDoc._id);
  downloadStream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
  });
  return downloadStream.pipe(res);
};

const readEvidenceBufferFromStorage = async (filename) => {
  const safeName = path.basename(String(filename || ''));
  if (!safeName || safeName.startsWith('.')) return null;

  const fileDoc = await findEvidenceFileInGridFS(safeName);
  if (fileDoc) {
    const bucket = getBucket();
    const buffer = await new Promise((resolve, reject) => {
      const chunks = [];
      const downloadStream = bucket.openDownloadStream(fileDoc._id);
      downloadStream.on('data', (chunk) => chunks.push(chunk));
      downloadStream.on('error', reject);
      downloadStream.on('end', () => resolve(Buffer.concat(chunks)));
    });
    return {
      filename: safeName,
      originalname: fileDoc.metadata?.originalname || safeName,
      buffer
    };
  }

  // Read-only fallback for legacy files uploaded before GridFS migration
  const legacyPath = path.join(__dirname, '..', 'uploads', safeName);
  if (fs.existsSync(legacyPath)) {
    const buffer = await fs.promises.readFile(legacyPath);
    return {
      filename: safeName,
      originalname: safeName,
      buffer
    };
  }

  return null;
};

const deleteEvidenceFromGridFS = async (filenames = []) => {
  const list = (Array.isArray(filenames) ? filenames : [filenames]).filter(Boolean);
  if (list.length === 0) return;
  try {
    const bucket = getBucket();
    const docs = await bucket.find({ filename: { $in: list } }).toArray();
    for (const doc of docs) {
      await bucket.delete(doc._id);
    }
  } catch (err) {
    console.warn('GridFS evidence cleanup warning:', err.message);
  }

  for (const name of list) {
    const safeName = path.basename(String(name || ''));
    if (!safeName || safeName.startsWith('.')) continue;
    const legacyPath = path.join(__dirname, '..', 'uploads', safeName);
    if (fs.existsSync(legacyPath)) {
      try {
        await fs.promises.unlink(legacyPath);
      } catch (err) {
        console.warn('Legacy evidence cleanup warning:', err.message);
      }
    }
  }
};

module.exports = {
  saveUploadedEvidenceToDB,
  findEvidenceFileInGridFS,
  streamEvidenceFromGridFS,
  readEvidenceBufferFromStorage,
  deleteEvidenceFromGridFS
};
