const JSZip = require('jszip');

async function docx(extra = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    ['Skills: React, JavaScript', 'Education', 'Fixture University', 'Projects', 'Synthetic portfolio', 'Experience', 'Student developer']
      .map(text => '<w:p><w:r><w:t>' + text + '</w:t></w:r></w:p>').join('') + '</w:body></w:document>');
  for (const [name, value] of Object.entries(extra)) zip.file(name, value);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function pdf(text = 'Skills: JavaScript and React') {
  const stream = 'BT /F1 12 Tf 20 100 Td (' + text + ') Tj ET';
  let data = '%PDF-1.4\n';
  const offsets = [];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(data.length).padStart(10, '0') + ' 00000 n \n');
    data += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  }
  const xref = data.length;
  data += 'xref\n0 6\n0000000000 65535 f \n' + offsets.join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(data);
}
module.exports = { pdf, docx };
