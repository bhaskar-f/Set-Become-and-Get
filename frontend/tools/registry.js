/* The list of file tools. Read by build.js (to make one page per tool) and by the browser (hub search,
   "recently used", links between tools). Adding a tool: add an entry here, a panel in tools/panels/,
   a module in tools/modules/ and its text in page-i18n.js.

   BASE is where the tools live. Today that is www.setbget.in/tools; when they move to their own
   subdomain (tools.setbget.in) it becomes "" and every link follows. */
(function (root) {
  const BASE = "/tools";
  const CATEGORIES = [
    { id: "image", nameKey: "catImage" },
    { id: "pdf", nameKey: "catPdf" },
    { id: "other", nameKey: "catOther" },
  ];
  // icon: the inside of a 48 × 48 line drawing.
  const TOOLS = [
    {
      slug: "photo-resize", category: "image", legacyHash: "resize",
      nameKey: "toolPhotoResize", blurbKey: "toolPhotoResizeBlurb",
      title: "Photo and signature resizer for job applications",
      description: "Resize your photo or signature to the exact pixel size and KB range a government job form asks for. Free, and your files never leave your device.",
      keywords: "photo resize signature resize kb ssc photo 20 50 kb",
      icon: '<rect x="8" y="6" width="32" height="36" rx="3"></rect><circle cx="24" cy="20" r="6"></circle><path d="M14 36c2-6 18-6 20 0"></path>',
    },
    {
      slug: "convert-image", category: "image", legacyHash: "convert",
      nameKey: "toolConvertImage", blurbKey: "toolConvertImageBlurb",
      title: "Convert images between JPG, PNG and WEBP",
      description: "Change a picture to JPG, PNG or WEBP in your browser. Free, no sign-up, and the image is never uploaded.",
      keywords: "jpg png webp convert image format",
      icon: '<path d="M8 18h26l-6-6M40 30H14l6 6"></path>',
    },
    {
      slug: "thumb-resize", category: "image", base: "photo-resize",
      nameKey: "toolThumbResize", blurbKey: "toolThumbResizeBlurb",
      title: "Thumb impression resizer for job applications",
      description: "Resize your left thumb impression to the pixel size and KB range a bank or government job form asks for. Free, and the picture stays on your device.",
      keywords: "thumb impression resize left thumb ibps thumb 240 240 kb",
      icon: '<path d="M24 6c-8 0-13 6-13 14v8c0 8 5 14 13 14s13-6 13-14v-8c0-8-5-14-13-14z"></path><path d="M18 22c0-4 3-7 6-7s6 3 6 7v6M24 22v12M18 28v4"></path>',
    },
    {
      slug: "resize-image", category: "image",
      nameKey: "toolResizeImage", blurbKey: "toolResizeImageBlurb",
      title: "Resize an image in pixels, cm or KB",
      description: "Change a picture's size in pixels or centimetres, keep its shape, and make it smaller than a KB limit. Free, and the image is never uploaded.",
      keywords: "resize image cm to pixel reduce image size kb image resizer",
      icon: '<rect x="6" y="14" width="22" height="28" rx="2"></rect><path d="M22 6h20v20M42 6L30 18"></path>',
    },
    {
      slug: "edit-image", category: "image", uses: ["pages"],
      nameKey: "toolEditImage", blurbKey: "toolEditImageBlurb",
      title: "Crop, rotate and flip an image online",
      description: "Crop a picture, turn it upright, flip it or make it black and white, then save it as JPG or PNG. Free, and the image stays on your device.",
      keywords: "crop image rotate photo flip image black and white grayscale",
      icon: '<path d="M14 6v28h28M6 14h28v28"></path>',
    },
    {
      slug: "set-dpi", category: "image",
      nameKey: "toolSetDpi", blurbKey: "toolSetDpiBlurb",
      title: "Change image DPI to 200 or 300 without losing quality",
      description: "Set the DPI of a JPG or PNG to 200, 300 or any value that a form asks for. The pixels are not changed. Free, and the image is never uploaded.",
      keywords: "change dpi 200 dpi 300 dpi photo dpi converter",
      icon: '<rect x="6" y="8" width="36" height="32" rx="3"></rect><path d="M14 30V18h3a6 6 0 0 1 0 12zM27 30V18M35 18v12"></path>',
    },
    {
      slug: "photo-name-date", category: "image",
      nameKey: "toolPhotoNameDate", blurbKey: "toolPhotoNameDateBlurb",
      title: "Add name and date to a photo for SSC and other forms",
      description: "Put your name and the date the photo was taken in a white strip below your photo, as some exam forms ask, at the right size and KB range. Free and private.",
      keywords: "name and date on photo ssc photo with name date photo",
      icon: '<rect x="10" y="6" width="28" height="36" rx="2"></rect><circle cx="24" cy="17" r="5"></circle><path d="M16 28c2-4 14-4 16 0M10 32h28M15 37h18"></path>',
    },
    {
      slug: "photo-signature-join", category: "image",
      nameKey: "toolPhotoSignJoin", blurbKey: "toolPhotoSignJoinBlurb",
      title: "Join photo and signature in one image",
      description: "Put your photo and signature together in one picture, one below the other or side by side, at the size and KB range a form asks for. Free and private.",
      keywords: "photo and signature together combine photo signature one image",
      icon: '<rect x="12" y="4" width="24" height="24" rx="2"></rect><circle cx="24" cy="13" r="4"></circle><path d="M17 24c2-3 12-3 14 0"></path><rect x="8" y="32" width="32" height="12" rx="2"></rect><path d="M13 40c3-4 5-4 6-1s3 2 5-1 4-2 7 0"></path>',
    },
    {
      slug: "merge-pdf", category: "pdf", legacyHash: "pdf",
      nameKey: "toolMergePdf", blurbKey: "toolMergePdfBlurb",
      title: "Merge PDFs and photos into one PDF",
      description: "Join certificates, marksheets and photos into a single PDF, in the order you choose. Free, and nothing is uploaded.",
      keywords: "merge pdf combine join images to pdf jpg to pdf make one pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M16 24h16M16 31h16M24 19v17"></path>',
    },
    {
      slug: "compress-pdf", category: "pdf", legacyHash: "compress",
      nameKey: "toolCompressPdf", blurbKey: "toolCompressPdfBlurb",
      title: "Compress a PDF under 100, 200 or 500 KB",
      description: "Make a PDF small enough for an application form's upload limit. Text and links are kept when possible. Free, and the file stays on your device.",
      keywords: "compress pdf reduce size under 200 kb 100 kb 500 kb 1 mb",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M24 18v14M18 26l6 6 6-6"></path>',
    },
    {
      slug: "split-pdf", category: "pdf",
      nameKey: "toolSplitPdf", blurbKey: "toolSplitPdfBlurb",
      title: "Split a PDF or take out the pages you need",
      description: "Take pages out of a PDF, or split it into one file per page or per few pages. Free, works offline, and the PDF never leaves your device.",
      keywords: "split pdf extract pages separate pages remove pages from pdf",
      icon: '<path d="M8 6h14l6 6v12H8zM20 24h14l6 6v12H20z"></path>',
    },
    {
      slug: "organize-pdf", category: "pdf",
      nameKey: "toolOrganizePdf", blurbKey: "toolOrganizePdfBlurb",
      title: "Reorder, rotate or delete PDF pages",
      description: "Put the pages of a PDF in the right order, turn sideways pages upright and remove pages you do not need. Free, and nothing is uploaded.",
      keywords: "rotate pdf reorder pages delete pages organize pdf arrange",
      icon: '<rect x="6" y="8" width="14" height="18" rx="2"></rect><rect x="28" y="22" width="14" height="18" rx="2"></rect><path d="M24 12h10l-4-4M24 36H14l4 4"></path>',
    },
    {
      slug: "pdf-to-jpg", category: "pdf",
      nameKey: "toolPdfToJpg", blurbKey: "toolPdfToJpgBlurb",
      title: "PDF to JPG: save PDF pages as pictures",
      description: "Turn each page of a PDF into a JPG or PNG picture, for forms that only accept images. Free, and the PDF is never uploaded.",
      keywords: "pdf to jpg pdf to image pdf to png convert pdf page to photo",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><circle cx="20" cy="22" r="3"></circle><path d="M14 36l8-8 5 5 4-4 5 7"></path>',
    },
    {
      slug: "sign-pdf", category: "pdf",
      nameKey: "toolSignPdf", blurbKey: "toolSignPdfBlurb",
      title: "Sign a PDF with your signature, free and private",
      description: "Draw your signature, use a photo of it or type your name, and place it on any page of a PDF. Free, and your signature stays on your device.",
      keywords: "sign pdf add signature to pdf e sign put signature on pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M15 34c3-6 5-6 6-2s3 4 5 0 3-3 7 0"></path>',
    },
    {
      slug: "fill-pdf", category: "pdf",
      nameKey: "toolFillPdf", blurbKey: "toolFillPdfBlurb",
      title: "Fill in a PDF form in your browser",
      description: "Type into the boxes of a fillable PDF form, tick its checkboxes and save it, with an option to lock the answers. Free, and nothing is uploaded.",
      keywords: "fill pdf form fillable pdf type on pdf form",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><rect x="15" y="20" width="18" height="6" rx="1"></rect><path d="M15 33h4l2 3 5-6"></path>',
    },
    {
      slug: "edit-pdf", category: "pdf",
      nameKey: "toolEditPdf", blurbKey: "toolEditPdfBlurb",
      title: "Add text, page numbers or a watermark to a PDF",
      description: "Write text anywhere on a PDF page, number the pages or add a watermark, in English, Hindi or Bengali. Free, and the file stays on your device.",
      keywords: "edit pdf add text to pdf page numbers watermark write on pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M17 22h14M24 22v14"></path>',
    },
    {
      slug: "redact-pdf", category: "pdf",
      nameKey: "toolRedactPdf", blurbKey: "toolRedactPdfBlurb",
      title: "Hide parts of a PDF before you share it",
      description: "Black out your Aadhaar number, phone or address on a PDF. The hidden text is removed from the file, not just covered. Free and private.",
      keywords: "redact pdf hide aadhaar number black out text mask pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><rect x="15" y="19" width="18" height="6" fill="currentColor"></rect><path d="M15 31h18M15 36h10"></path>',
    },
    {
      slug: "age-calculator", category: "other", legacyHash: "age",
      nameKey: "toolAge", blurbKey: "toolAgeBlurb",
      title: "Age calculator for exam cut-off dates",
      description: "Find your exact age in years, months and days on the cut-off date of a recruitment notice, and check it against the age limit.",
      keywords: "age calculator cut off date age limit years months days",
      icon: '<rect x="8" y="10" width="32" height="30" rx="3"></rect><path d="M8 18h32M16 6v8M32 6v8"></path>',
    },
  ];
  const url = (slug) => `${BASE}/${slug ? `${slug}/` : ""}`;
  const api = { BASE, CATEGORIES, TOOLS, url, find: (slug) => TOOLS.find((tool) => tool.slug === slug) || null };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SetBGetToolList = api;
})(typeof window === "undefined" ? globalThis : window);
