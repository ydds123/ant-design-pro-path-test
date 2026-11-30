// The public prototype downloads small, text-only XLSX files in the browser.
// Inline-string cells keep typed input literal, including leading = or +.
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>';
const encoder = new TextEncoder();

type Validation = { range: string; source: string; allowTyping?: boolean };
type Sheet = {
  name: string;
  rows: readonly (readonly string[])[];
  widths?: readonly number[];
  hidden?: boolean;
  validations?: readonly Validation[];
};
type WorkbookEntry = { path: string; content: string };

const entities: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
  '\r': '&#13;',
};

function xmlText(value: string) {
  return Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return (
        (code >= 0x20 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        code >= 0x10000 ||
        character === '\n' ||
        character === '\t' ||
        character === '\r'
      );
    })
    .map((character) => entities[character] ?? character)
    .join('');
}

function columnName(index: number): string {
  const remainder = index % 26;
  const letter = String.fromCharCode(65 + remainder);
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter;
}

function sheetXml({ rows, widths, validations }: Sheet) {
  const data = rows.map((row, index) => {
    const rowNumber = index + 1;
    const cells = row.map((value, column) => {
      const ref = columnName(column) + rowNumber;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
    });
    return `<row r="${rowNumber}">${cells.join('')}</row>`;
  });
  const columns = widths?.map(
    (width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
  );
  const rules = validations?.map(({ range, source, allowTyping }) => {
    const stopInvalidInput = allowTyping ? 0 : 1;
    return `<dataValidation type="list" allowBlank="1" showErrorMessage="${stopInvalidInput}" sqref="${range}">
      <formula1>${xmlText(source)}</formula1>
    </dataValidation>`;
  });
  return `${xmlHeader}<worksheet xmlns="${NS}">
    ${columns ? `<cols>${columns.join('')}</cols>` : ''}
    <sheetData>${data.join('')}</sheetData>
    ${rules ? `<dataValidations count="${rules.length}">${rules.join('')}</dataValidations>` : ''}
  </worksheet>`;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: readonly WorkbookEntry[]) {
  const body: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const { path, content } of entries) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const checksum = crc32(data);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 33, true);
    header.setUint32(14, checksum, true);
    header.setUint32(18, data.length, true);
    header.setUint32(22, data.length, true);
    header.setUint16(26, name.length, true);
    body.push(header.buffer, name, data);

    const index = new DataView(new ArrayBuffer(46));
    index.setUint32(0, 0x02014b50, true);
    index.setUint16(4, 20, true);
    // Local entries and the directory share the compression and size fields.
    new Uint8Array(index.buffer).set(new Uint8Array(header.buffer, 4, 26), 6);
    index.setUint32(42, offset, true);
    directory.push(new Uint8Array(index.buffer), name);
    offset += header.byteLength + name.length + data.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(
    12,
    directory.reduce((length, part) => length + part.length, 0),
    true,
  );
  end.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end.buffer], {
    type: `${CONTENT}.sheet`,
  });
}

export function makeWorkbook(
  sheets: readonly Sheet[],
  definedNames: Readonly<Record<string, string>> = {},
) {
  const sheetIds = sheets.map((_, index) => index + 1);
  const sheetsXml = sheets.map(({ name, hidden }, index) => {
    const id = index + 1;
    const state = hidden ? ' state="hidden"' : '';
    return `<sheet name="${xmlText(name)}" sheetId="${id}" r:id="rId${id}"${state}/>`;
  });
  const names = Object.entries(definedNames).map(
    ([name, value]) =>
      `<definedName name="${name}">${xmlText(value)}</definedName>`,
  );
  const sheetTypes = sheetIds.map(
    (id) =>
      `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="${CONTENT}.worksheet+xml"/>`,
  );
  const sheetRelationships = sheetIds.map(
    (id) =>
      `<Relationship Id="rId${id}" Type="${REL}/worksheet" Target="worksheets/sheet${id}.xml"/>`,
  );
  return zip([
    {
      path: '[Content_Types].xml',
      content: `${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/>
        ${sheetTypes.join('')}
      </Types>`,
    },
    {
      path: '_rels/.rels',
      content: `${xmlHeader}<Relationships xmlns="${PKG}">
        <Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>
      </Relationships>`,
    },
    {
      path: 'xl/workbook.xml',
      content: `${xmlHeader}<workbook xmlns="${NS}" xmlns:r="${REL}">
        <sheets>${sheetsXml.join('')}</sheets>
        ${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}
      </workbook>`,
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      content: `${xmlHeader}<Relationships xmlns="${PKG}">${sheetRelationships.join('')}</Relationships>`,
    },
    ...sheets.map((sheet, index) => ({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      content: sheetXml(sheet),
    })),
  ]);
}
