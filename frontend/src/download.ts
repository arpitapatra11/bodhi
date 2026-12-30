// PDF and DOCX files of the notes. Both keep Hindi text readable.
export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function docxBlob(text: string): Promise<Blob> {
  const { Document, Packer, Paragraph, AlignmentType } = await import("docx");
  const children = text.split("\n").map((line) => new Paragraph({ text: line, alignment: AlignmentType.JUSTIFIED }));
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

// shortcut: pages are images, so PDF text cannot be selected; embed a Devanagari font in a PDF library if it must be
export function pdfBlob(text: string): Blob {
  const W = 1240, H = 1754, M = 110, LH = 42;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const font = () => { g.font = '28px Poppins, "Nirmala UI", sans-serif'; };
  font();
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > W - 2 * M) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  const per = Math.floor((H - 2 * M) / LH);
  const pages: string[] = [];
  for (let p = 0; p < lines.length; p += per) {
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#000"; font();
    lines.slice(p, p + per).forEach((l, i) => g.fillText(l, M, M + (i + 1) * LH));
    pages.push(atob(c.toDataURL("image/jpeg", 0.92).split(",")[1]));
  }
  return jpegPdf(pages, W, H);
}

// a minimal PDF with one full-page JPEG per page (strings hold one byte per character)
export function jpegPdf(pages: string[], w: number, h: number): Blob {
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`];
  const stream = (dict: string, data: string) => `<<${dict}/Length ${data.length}>>stream\n${data}\nendstream`;
  pages.forEach((jpg, i) => {
    const n = 3 + i * 3;
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`,
      stream("", "q 595 0 0 842 0 0 cm /I Do Q"),
      stream(`/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, jpg));
  });
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const pos = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return pos; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([Uint8Array.from(out, (ch) => ch.charCodeAt(0))], { type: "application/pdf" });
}
