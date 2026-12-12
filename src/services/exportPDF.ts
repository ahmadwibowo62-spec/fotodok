import { jsPDF } from 'jspdf';
import { PAPER_DIMENSIONS_MM, ProjectDocument, TitleFontFamily } from '../types/document';
import { renderEditedPhotoForExport } from '../utils/imageProcessor';
import { computePageLayout, mixHexWithWhite, PT_TO_MM, resolvePageConfig } from '../utils/layoutEngine';

function mapPdfFont(family: TitleFontFamily): 'helvetica' | 'times' {
  if (family === 'Times New Roman' || family === 'Georgia') {
    return 'times';
  }
  return 'helvetica';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [0, 0, 0];
}

export async function generatePDFBlob(
  project: ProjectDocument,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<Blob> {
  const { settings, pages, photos } = project;
  const basePaper = PAPER_DIMENSIONS_MM[settings.paperSize];
  const firstConfig = resolvePageConfig(settings, pages[0]);
  const firstOrient = firstConfig.orientation === 'landscape' ? 'l' : 'p';

  const pdf = new jsPDF({
    orientation: firstOrient,
    unit: 'mm',
    format: [basePaper.width, basePaper.height],
    compress: true,
  });

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const page = pages[pageIdx];
    onProgress?.(pageIdx + 1, pages.length);

    const layout = computePageLayout(settings, page, pageIdx);
    const pageOrient = layout.orientation === 'landscape' ? 'l' : 'p';

    if (pageIdx > 0) {
      pdf.addPage([basePaper.width, basePaper.height], pageOrient);
    }

    // 1. Render crisp vector Title (with refined modern/official frames & background)
    if (layout.hasTitle) {
      const boxX = layout.effectiveLeftMm;
      const boxY = layout.margins.top;
      const boxW = layout.contentWidthMm;
      const boxH = layout.titleHeightMm;

      if (layout.hasTitleBox) {
        const softHex = mixHexWithWhite(layout.titleBorderColor, 0.72);
        const [sfR, sfG, sfB] = hexToRgb(softHex);
        const [bdR, bdG, bdB] = hexToRgb(layout.titleBorderColor);

        if (layout.titleBgColor) {
          const [bgR, bgG, bgB] = hexToRgb(layout.titleBgColor);
          pdf.setFillColor(bgR, bgG, bgB);
          if (
            layout.titleFrameStyle === 'modern' ||
            layout.titleFrameStyle === 'none'
          ) {
            pdf.roundedRect(boxX, boxY, boxW, boxH, 2.0, 2.0, 'F');
          } else if (layout.titleFrameStyle === 'accent-left') {
            pdf.roundedRect(boxX, boxY, boxW, boxH, 1.5, 1.5, 'F');
          } else {
            pdf.rect(boxX, boxY, boxW, boxH, 'F');
          }
        }

        if (layout.titleFrameStyle === 'modern') {
          pdf.setDrawColor(sfR, sfG, sfB);
          pdf.setLineWidth(0.3);
          pdf.roundedRect(boxX, boxY, boxW, boxH, 2.0, 2.0, 'S');
          pdf.setFillColor(bdR, bdG, bdB);
          pdf.roundedRect(boxX, boxY, boxW, 1.4, 0.7, 0.7, 'F');
        } else if (layout.titleFrameStyle === 'double') {
          pdf.setDrawColor(bdR, bdG, bdB);
          pdf.setLineWidth(0.55);
          pdf.rect(boxX, boxY, boxW, boxH, 'S');
          pdf.setLineWidth(0.24);
          pdf.rect(boxX + 1.05, boxY + 1.05, Math.max(10, boxW - 2.1), Math.max(4, boxH - 2.1), 'S');
        } else if (layout.titleFrameStyle === 'top-bottom') {
          pdf.setFillColor(bdR, bdG, bdB);
          pdf.rect(boxX, boxY, boxW, 0.9, 'F');
          pdf.rect(boxX, boxY + boxH - 0.9, boxW, 0.9, 'F');
        } else if (layout.titleFrameStyle === 'accent-left') {
          pdf.setDrawColor(sfR, sfG, sfB);
          pdf.setLineWidth(0.28);
          pdf.roundedRect(boxX, boxY, boxW, boxH, 1.5, 1.5, 'S');
          pdf.setFillColor(bdR, bdG, bdB);
          pdf.rect(boxX, boxY, 1.8, boxH, 'F');
        } else if (layout.titleFrameStyle === 'underline') {
          if (layout.titleBgColor) {
            pdf.setDrawColor(sfR, sfG, sfB);
            pdf.setLineWidth(0.25);
            pdf.rect(boxX, boxY, boxW, boxH, 'S');
          }
          pdf.setFillColor(bdR, bdG, bdB);
          pdf.rect(boxX, boxY + boxH - 1.0, boxW, 1.0, 'F');
        }
      }

      const fontName = mapPdfFont(settings.titleFont);
      const fontStyle =
        settings.titleBold && settings.titleItalic
          ? 'bolditalic'
          : settings.titleBold
          ? 'bold'
          : settings.titleItalic
          ? 'italic'
          : 'normal';

      pdf.setFont(fontName, fontStyle);
      pdf.setFontSize(settings.titleFontSizePt);
      const [r, g, b] = hexToRgb(settings.titleColor);
      pdf.setTextColor(r, g, b);

      let anchorX = layout.effectiveLeftMm + layout.titlePaddingXmm;
      if (settings.titleAlign === 'center') {
        anchorX = layout.effectiveLeftMm + layout.contentWidthMm / 2;
      } else if (settings.titleAlign === 'right') {
        anchorX = layout.pageWidthMm - layout.margins.right - layout.titlePaddingXmm;
      }

      const maxTextWidthMm = Math.max(30, layout.contentWidthMm - layout.titlePaddingXmm * 2);
      const lines = pdf.splitTextToSize(layout.resolvedTitle, maxTextWidthMm) as string[];
      const capHeightMm = settings.titleFontSizePt * PT_TO_MM * 0.72;
      const textBlockHeightMm =
        Math.max(0, lines.length - 1) * layout.titleLineHeightMm + capHeightMm;
      const opticalOffsetMm =
        layout.titleFrameStyle === 'modern'
          ? 0.55
          : layout.titleFrameStyle === 'underline'
          ? -0.35
          : 0;
      const startY = layout.hasTitleBox
        ? boxY + (boxH - textBlockHeightMm) / 2 + capHeightMm + opticalOffsetMm
        : boxY + capHeightMm;

      lines.forEach((line, lIdx) => {
        pdf.text(line, anchorX, startY + lIdx * layout.titleLineHeightMm, {
          align: settings.titleAlign,
        });
      });
    }

    // 2. Render Dynamic Photo Grid (4x4 or 2x4)
    const gridStartY = layout.margins.top + layout.titleHeightMm + layout.titleSpacingMm;
    const [br, bg, bb] = hexToRgb(settings.borderColor);

    for (let rowIdx = 0; rowIdx < layout.rows; rowIdx++) {
      for (let colIdx = 0; colIdx < layout.cols; colIdx++) {
        const slotIdx = rowIdx * layout.cols + colIdx;
        const cellX = layout.effectiveLeftMm + colIdx * (layout.cellWidthMm + layout.gapMm);
        const cellY = gridStartY + rowIdx * (layout.cellHeightMm + layout.gapMm);

        const photoId = page.slots[slotIdx] ?? null;
        const photo = photoId ? photos[photoId] : null;

        if (photo) {
          const rendered = await renderEditedPhotoForExport(
            photo,
            layout.cellWidthMm,
            layout.cellHeightMm,
            layout.photoFitMode
          );

          const drawX = cellX + (layout.cellWidthMm - rendered.renderWidthMm) / 2;
          const drawY = cellY + (layout.cellHeightMm - rendered.renderHeightMm) / 2;
          const imgFormat = rendered.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';

          pdf.addImage(
            rendered.dataUrl,
            imgFormat,
            drawX,
            drawY,
            rendered.renderWidthMm,
            rendered.renderHeightMm,
            undefined,
            'FAST'
          );

          if (settings.borderEnabled && settings.borderThicknessMm > 0) {
            pdf.setDrawColor(br, bg, bb);
            pdf.setLineWidth(settings.borderThicknessMm);
            pdf.rect(drawX, drawY, rendered.renderWidthMm, rendered.renderHeightMm, 'S');
          }
        } else if (settings.showEmptySlotsOnExport) {
          pdf.setDrawColor(br, bg, bb);
          pdf.setLineWidth(Math.max(0.2, settings.borderThicknessMm));
          pdf.setLineDashPattern([1.5, 1.5], 0);
          pdf.rect(cellX, cellY, layout.cellWidthMm, layout.cellHeightMm, 'S');
          pdf.setLineDashPattern([], 0);
        }
      }
    }

    // 3. Optional Page Number Footer centered in content area
    if (settings.showPageNumbers) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      const footerY = layout.pageHeightMm - Math.max(4, layout.margins.bottom * 0.45);
      pdf.text(
        `Halaman ${pageIdx + 1} dari ${pages.length}`,
        layout.effectiveLeftMm + layout.contentWidthMm / 2,
        footerY,
        { align: 'center' }
      );
    }
  }

  return pdf.output('blob');
}
