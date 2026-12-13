export class XmlStructureError extends Error {
  constructor(readonly code: 'INVALID_XML' | 'RESOURCE_LIMIT', message: string) {
    super(message);
    this.name = 'XmlStructureError';
  }
}

export function validateXmlStructure(xml: string, maxDepth = 128, maxTags = 100_000): void {
  const stack: string[] = [];
  let position = 0;
  let tagCount = 0;
  let rootSeen = false;
  let rootClosed = false;

  while (position < xml.length) {
    const start = xml.indexOf('<', position);
    if (start < 0) {
      if (rootClosed && xml.slice(position).trim()) {
        throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      }
      if (!rootSeen) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      if (!rootClosed || stack.length) throw new XmlStructureError('INVALID_XML', 'The document XML is incomplete. Save the CV as a valid DOCX file.');
      break;
    }
    const text = xml.slice(position, start);
    if (!rootSeen && text.trim()) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
    if (rootClosed && text.trim()) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
    position = start;

    if (xml.startsWith('<!--', position)) {
      const end = xml.indexOf('-->', position + 4);
      if (end < 0) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      position = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', position)) {
      const end = xml.indexOf(']]>', position + 9);
      if (end < 0 || !stack.length) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      position = end + 3;
      continue;
    }
    if (xml.startsWith('<?', position)) {
      const end = xml.indexOf('?>', position + 2);
      if (end < 0) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      position = end + 2;
      continue;
    }
    if (xml.startsWith('<!', position)) throw new XmlStructureError('INVALID_XML', 'The document XML contains an unsupported declaration.');

    let end = position + 1;
    let quote = '';
    while (end < xml.length) {
      const char = xml[end];
      if (quote) {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") quote = char;
      else if (char === '>') break;
      else if (char === '<') throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
      end += 1;
    }
    if (end >= xml.length || quote) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');

    const token = xml.slice(position + 1, end).trim();
    const closing = token.startsWith('/');
    const selfClosing = token.endsWith('/');
    const body = token.replace(/^\//, '').replace(/\/$/, '').trim();
    const nameMatch = /^([A-Za-z_][\w:.-]*)(?:\s|$)/.exec(body);
    if (!nameMatch) throw new XmlStructureError('INVALID_XML', 'The document XML is malformed. Save the CV as a valid DOCX file.');
    const name = nameMatch[1];
    if (closing && body !== name) throw new XmlStructureError('INVALID_XML', 'The document XML has malformed closing tags.');
    tagCount += 1;
    if (tagCount > maxTags) throw new XmlStructureError('RESOURCE_LIMIT', 'This DOCX contains too much document structure to analyze safely.');

    if (closing) {
      if (selfClosing || !stack.length || stack.pop() !== name) throw new XmlStructureError('INVALID_XML', 'The document XML has mismatched or incorrectly nested tags.');
      if (!stack.length) rootClosed = true;
    } else {
      if (rootClosed) throw new XmlStructureError('INVALID_XML', 'The document XML contains more than one root element.');
      if (!stack.length) {
        if (rootSeen) throw new XmlStructureError('INVALID_XML', 'The document XML contains more than one root element.');
        rootSeen = true;
      }
      if (!selfClosing) {
        stack.push(name);
        if (stack.length > maxDepth) throw new XmlStructureError('RESOURCE_LIMIT', 'This DOCX is nested too deeply to analyze safely.');
      } else if (!stack.length) {
        rootClosed = true;
      }
    }
    position = end + 1;
  }

  if (!rootSeen || !rootClosed || stack.length) throw new XmlStructureError('INVALID_XML', 'The document XML is incomplete. Save the CV as a valid DOCX file.');
}
