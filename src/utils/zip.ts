export interface ZipFileEntry {
  path: string;
  data: Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function normalizeZipPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
}

/**
 * Builds an uncompressed (Store-mode, method 0) PKZIP archive entirely in memory
 * with zero external dependencies. Ideal for already-compressed image assets (WebP/JPEG/PNG).
 */
export function createStoreZip(entries: ZipFileEntry[]): Blob {
  const encoder = new TextEncoder();

  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(normalizeZipPath(entry.path));
    const checksum = crc32(entry.data);
    return {
      nameBytes,
      data: entry.data,
      crc: checksum,
      offset: 0,
    };
  });

  let localTotalSize = 0;
  let centralTotalSize = 0;
  for (const item of prepared) {
    localTotalSize += 30 + item.nameBytes.length + item.data.length;
    centralTotalSize += 46 + item.nameBytes.length;
  }
  const eocdSize = 22;
  const totalSize = localTotalSize + centralTotalSize + eocdSize;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let offset = 0;

  // 1. Local File Headers + Payloads
  for (const item of prepared) {
    item.offset = offset;
    view.setUint32(offset, 0x04034b50, true); // Local file header signature
    view.setUint16(offset + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(offset + 6, 0x0800, true); // General purpose bit flag (UTF-8 filenames)
    view.setUint16(offset + 8, 0, true); // Compression method: 0 = Store
    view.setUint16(offset + 10, 0, true); // Last mod file time
    view.setUint16(offset + 12, 0x0021, true); // Last mod file date (1980-01-01)
    view.setUint32(offset + 14, item.crc, true); // CRC-32
    view.setUint32(offset + 18, item.data.length, true); // Compressed size
    view.setUint32(offset + 22, item.data.length, true); // Uncompressed size
    view.setUint16(offset + 26, item.nameBytes.length, true); // File name length
    view.setUint16(offset + 28, 0, true); // Extra field length
    offset += 30;
    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
    out.set(item.data, offset);
    offset += item.data.length;
  }

  const centralStartOffset = offset;

  // 2. Central Directory File Headers
  for (const item of prepared) {
    view.setUint32(offset, 0x02014b50, true); // Central directory signature
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed to extract
    view.setUint16(offset + 8, 0x0800, true); // General purpose bit flag (UTF-8 filenames)
    view.setUint16(offset + 10, 0, true); // Compression method: 0 = Store
    view.setUint16(offset + 12, 0, true); // Last mod file time
    view.setUint16(offset + 14, 0x0021, true); // Last mod file date
    view.setUint32(offset + 16, item.crc, true); // CRC-32
    view.setUint32(offset + 20, item.data.length, true); // Compressed size
    view.setUint32(offset + 24, item.data.length, true); // Uncompressed size
    view.setUint16(offset + 28, item.nameBytes.length, true); // File name length
    view.setUint16(offset + 30, 0, true); // Extra field length
    view.setUint16(offset + 32, 0, true); // File comment length
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal file attributes
    view.setUint32(offset + 38, 0, true); // External file attributes
    view.setUint32(offset + 42, item.offset, true); // Relative offset of local header
    offset += 46;
    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
  }

  const centralDirSize = offset - centralStartOffset;

  // 3. End of Central Directory Record
  view.setUint32(offset, 0x06054b50, true); // EOCD signature
  view.setUint16(offset + 4, 0, true); // Number of this disk
  view.setUint16(offset + 6, 0, true); // Disk where central directory starts
  view.setUint16(offset + 8, prepared.length, true); // Total entries on this disk
  view.setUint16(offset + 10, prepared.length, true); // Total entries in central directory
  view.setUint32(offset + 12, centralDirSize, true); // Size of central directory
  view.setUint32(offset + 16, centralStartOffset, true); // Offset of central directory
  view.setUint16(offset + 20, 0, true); // ZIP file comment length

  return new Blob([out], { type: 'application/zip' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
