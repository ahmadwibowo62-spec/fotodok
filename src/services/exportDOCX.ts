import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { PAPER_DIMENSIONS_MM, ProjectDocument } from '../types/document';
import { renderEditedPhotoForExport } from '../utils/imageProcessor';
import { computePageLayout, MM_TO_EMU, MM_TO_TWIP } from '../utils/layoutEngine';

const MM_TO_DOCX_PX = 96 / 25.4;

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; type: 'jpg' | 'png' } {
  const isPng = dataUrl.startsWith('data:image/png');
  const commaIndex = dataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, type: isPng ? 'png' : 'jpg' };
}

function mapAlignment(align: 'left' | 'center' | 'right') {
  switch (align) {
    case 'left':
      return AlignmentType.LEFT;
    case 'right':
      return AlignmentType.RIGHT;
    case 'center':
    default:
      return AlignmentType.CENTER;
  }
}

export async function generateDOCXBlob(
  project: ProjectDocument,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<Blob> {
  const { settings, pages, photos } = project;
  const basePaper = PAPER_DIMENSIONS_MM[settings.paperSize];

  const sections = [];

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const page = pages[pageIdx];
    onProgress?.(pageIdx + 1, pages.length);

    const layout = computePageLayout(settings, page, pageIdx);
    const isPageLandscape = layout.orientation === 'landscape';

    // Reserve 3.5mm vertical safety cushion in Word so table + trailing paragraph never spill onto an accidental blank page
    const safeGridHeightMm = Math.max(40, layout.gridHeightMm - 3.5);
    const totalColsGapMm = layout.gapMm * Math.max(0, layout.cols - 1);
    const totalRowsGapMm = layout.gapMm * Math.max(0, layout.rows - 1);

    const uniformCellWidthMm = Math.max(10, (layout.gridWidthMm - totalColsGapMm) / layout.cols);
    const uniformCellHeightMm = Math.max(10, (safeGridHeightMm - totalRowsGapMm) / layout.rows);
    const halfGapMm = layout.gapMm / 2;

    // Slight sub-millimeter inset inside each cell guarantees border outline never clips or triggers row expansion in Word
    const borderInsetMm = settings.borderEnabled && settings.borderThicknessMm > 0
      ? Math.min(0.6, settings.borderThicknessMm * 1.1)
      : 0.15;
    const renderCellWidthMm = Math.max(8, uniformCellWidthMm - borderInsetMm);
    const renderCellHeightMm = Math.max(8, uniformCellHeightMm - borderInsetMm);

    // Flush-outer, gap-inner column widths so every column yields the exact same usable cell width
    const colWidthsMm = Array.from({ length: layout.cols }, (_, c) => {
      const leftPad = c === 0 ? 0 : halfGapMm;
      const rightPad = c === layout.cols - 1 ? 0 : halfGapMm;
      return uniformCellWidthMm + leftPad + rightPad;
    });
    const colWidthsTwip = colWidthsMm.map((w) => Math.round(w * MM_TO_TWIP));
    const totalTableWidthTwip = colWidthsTwip.reduce((acc, val) => acc + val, 0);

    const borderHex = settings.borderColor.replace('#', '').toUpperCase() || '9CA3AF';
    const borderWidthEmu = Math.max(3600, Math.round(settings.borderThicknessMm * MM_TO_EMU));
    const borderSizeEighthPt = Math.max(2, Math.round((settings.borderThicknessMm / 0.352778) * 8));

    const children: (Paragraph | Table)[] = [];

    // Editable Document Title (preserving multi-line line breaks cleanly)
    if (layout.hasTitle) {
      const titleLines = layout.resolvedTitle.split(/\r?\n/);
      const titleRuns: TextRun[] = [];
      titleLines.forEach((line, idx) => {
        titleRuns.push(
          new TextRun({
            text: line,
            break: idx > 0 ? 1 : undefined,
            font: settings.titleFont,
            size: settings.titleFontSizePt * 2,
            bold: settings.titleBold,
            italics: settings.titleItalic,
            color: settings.titleColor.replace('#', '').toUpperCase() || '000000',
          })
        );
      });

      children.push(
        new Paragraph({
          alignment: mapAlignment(settings.titleAlign),
          spacing: {
            before: 0,
            after: Math.round(layout.titleSpacingMm * MM_TO_TWIP),
            line: Math.round(240 * 1.2),
          },
          children: titleRuns,
        })
      );
    }

    // Build fixed-layout Grid Table (4x4 for 16 photos, or 2x4 for 8 photos)
    const tableRows: TableRow[] = [];

    for (let rowIdx = 0; rowIdx < layout.rows; rowIdx++) {
      const padTopMm = rowIdx === 0 ? 0 : halfGapMm;
      const padBotMm = rowIdx === layout.rows - 1 ? 0 : halfGapMm;
      const rowHeightMm = uniformCellHeightMm + padTopMm + padBotMm;
      const rowHeightTwip = Math.round(rowHeightMm * MM_TO_TWIP);
      const padTopTwip = Math.round(padTopMm * MM_TO_TWIP);
      const padBotTwip = Math.round(padBotMm * MM_TO_TWIP);

      const rowCells: TableCell[] = [];

      for (let colIdx = 0; colIdx < layout.cols; colIdx++) {
        const padLeftMm = colIdx === 0 ? 0 : halfGapMm;
        const padRightMm = colIdx === layout.cols - 1 ? 0 : halfGapMm;
        const padLeftTwip = Math.round(padLeftMm * MM_TO_TWIP);
        const padRightTwip = Math.round(padRightMm * MM_TO_TWIP);

        const slotIdx = rowIdx * layout.cols + colIdx;
        const photoId = page.slots[slotIdx] ?? null;
        const photo = photoId ? photos[photoId] : null;

        let cellParagraph: Paragraph;

        if (photo) {
          const rendered = await renderEditedPhotoForExport(
            photo,
            renderCellWidthMm,
            renderCellHeightMm,
            layout.photoFitMode
          );
          const { bytes, type } = dataUrlToUint8Array(rendered.dataUrl);

          const imgWidthPx = Math.max(10, Math.round(rendered.renderWidthMm * MM_TO_DOCX_PX));
          const imgHeightPx = Math.max(10, Math.round(rendered.renderHeightMm * MM_TO_DOCX_PX));

          cellParagraph = new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0, line: 240 },
            children: [
              new ImageRun({
                type,
                data: bytes,
                transformation: {
                  width: imgWidthPx,
                  height: imgHeightPx,
                },
                outline:
                  settings.borderEnabled && settings.borderThicknessMm > 0
                    ? {
                        type: 'solidFill',
                        solidFillType: 'rgb',
                        value: borderHex,
                        width: borderWidthEmu,
                        cap: 'SQUARE',
                        compoundLine: 'SINGLE',
                      }
                    : { type: 'noFill' },
              }),
            ],
          });
        } else {
          cellParagraph = new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0, line: 240 },
            children: [],
          });
        }

        const showEmptyBorder = !photo && settings.showEmptySlotsOnExport;
        const cellBorder = showEmptyBorder
          ? {
              style: BorderStyle.DASHED,
              size: borderSizeEighthPt,
              color: borderHex,
            }
          : { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

        rowCells.push(
          new TableCell({
            width: { size: colWidthsTwip[colIdx], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: {
              top: padTopTwip,
              bottom: padBotTwip,
              left: padLeftTwip,
              right: padRightTwip,
            },
            borders: {
              top: cellBorder,
              bottom: cellBorder,
              left: cellBorder,
              right: cellBorder,
            },
            children: [cellParagraph],
          })
        );
      }

      tableRows.push(
        new TableRow({
          cantSplit: true,
          height: { value: rowHeightTwip, rule: HeightRule.EXACT },
          children: rowCells,
        })
      );
    }

    const gridTable = new Table({
      width: { size: totalTableWidthTwip, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: colWidthsTwip,
      alignment: AlignmentType.CENTER,
      indent: { size: 0, type: WidthType.DXA },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: tableRows,
    });

    children.push(gridTable);

    // Explicit 1pt (20 twips) trailing paragraph prevents Word from auto-inserting a 12pt paragraph after the table
    // which otherwise overflows pages without a title onto an accidental blank sheet.
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT },
        children: [new TextRun({ text: '', size: 2 })],
      })
    );

    const footerMarginTwip = Math.max(200, Math.round(layout.margins.bottom * MM_TO_TWIP * 0.45));

    sections.push({
      properties: {
        page: {
          size: {
            width: Math.round(basePaper.width * MM_TO_TWIP),
            height: Math.round(basePaper.height * MM_TO_TWIP),
            orientation: isPageLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: {
            top: Math.round(layout.margins.top * MM_TO_TWIP),
            bottom: Math.round(layout.margins.bottom * MM_TO_TWIP),
            left: Math.round(layout.effectiveLeftMm * MM_TO_TWIP),
            right: Math.round(layout.margins.right * MM_TO_TWIP),
            footer: footerMarginTwip,
          },
        },
      },
      footers: settings.showPageNumbers
        ? {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0, line: 240 },
                  children: [
                    new TextRun({
                      text: 'Halaman ',
                      font: settings.titleFont,
                      size: 18,
                      color: '64748B',
                    }),
                    new TextRun({
                      children: [PageNumber.CURRENT],
                      font: settings.titleFont,
                      size: 18,
                      color: '64748B',
                    }),
                    new TextRun({
                      text: ' dari ',
                      font: settings.titleFont,
                      size: 18,
                      color: '64748B',
                    }),
                    new TextRun({
                      children: [PageNumber.TOTAL_PAGES],
                      font: settings.titleFont,
                      size: 18,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            }),
          }
        : undefined,
      children,
    });
  }

  const doc = new Document({
    creator: 'FOTO DOKUMENTASI PRO',
    title: settings.titleText || 'Dokumentasi Kegiatan',
    styles: {
      default: {
        document: {
          paragraph: {
            spacing: { before: 0, after: 0, line: 240 },
          },
        },
      },
    },
    sections,
  });

  return await Packer.toBlob(doc);
}
