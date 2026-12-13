import { validateXmlStructure, XmlStructureError } from './xml-structure';

describe('validateXmlStructure', () => {
  it('accepts well-formed DOCX XML with namespaces and self-closing elements', () => {
    expect(() => validateXmlStructure('<?xml version="1.0"?><w:document xmlns:w="urn:word"><w:body><w:p/></w:body></w:document>')).not.toThrow();
  });

  it('rejects mismatched closing tags and incorrect nesting', () => {
    expect(() => validateXmlStructure('<root><item></other></root>')).toThrow(XmlStructureError);
    expect(() => validateXmlStructure('<root><item></root></item>')).toThrow(XmlStructureError);
  });

  it('rejects unclosed and multiple root elements', () => {
    expect(() => validateXmlStructure('<root><item></item>')).toThrow(/incomplete/);
    expect(() => validateXmlStructure('<root/><second/>')).toThrow(/more than one root/);
  });

  it('rejects excessive nesting and excessive tag counts', () => {
    expect(() => validateXmlStructure('<a><b><c/></b></a>', 1)).toThrow(/nested too deeply/);
    expect(() => validateXmlStructure('<a><b/><c/></a>', 128, 2)).toThrow(/too much document structure/);
  });
});
