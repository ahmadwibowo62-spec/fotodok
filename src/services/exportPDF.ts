import { jsPDF } from 'jspdf';
import { PAPER_DIMENSIONS_MM, ProjectDocument, TitleFontFamily } from '../types/document';
import { renderEditedPhotoForExport } from '../utils/imageProcessor';
import { computePageLayout, resolvePageConfig } from '../utils/layoutEngine';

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

    // 1. Render crisp vector Title aligned within contentWidthMm (respecting effectiveLeftMm)
    if (layout.hasTitle) {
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

      let anchorX = layout.effectiveLeftMm;
      if (settings.titleAlign === 'center') {
        anchorX = layout.effectiveLeftMm + layout.contentWidthMm / 2;
      } else if (settings.titleAlign === 'right') {
        anchorX = layout.pageWidthMm - layout.margins.right;
      }

      const lines = pdf.splitTextToSize(layout.resolvedTitle, layout.contentWidthMm) as string[];
      const startY = layout.margins.top + layout.titleLineHeightMm * 0.78;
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
