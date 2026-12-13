import { inflateRawSync } from 'node:zlib';
import { validateXmlStructure } from '../../common/xml-structure';

export const MAX_DOCX_PACKAGE_ENTRIES = 256;
export const MAX_DOCX_ENTRY_EXPANDED_BYTES = 8 * 1024 * 1024;
export const MAX_DOCX_TOTAL_EXPANDED_BYTES = 12 * 1024 * 1024;

export class DocxPackageError extends Error {}

function invalid(): never { throw new DocxPackageError('This ZIP file is not a valid Word document.'); }
function resourceLimit(): never { throw new DocxPackageError('This Word document expands beyond the safe validation limit. Save it as a simpler DOCX file.'); }

export function validateDocxPackageCore(buffer: Buffer): boolean {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const searchStart = Math.max(0, buffer.length - 65_557);
  if (end < searchStart || end + 22 > buffer.length) return invalid();
  const entryCount = buffer.readUInt16LE(end + 10);
  const directorySize = buffer.readUInt32LE(end + 12);
  let offset = buffer.readUInt32LE(end + 16);
  if (!entryCount || entryCount > MAX_DOCX_PACKAGE_ENTRIES || offset + directorySize > end) {
    if (entryCount > MAX_DOCX_PACKAGE_ENTRIES) return resourceLimit();
    return invalid();
  }

  const required = new Set(['[Content_Types].xml', 'word/document.xml']);
  let expandedBytes = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) return invalid();
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const expandedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const entryEnd = offset + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > end) return invalid();
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');

    if (required.has(name)) {
      if (expandedBytes + expandedSize > MAX_DOCX_TOTAL_EXPANDED_BYTES || expandedSize > MAX_DOCX_ENTRY_EXPANDED_BYTES) return resourceLimit();
      if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) return invalid();
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const localMethod = buffer.readUInt16LE(localOffset + 8);
      const localNameStart = localOffset + 30;
      const localName = buffer.subarray(localNameStart, localNameStart + localNameLength).toString('utf8');
      const dataStart = localNameStart + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (localName !== name || localMethod !== method || dataEnd > buffer.length) return invalid();
      if (method !== 0 && method !== 8) return invalid();
      if (method === 0 && compressedSize !== expandedSize) return invalid();
      let contents: Buffer;
      try {
        const maximum = Math.min(MAX_DOCX_ENTRY_EXPANDED_BYTES, MAX_DOCX_TOTAL_EXPANDED_BYTES - expandedBytes);
        contents = method === 0
          ? buffer.subarray(dataStart, dataEnd)
          : inflateRawSync(buffer.subarray(dataStart, dataEnd), { maxOutputLength: maximum });
      } catch (error) {
        if (error instanceof Error && (error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') return resourceLimit();
        return invalid();
      }
      if (contents.length !== expandedSize) return invalid();
      expandedBytes += contents.length;
      const xml = contents.toString('utf8');
      try { validateXmlStructure(xml); } catch { return invalid(); }
      if (name === '[Content_Types].xml' && !xml.includes('wordprocessingml.document.main+xml')) return invalid();
      if (name === 'word/document.xml' && !/<(?:\w+:)?document\b/u.test(xml)) return invalid();
      required.delete(name);
    } else if (name === '[Content_Types].xml' || name === 'word/document.xml') {
      return invalid();
    }
    offset = entryEnd;
  }
  if (required.size) return invalid();
  return true;
}
