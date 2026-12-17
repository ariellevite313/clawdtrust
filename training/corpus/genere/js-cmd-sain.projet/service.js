export async function construireExport65(code) {
  return execFile('convert', [String(code), 'out.png']);
}
