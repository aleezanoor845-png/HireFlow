import { deflateRawSync } from 'node:zlib';
import { validateDocxPackageCore, MAX_DOCX_TOTAL_EXPANDED_BYTES } from './docx-package';

function packageWith(entries: Array<[string, Buffer]>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let localOffset = 0;
  for (const [name, data] of entries) {
    const nameBuffer = Buffer.from(name);
    const compressed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuffer.length, 26);
    locals.push(local, nameBuffer, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuffer.length, 28); central.writeUInt32LE(localOffset, 42);
    centrals.push(central, nameBuffer);
    localOffset += local.length + nameBuffer.length + compressed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe('DOCX package expansion limits', () => {
  it('validates a well-formed package containing only the required XML parts', () => {
    const pkg = packageWith([
      ['[Content_Types].xml', Buffer.from('<Types><Override ContentType="wordprocessingml.document.main+xml"/></Types>')],
      ['word/document.xml', Buffer.from('<w:document xmlns:w="urn:word"><w:body/></w:document>')],
    ]);
    expect(validateDocxPackageCore(pkg)).toBe(true);
  });

  it('enforces the aggregate decompressed budget across both required entries', () => {
    const marker = Buffer.from('wordprocessingml.document.main+xml');
    const contentTypes = Buffer.concat([Buffer.from('<Types>'), marker, Buffer.alloc(6 * 1024 * 1024, 0x61), Buffer.from('</Types>')]);
    const document = Buffer.concat([Buffer.from('<w:document>'), Buffer.alloc(6 * 1024 * 1024, 0x62), Buffer.from('</w:document>')]);
    expect(contentTypes.length + document.length).toBeGreaterThan(MAX_DOCX_TOTAL_EXPANDED_BYTES);
    expect(() => validateDocxPackageCore(packageWith([
      ['[Content_Types].xml', contentTypes], ['word/document.xml', document],
    ]))).toThrow(/aggregate|safe validation limit/);
  });
});
