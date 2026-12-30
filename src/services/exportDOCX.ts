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
  ShadingType,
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
import { computePageLayout, mixHexWithWhite, MM_TO_TWIP } from '../utils/layoutEngine';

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
  onProgress?: (currentPage: number, totalPages: number) => void,
  selectedPageIndices?: number[]
): Promise<Blob> {
  const { settings, pages, photos } = project;
  const basePaper = PAPER_DIMENSIONS_MM[settings.paperSize];
  const indicesToExport =
    selectedPageIndices && selectedPageIndices.length > 0
      ? selectedPageIndices.filter((i) => i >= 0 && i < pages.length)
      : pages.map((_, i) => i);

  if (indicesToExport.length === 0) {
    throw new Error('Tidak ada halaman yang dipilih untuk diekspor.');
  }

  const sections = [];

  for (let outIdx = 0; outIdx < indicesToExport.length; outIdx++) {
    const pageIdx = indicesToExport[outIdx];
    const page = pages[pageIdx];
    onProgress?.(outIdx + 1, indicesToExport.length);

    const layout = computePageLayout(settings, page, pageIdx);
    const isPageLandscape = layout.orientation === 'landscape';

    // Reserve vertical safety cushion in Word only for auto-fit mode so table never spills onto an accidental blank page
    const safeGridHeightMm = layout.isFixedPhotoSize
      ? layout.gridHeightMm
      : Math.max(40, layout.gridHeightMm - (layout.hasTitleBox ? 5 : 3.5));
    const totalColsGapMm = layout.gapMm * Math.max(0, layout.cols - 1);
    const totalRowsGapMm = layout.gapMm * Math.max(0, layout.rows - 1);

    const uniformCellWidthMm = layout.isFixedPhotoSize
      ? layout.cellWidthMm
      : Math.max(10, (layout.gridWidthMm - totalColsGapMm) / layout.cols);
    const uniformCellHeightMm = layout.isFixedPhotoSize
      ? layout.cellHeightMm
      : Math.max(10, (safeGridHeightMm - totalRowsGapMm) / layout.rows);
    const halfGapMm = layout.gapMm / 2;

    // Since photo border is rendered crisply onto the image canvas, only tiny sub-millimeter safety inset is needed
    const borderInsetMm = 0.15;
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
    const borderSizeEighthPt = Math.max(2, Math.round((settings.borderThicknessMm / 0.352778) * 8));

    const children: (Paragraph | Table)[] = [];

    // Editable Document Title (with optional modern frame & background box, preserving multi-line breaks)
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

      if (layout.hasTitleBox) {
        const bgHex = layout.titleBgColor ? layout.titleBgColor.replace('#', '').toUpperCase() : '';
        const titleBorderHex = layout.titleBorderColor.replace('#', '').toUpperCase() || '2563EB';
        const softTintHex = mixHexWithWhite(layout.titleBorderColor, 0.72).replace('#', '').toUpperCase();
        const noneBorder: {
          style: typeof BorderStyle.NONE | typeof BorderStyle.SINGLE | typeof BorderStyle.DOUBLE;
          size: number;
          color: string;
        } = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
        const padXTwip = Math.round(layout.titlePaddingXmm * MM_TO_TWIP);
        const padYTwip = Math.round(layout.titlePaddingYmm * MM_TO_TWIP);

        let cellBorders: {
          top: typeof noneBorder;
          bottom: typeof noneBorder;
          left: typeof noneBorder;
          right: typeof noneBorder;
        } = {
          top: noneBorder,
          bottom: noneBorder,
          left: noneBorder,
          right: noneBorder,
        };

        if (layout.titleFrameStyle === 'modern') {
          const subtleSide = { style: BorderStyle.SINGLE, size: 4, color: softTintHex };
          cellBorders = {
            top: { style: BorderStyle.SINGLE, size: 28, color: titleBorderHex },
            bottom: subtleSide,
            left: subtleSide,
            right: subtleSide,
          };
        } else if (layout.titleFrameStyle === 'double') {
          const doubleSide = { style: BorderStyle.DOUBLE, size: 6, color: titleBorderHex };
          cellBorders = { top: doubleSide, bottom: doubleSide, left: doubleSide, right: doubleSide };
        } else if (layout.titleFrameStyle === 'top-bottom') {
          const ruleSide = { style: BorderStyle.SINGLE, size: 18, color: titleBorderHex };
          cellBorders = {
            top: ruleSide,
            bottom: ruleSide,
            left: noneBorder,
            right: noneBorder,
          };
        } else if (layout.titleFrameStyle === 'accent-left') {
          const subtleSide = { style: BorderStyle.SINGLE, size: 4, color: softTintHex };
          cellBorders = {
            top: subtleSide,
            right: subtleSide,
            bottom: subtleSide,
            left: { style: BorderStyle.SINGLE, size: 32, color: titleBorderHex },
          };
        } else if (layout.titleFrameStyle === 'underline') {
          const subtleSide = bgHex
            ? { style: BorderStyle.SINGLE, size: 4, color: softTintHex }
            : noneBorder;
          cellBorders = {
            top: subtleSide,
            left: subtleSide,
            right: subtleSide,
            bottom: { style: BorderStyle.SINGLE, size: 20, color: titleBorderHex },
          };
        }

        const titleParagraph = new Paragraph({
          alignment: mapAlignment(settings.titleAlign),
          spacing: {
            before: 0,
            after: 0,
            line: Math.round(240 * 1.2),
          },
          children: titleRuns,
        });

        children.push(
          new Table({
            width: { size: totalTableWidthTwip, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [totalTableWidthTwip],
            alignment: AlignmentType.CENTER,
            indent: { size: 0, type: WidthType.DXA },
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            borders: {
              top: noneBorder,
              bottom: noneBorder,
              left: noneBorder,
              right: noneBorder,
              insideHorizontal: noneBorder,
              insideVertical: noneBorder,
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: totalTableWidthTwip, type: WidthType.DXA },
                    verticalAlign: VerticalAlign.CENTER,
                    shading: bgHex
                      ? { fill: bgHex, type: ShadingType.CLEAR, color: 'auto' }
                      : undefined,
                    margins: {
                      top: padYTwip,
                      bottom: padYTwip,
                      left: padXTwip,
                      right: padXTwip,
                    },
                    borders: cellBorders,
                    children: [titleParagraph],
                  }),
                ],
              }),
            ],
          })
        );

        if (layout.titleSpacingMm > 0) {
          children.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: 0,
                line: Math.max(20, Math.round(layout.titleSpacingMm * MM_TO_TWIP)),
                lineRule: LineRuleType.EXACT,
              },
              children: [new TextRun({ text: '', size: 2 })],
            })
          );
        }
      } else {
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
    }

    // Optional vertical centering spacer for fixed photo print sizes (e.g. 3R, 4R, pas foto)
    if (layout.isFixedPhotoSize && layout.gridOffsetYmm > 1) {
      children.push(
        new Paragraph({
          spacing: {
            before: 0,
            after: 0,
            line: Math.max(20, Math.round(layout.gridOffsetYmm * MM_TO_TWIP)),
            lineRule: LineRuleType.EXACT,
          },
          children: [new TextRun({ text: '', size: 2 })],
        })
      );
    }

    // Build fixed-layout Grid Table (supports dynamic p x q grids and exact print sizes)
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
            layout.photoFitMode,
            {
              enabled: settings.borderEnabled && settings.borderThicknessMm > 0,
              color: settings.borderColor,
              thicknessMm: settings.borderThicknessMm,
            }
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
                outline: { type: 'noFill' },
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
