import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function downloadReportCardPDF(reportCard, schoolConfig) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const schoolName = schoolConfig?.schoolName || 'Crestview Academy';
  const motto = schoolConfig?.motto || 'Knowledge, Character, Service';
  const address = schoolConfig?.address || 'Ikeja, Lagos State, Nigeria';

  // Navy Header Band
  doc.setFillColor(15, 35, 66);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(182, 141, 64);
  doc.rect(0, 34, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text(schoolName.toUpperCase(), 15, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Motto: ${motto}  |  ${address}`, 15, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('OFFICIAL STUDENT ACADEMIC REPORT CARD', 15, 29);

  // Student Metadata Grid
  const student = reportCard.studentId || {};
  const cls = reportCard.classId?.name || 'Class';
  const arm = reportCard.armId?.name || '';
  const session = reportCard.sessionId?.name || '2026/2027';
  const term = reportCard.termId?.name || 'First Term';

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', 15, 45);
  doc.setFont('helvetica', 'normal');
  doc.text(student.fullName || 'Student', 45, 45);

  doc.setFont('helvetica', 'bold');
  doc.text('Student ID:', 125, 45);
  doc.setFont('helvetica', 'normal');
  doc.text(student.studentId || '—', 152, 45);

  doc.setFont('helvetica', 'bold');
  doc.text('Class & Arm:', 15, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(`${cls}${arm ? ` ${arm}` : ''}`, 45, 52);

  doc.setFont('helvetica', 'bold');
  doc.text('Session / Term:', 125, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(`${session} · ${term}`, 152, 52);

  doc.setFont('helvetica', 'bold');
  doc.text('Overall Average:', 15, 59);
  doc.setFont('helvetica', 'normal');
  doc.text(`${reportCard.averageScore ?? 0}%`, 45, 59);

  if (reportCard.classPosition) {
    doc.setFont('helvetica', 'bold');
    doc.text('Class Position:', 125, 59);
    doc.setFont('helvetica', 'normal');
    doc.text(`${reportCard.classPosition} of ${reportCard.classSize || '—'}`, 152, 59);
  }

  // Subject Results Table
  const rows = (reportCard.resultsSnapshot || []).map((r, idx) => [
    String(idx + 1),
    r.subjectName,
    String(r.caScore),
    String(r.testScore),
    String(r.examScore),
    String(r.totalScore),
    r.grade,
    r.remark,
  ]);

  autoTable(doc, {
    startY: 66,
    head: [['#', 'Subject', 'CA (20)', 'Test (20)', 'Exam (60)', 'Total (100)', 'Grade', 'Remark']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 35, 66],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 9,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'center', fontStyle: 'bold' },
    },
  });

  const finalY = (doc.lastAutoTable?.finalY || 140) + 8;
  const att = reportCard.attendanceSummary || {};

  // Attendance & Summary Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(15, finalY, 180, 18, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ATTENDANCE SUMMARY', 19, finalY + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `School Days: ${att.totalDays || 0}   |   Present: ${att.present || 0}   |   Absent: ${att.absent || 0}   |   Late: ${att.late || 0}   |   Attendance Rate: ${att.percentage ?? 100}%`,
    19,
    finalY + 13
  );

  // Comments & Resumption
  let y = finalY + 26;
  doc.setFont('helvetica', 'bold');
  doc.text("Class Teacher's Comment:", 15, y);
  doc.setFont('helvetica', 'normal');
  const teacherLines = doc.splitTextToSize(reportCard.teacherComment || 'Good progress this term.', 175);
  doc.text(teacherLines, 15, y + 5);

  y += 8 + teacherLines.length * 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text("Principal's Remarks:", 15, y);
  doc.setFont('helvetica', 'normal');
  const principalLines = doc.splitTextToSize(reportCard.principalComment || 'Keep striving for excellence.', 175);
  doc.text(principalLines, 15, y + 5);

  y += 10 + principalLines.length * 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text(`Promotion Status: ${reportCard.promotionStatus || 'Promoted'}`, 15, y);
  doc.text(`Next Term Resumption: ${reportCard.nextTermResumptionDate || 'TBA'}`, 125, y);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated electronically by ${schoolName} School Portal`,
    15,
    285
  );

  const safeName = (student.fullName || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${safeName}_${term.replace(/\s+/g, '_')}_Report_Card.pdf`);
}

export function exportRowsToExcel(rows, sheetName, fileName) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, fileName);
}
