/** Class-wise attendance summary as a PDF, made on the phone from GET /school/attendance/summary (jsPDF is loaded only when needed). */
export interface SummaryRow { name: string; idNo?: string; s: { PRESENT?: number; ABSENT?: number; PARTIAL?: number; total: number; percentage?: number } }

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function attendancePdf(o: { school?: string; group: string; kind: 'STUDENT' | 'STAFF'; from: string; to: string; rows: SummaryRow[] }): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const marked = o.rows.filter((r) => r.s.total);
  const avg = marked.length ? marked.reduce((a, r) => a + (r.s.percentage || 0), 0) / marked.length : null;
  const low = marked.filter((r) => (r.s.percentage || 0) < 75).length;
  const days = Math.max(0, ...marked.map((r) => r.s.total));

  // header band
  doc.setFillColor(20, 71, 230); doc.rect(0, 0, W, 74, 'F');
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
  doc.text(o.school || 'Attendance report', 40, 34);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text(`${o.kind === 'STUDENT' ? 'Class-wise attendance summary' : 'Staff attendance summary'} · ${o.group}`, 40, 54);
  doc.setFontSize(9); doc.text(`${fmt(o.from)} to ${fmt(o.to)}`, W - 40, 54, { align: 'right' });

  // KPI boxes
  const k = [[o.kind === 'STUDENT' ? 'Students' : 'Staff', String(o.rows.length)], ['Days marked', String(days)], ['Average attendance', avg === null ? '—' : avg.toFixed(1) + '%'], ['Below 75%', String(low)]];
  const bw = (W - 80 - 30) / 4;
  k.forEach(([l, v], i) => {
    const x = 40 + i * (bw + 10);
    doc.setFillColor(241, 245, 249); doc.roundedRect(x, 90, bw, 52, 6, 6, 'F');
    doc.setTextColor(100, 116, 139); doc.setFontSize(8.5); doc.text(l, x + 10, 106);
    doc.setTextColor(i === 3 && low ? 185 : 15, i === 3 && low ? 28 : 23, i === 3 && low ? 28 : 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(v, x + 10, 130);
    doc.setFont('helvetica', 'normal');
  });

  autoTable(doc, {
    startY: 160,
    head: [['#', o.kind === 'STUDENT' ? 'Adm. / Roll' : 'Staff ID', 'Name', 'Days', 'Present', 'Absent', 'One session', 'Attendance %']],
    body: o.rows.map((r, i) => [String(i + 1), r.idNo || '', r.name, r.s.total ? String(r.s.total) : '—', String(r.s.PRESENT || 0), String(r.s.ABSENT || 0), String(r.s.PARTIAL || 0), r.s.total ? `${r.s.percentage}%` : '—']),
    styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240], lineWidth: 0.5 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { cellWidth: 26, halign: 'right' }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (c) => {
      if (c.section === 'body' && c.column.index === 7) {
        const r = o.rows[c.row.index];
        if (r?.s.total) c.cell.styles.textColor = (r.s.percentage || 0) < 75 ? [185, 28, 28] : [21, 128, 61];
      }
    },
    margin: { left: 40, right: 40, bottom: 50 },
  });

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const H = doc.internal.pageSize.getHeight();
    doc.setFontSize(8); doc.setTextColor(148, 163, 184);
    doc.text('Attendance % counts the forenoon and afternoon of every day marked. Red = below 75%.', 40, H - 26);
    doc.text(`Generated ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · Page ${p} of ${pages}`, W - 40, H - 26, { align: 'right' });
  }
  return doc.output('blob');
}
