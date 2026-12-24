const CDN = "https://cdn.jsdelivr.net/npm/";
const xlsxLib = () => import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
const zipLib = async () => (await import(CDN + "jszip@3.10.1/+esm")).default;
export const LIMIT = 3500;

export async function readFile(file) {
  if (file.size > 20e6) throw new Error("File is larger than 20 MB");
  const ext = file.name.split(".").pop().toLowerCase();
  const buf = await file.arrayBuffer();
  if (ext === "pdf") {
    const pdf = await import(CDN + "pdfjs-dist@4.10.38/build/pdf.min.mjs");
    pdf.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    const doc = await pdf.getDocument({ data: buf }).promise;
    let out = "";
    for (let i = 1; i <= doc.numPages && out.length < LIMIT; i++)
      out += (await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str).join(" ") + "\n";
    return out;
  }
  if (ext === "docx") {
    const mammoth = (await import(CDN + "mammoth@1.11.0/+esm")).default;
    return (await mammoth.extractRawText({ arrayBuffer: buf })).value;
  }
  if (["xlsx", "xls", "ods"].includes(ext)) {
    const X = await xlsxLib(), wb = X.read(buf);
    return wb.SheetNames.map((n) => `# ${n}\n${X.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n");
  }
  if (["zip", "apk", "jar", "pptx"].includes(ext)) {
    const zip = await (await zipLib()).loadAsync(buf);
    return "Archive entries:\n" + Object.keys(zip.files).join("\n");
  }
  const bytes = new Uint8Array(buf);
  if (!bytes.subarray(0, 2000).includes(0)) return new TextDecoder().decode(bytes);
  const strings = new TextDecoder("latin1").decode(bytes.subarray(0, 100000)).match(/[ -~]{5,}/g) ?? [];
  const hex = [...bytes.subarray(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
  return `Binary file, ${file.size} bytes, type ${file.type || "unknown"}. First bytes: ${hex}\nReadable strings:\n${strings.join("\n")}`;
}

async function toBlob(name, text) {
  if (text instanceof Blob) return text;
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "pdf") {
    const { jsPDF } = await import(CDN + "jspdf@4.2.1/+esm");
    const doc = new jsPDF();
    doc.setFontSize(11);
    doc.splitTextToSize(text, 180).forEach((line, i) => {
      if (i && i % 55 === 0) doc.addPage();
      doc.text(line, 15, 15 + (i % 55) * 5);
    });
    return doc.output("blob");
  }
  if (ext === "docx") {
    const d = await import(CDN + "docx@9.5.1/+esm");
    const children = text.split("\n").map((line) => new d.Paragraph(line));
    return d.Packer.toBlob(new d.Document({ sections: [{ children }] }));
  }
  if (ext === "xlsx") {
    const X = await xlsxLib();
    return new Blob([X.write(X.read(text, { type: "string" }), { type: "array", bookType: "xlsx" })]);
  }
  if (ext === "zip") {
    const zip = new (await zipLib())();
    zip.file("content.txt", text);
    return zip.generateAsync({ type: "blob" });
  }
  return new Blob([text]);
}

export async function download(name, text) {
  name = name.replace(/[\\/:*?"<>|]/g, "_") || "zoxy.txt";
  const blob = await toBlob(name, text);
  if (window.ZoxyAndroid) {
    const reader = new FileReader();
    reader.onload = () => window.ZoxyAndroid.save(window.ZOXY_KEY, name, reader.result.split(",")[1] ?? "");
    return reader.readAsDataURL(blob);
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
