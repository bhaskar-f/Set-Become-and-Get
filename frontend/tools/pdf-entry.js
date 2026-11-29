// Bundled by build.js into /tools/pdf.js and loaded only when someone makes a PDF.
import { PDFDocument } from "pdf-lib";

window.SetBGetPDF = { PDFDocument };
