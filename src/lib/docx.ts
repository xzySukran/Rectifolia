import { strToU8, zipSync } from 'fflate';
import type { Sheet } from './pdf';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006';
const EMU = 12700; // satu poin
const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');

const picture = ({ width, height, paper: [pw, ph] }: Sheet, i: number) => {
  const k = Math.min(pw / width, (ph - 2) / height);
  const [cx, cy] = [width * k, height * k].map((v) => Math.floor(v * EMU));
  const [x, y] = [Math.floor((pw * EMU - cx) / 2), Math.floor((ph * EMU - cy) / 2)];
  const at = (axis: string, v: number) =>
    `<wp:position${axis} relativeFrom="page"><wp:posOffset>${v}</wp:posOffset></wp:position${axis}>`;
  return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${at('H', x)}${at('V', y)}<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${i + 1}" name="Halaman ${i + 1}" descr="Hasil pindai halaman ${i + 1}"/><a:graphic><a:graphicData uri="${DRAWING}/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${i + 1}" name="${i + 1}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="r${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
};

/** Word berisi gambar halaman, atau teks yang bisa diedit bila `texts` diberikan. */
export function makeDocx(sheets: Sheet[], texts?: string[]) {
  const section = ([pw, ph]: [number, number], margin: number) =>
    `<w:sectPr><w:pgSz w:w="${Math.round(pw * 20)}" w:h="${Math.round(ph * 20)}"${pw > ph ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const body = sheets.map((sheet, i) => {
    const last = i === sheets.length - 1;
    const end = section(sheet.paper, texts ? 1134 : 0);
    const content = texts
      ? texts[i]
          .split('\n')
          .map((line) => `<w:p><w:r><w:t xml:space="preserve">${escape(line)}</w:t></w:r></w:p>`)
          .join('')
      : '';
    return `${content}<w:p><w:pPr>${last ? '' : end}</w:pPr>${texts ? '' : picture(sheet, i)}</w:p>${last ? end : ''}`;
  });
  const relation = (id: string, type: string, target: string) =>
    `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`;
  const relations = (items: string) =>
    `${XML}<Relationships xmlns="${PACKAGE}/relationships">${items}</Relationships>`;
  const images = texts ? [] : sheets;
  const files: Record<string, string | Uint8Array> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': relations(relation('r', 'officeDocument', 'word/document.xml')),
    'word/_rels/document.xml.rels': relations(
      images.map((_, i) => relation(`r${i}`, 'image', `media/${i}.jpg`)).join(''),
    ),
    'word/document.xml': `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}" xmlns:wp="${DRAWING}/wordprocessingDrawing" xmlns:a="${DRAWING}/main" xmlns:pic="${DRAWING}/picture"><w:body>${body.join('')}</w:body></w:document>`,
    ...Object.fromEntries(images.map(({ data }, i) => [`word/media/${i}.jpg`, data])),
  };
  const zip = zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, v]) => [name, typeof v === 'string' ? strToU8(v) : v]),
    ),
  );
  return new Blob([zip as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
