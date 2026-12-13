import { inflateRawSync, inflateSync } from 'node:zlib';
import { validateXmlStructure, XmlStructureError } from '../common/xml-structure';

export const MAX_CV_ANALYSIS_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_DECOMPRESSED_BYTES = 16 * 1024 * 1024;
export const MAX_STREAM_DECOMPRESSED_BYTES = 4 * 1024 * 1024;
export const MAX_PDF_STREAMS = 128;
export const MAX_DOCX_ENTRIES = 256;
export const MAX_DOCX_XML_BYTES = 4 * 1024 * 1024;

export type CvExtractionErrorCode = 'UNSUPPORTED_FORMAT' | 'INVALID_DOCUMENT' | 'RESOURCE_LIMIT' | 'UNREADABLE';

export class CvExtractionError extends Error {
  constructor(readonly code: CvExtractionErrorCode, message: string) {
    super(message);
    this.name = 'CvExtractionError';
  }
}

function fail(code: CvExtractionErrorCode, message: string): never {
  throw new CvExtractionError(code, message);
}

function inflateFailure(error: unknown): never {
  if (error instanceof Error && (error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
    return fail('RESOURCE_LIMIT', 'CV exceeds the safe text extraction limits. Upload a smaller or simpler PDF/DOCX file.');
  }
  return fail('INVALID_DOCUMENT', 'This CV could not be read. Upload an uncorrupted PDF or DOCX file.');
}

function decodePdfString(value: string) {
  return value.replace(/\\([nrtbf()\\])/g, (_all, char: string) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[char] ?? char))
    .replace(/\\([0-7]{1,3})/g, (_all, octal: string) => String.fromCharCode(parseInt(octal, 8)));
}

function pdfText(buffer: Buffer) {
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return fail('INVALID_DOCUMENT', 'This file is not a valid PDF. Upload an uncorrupted PDF or DOCX file.');
  }

  const source = buffer.toString('latin1');
  const chunks: string[] = [];
  const streamPattern = /<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let totalContentBytes = 0;
  let streamCount = 0;
  for (const match of source.matchAll(streamPattern)) {
    streamCount += 1;
    if (streamCount > MAX_PDF_STREAMS) {
      return fail('RESOURCE_LIMIT', 'This PDF contains too many content streams to analyze safely.');
    }

    let content = Buffer.from(match[2], 'latin1');
    if (/\/FlateDecode/.test(match[1])) {
      const remainingBytes = MAX_TOTAL_DECOMPRESSED_BYTES - totalContentBytes;
      if (remainingBytes <= 0) {
        return fail('RESOURCE_LIMIT', 'CV exceeds the safe text extraction limits. Upload a smaller or simpler PDF/DOCX file.');
      }
      try {
        content = inflateSync(content, { maxOutputLength: Math.min(MAX_STREAM_DECOMPRESSED_BYTES, remainingBytes) });
      } catch (error) {
        return inflateFailure(error);
      }
    }

    totalContentBytes += content.length;
    if (totalContentBytes > MAX_TOTAL_DECOMPRESSED_BYTES) {
      return fail('RESOURCE_LIMIT', 'CV exceeds the safe text extraction limits. Upload a smaller or simpler PDF/DOCX file.');
    }

    const operators = content.toString('latin1');
    for (const text of operators.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ/g)) {
      if (text[1] !== undefined) chunks.push(decodePdfString(text[1]));
      else chunks.push([...(text[2] ?? '').matchAll(/\(((?:\\.|[^\\)])*)\)/g)].map((part) => decodePdfString(part[1])).join(''));
    }
  }
  return chunks.join(' ');
}

function docxText(buffer: Buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > buffer.length) {
    return fail('INVALID_DOCUMENT', 'This DOCX file is incomplete or corrupt. Upload an uncorrupted DOCX file.');
  }

  const count = buffer.readUInt16LE(end + 10);
  const directorySize = buffer.readUInt32LE(end + 12);
  let offset = buffer.readUInt32LE(end + 16);
  if (!count || count > MAX_DOCX_ENTRIES || offset + directorySize > end) {
    return fail(count > MAX_DOCX_ENTRIES ? 'RESOURCE_LIMIT' : 'INVALID_DOCUMENT', 'This DOCX package is invalid or exceeds safe analysis limits.');
  }

  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) {
      return fail('INVALID_DOCUMENT', 'This DOCX package is corrupt. Upload an uncorrupted DOCX file.');
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const entryEnd = offset + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > end) return fail('INVALID_DOCUMENT', 'This DOCX package is corrupt. Upload an uncorrupted DOCX file.');
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    if (name === 'word/document.xml') {
      if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
        return fail('INVALID_DOCUMENT', 'This DOCX document content is corrupt. Upload an uncorrupted DOCX file.');
      }
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > buffer.length) return fail('INVALID_DOCUMENT', 'This DOCX document content is incomplete.');
      if (compressedSize > MAX_DOCX_XML_BYTES) return fail('RESOURCE_LIMIT', 'This DOCX document content exceeds safe analysis limits.');
      if (method !== 0 && method !== 8) {
        return fail('INVALID_DOCUMENT', 'This DOCX uses an unsupported compression format. Save it as a standard DOCX file.');
      }

      let xml: string;
      try {
        const data = buffer.subarray(dataStart, dataEnd);
        const output = method === 0 ? data : inflateRawSync(data, { maxOutputLength: MAX_DOCX_XML_BYTES });
        if (output.length > MAX_DOCX_XML_BYTES || output.length > MAX_TOTAL_DECOMPRESSED_BYTES) {
          return fail('RESOURCE_LIMIT', 'This DOCX document content exceeds safe analysis limits.');
        }
        xml = output.toString('utf8');
      } catch (error) {
        return inflateFailure(error);
      }

      if (!/<(?:\w+:)?document\b/u.test(xml)) return fail('INVALID_DOCUMENT', 'This DOCX document structure is invalid.');
      try {
        validateXmlStructure(xml);
      } catch (error) {
        if (error instanceof XmlStructureError && error.code === 'RESOURCE_LIMIT') {
          return fail('RESOURCE_LIMIT', error.message);
        }
        return fail('INVALID_DOCUMENT', error instanceof Error ? error.message : 'This DOCX document structure is invalid.');
      }
      return xml.replace(/<w:tab\b[^>]*\/>/g, ' ').replace(/<w:br\b[^>]*\/>/g, '\n').replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    }
    offset = entryEnd;
  }
  return fail('INVALID_DOCUMENT', 'This DOCX does not contain readable document content.');
}

export function extractCvTextCore(fileName: string, buffer: Buffer) {
  if (buffer.length > MAX_CV_ANALYSIS_BYTES) {
    return fail('RESOURCE_LIMIT', 'This CV exceeds the 5 MB analysis limit. Upload a smaller PDF or DOCX file.');
  }
  const extension = fileName.toLowerCase().split('.').pop();
  let text: string;
  if (extension === 'pdf') text = pdfText(buffer);
  else if (extension === 'docx') text = docxText(buffer);
  else if (extension === 'doc') return fail('UNSUPPORTED_FORMAT', 'Legacy DOC files are supported for download but not text extraction. Save the CV as PDF or DOCX to analyze skills.');
  else return fail('UNSUPPORTED_FORMAT', 'This CV format cannot be analyzed. Upload a PDF or DOCX file.');

  const cleaned = text.replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 20) {
    return fail('UNREADABLE', 'No readable text was found. Scanned or encrypted CV files need a text-based PDF or DOCX.');
  }
  return cleaned;
}
