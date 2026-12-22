import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatPaymentMethod, formatTransport, invoiceStatusLabel, receiptStatusLabel } from './financeHelpers.js';

function pdfNaira(val) {
  const n = Number(val || 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}NGN ${Math.abs(n).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadInvoicePDF(invoice, schoolConfig) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const schoolName = schoolConfig?.schoolName || 'Crestview Academy';
  const motto = schoolConfig?.motto || 'Knowledge, Character, Service';
  const address = schoolConfig?.address || 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria';
  const phone = schoolConfig?.phone || '';
  const email = schoolConfig?.email || '';

  // Header band matching ReportCard PDF
  doc.setFillColor(10, 92, 54);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(182, 141, 64);
  doc.rect(0, 36, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text(schoolName.toUpperCase(), 15, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Motto: ${motto}  |  ${address}`, 15, 21);
  if (phone || email) {
    doc.text(`${phone}${phone && email ? '  |  ' : ''}${email}`, 15, 26);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('OFFICIAL STUDENT FEE INVOICE', 15, 32);

  const studentName = invoice.snapshotStudentName || invoice.studentId?.fullName || 'Student';
  const studentCode = invoice.snapshotStudentId || invoice.studentId?.studentId || '—';
  const className = `${invoice.snapshotClassName || invoice.classId?.name || ''}${invoice.snapshotArmName ? ` ${invoice.snapshotArmName}` : ''}`;
  const sessionTerm = `${invoice.snapshotSessionName || invoice.sessionId?.name || ''} · ${invoice.snapshotTermName || invoice.termId?.name || ''}`;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Reference:', 15, 47);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.invoiceNumber || '—', 52, 47);

  doc.setFont('helvetica', 'bold');
  doc.text('Status:', 130, 47);
  doc.setFont('helvetica', 'normal');
  doc.text(invoiceStatusLabel(invoice.status).toUpperCase(), 150, 47);

  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', 15, 54);
  doc.setFont('helvetica', 'normal');
  doc.text(studentName, 52, 54);

  doc.setFont('helvetica', 'bold');
  doc.text('Admission No.:', 130, 54);
  doc.setFont('helvetica', 'normal');
  doc.text(studentCode, 158, 54);

  doc.setFont('helvetica', 'bold');
  doc.text('Class:', 15, 61);
  doc.setFont('helvetica', 'normal');
  doc.text(className || '—', 52, 61);

  doc.setFont('helvetica', 'bold');
  doc.text('Session / Term:', 130, 61);
  doc.setFont('helvetica', 'normal');
  doc.text(sessionTerm, 158, 61);

  if (invoice.dueDate) {
    doc.setFont('helvetica', 'bold');
    doc.text('Due Date:', 15, 68);
    doc.setFont('helvetica', 'normal');
    doc.text(String(invoice.dueDate), 52, 68);
  }

  const bodyRows = (invoice.lineItems || []).map((item, idx) => [
    String(idx + 1),
    item.description || item.name || 'Fee Item',
    String(item.category || 'fee').toUpperCase(),
    pdfNaira(item.amount),
  ]);

  if (Number(invoice.transportationAmount || 0) > 0) {
    bodyRows.push([
      String(bodyRows.length + 1),
      `School Transportation (${formatTransport(invoice.transportationOption)})`,
      'TRANSPORT',
      pdfNaira(invoice.transportationAmount),
    ]);
  }

  for (const adj of invoice.adjustments || []) {
    bodyRows.push([
      String(bodyRows.length + 1),
      `${adj.label} (${adj.type === 'additional_charge' ? 'Additional Charge' : adj.type === 'exemption' ? 'Exemption' : 'Discount'})`,
      'ADJUSTMENT',
      pdfNaira(adj.amount),
    ]);
  }

  autoTable(doc, {
    startY: 75,
    head: [['#', 'Fee Description', 'Category', 'Amount']],
    body: bodyRows,
    theme: 'grid',
    headStyles: {
      fillColor: [10, 92, 54],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'center', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 42 },
    },
  });

  const y = (doc.lastAutoTable?.finalY || 130) + 8;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(243, 248, 244);
  doc.rect(115, y, 80, 32, 'FD');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Total Expected:', 119, y + 8);
  doc.text(pdfNaira(invoice.totalExpected), 191, y + 8, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('Previous Payments:', 119, y + 16);
  doc.text(pdfNaira(invoice.amountPaid), 191, y + 16, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(10, 92, 54);
  doc.text('Outstanding Balance:', 119, y + 25);
  doc.text(pdfNaira(invoice.balance), 191, y + 25, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (invoice.notes) {
    const noteLines = doc.splitTextToSize(`Notes: ${invoice.notes}`, 92);
    doc.text(noteLines, 15, y + 8);
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated electronically by ${schoolName} School Management Portal`, 15, 285);

  const safeName = studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${invoice.invoiceNumber || 'Invoice'}_${safeName}.pdf`);
}

export function downloadReceiptPDF(receipt, schoolConfig) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const school = receipt.snapshotSchool || schoolConfig || {};
  const schoolName = school.schoolName || 'Crestview Academy';
  const motto = school.motto || 'Knowledge, Character, Service';
  const address = school.address || 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria';
  const phone = school.phone || '';
  const email = school.email || '';

  doc.setFillColor(10, 92, 54);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(182, 141, 64);
  doc.rect(0, 36, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text(schoolName.toUpperCase(), 15, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Motto: ${motto}  |  ${address}`, 15, 21);
  if (phone || email) {
    doc.text(`${phone}${phone && email ? '  |  ' : ''}${email}`, 15, 26);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('OFFICIAL PAYMENT RECEIPT', 15, 32);

  const stu = receipt.snapshotStudent || {};
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Receipt Number:', 15, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(receipt.receiptNumber || '—', 52, 48);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Status:', 128, 48);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(
    receipt.paymentStatus === 'paid' ? 5 : receipt.paymentStatus === 'reversed' ? 190 : 180,
    receipt.paymentStatus === 'paid' ? 150 : receipt.paymentStatus === 'reversed' ? 18 : 83,
    receipt.paymentStatus === 'paid' ? 105 : receipt.paymentStatus === 'reversed' ? 60 : 9
  );
  doc.text(receiptStatusLabel(receipt.paymentStatus), 160, 48);
  doc.setTextColor(15, 23, 42);

  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', 15, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(stu.fullName || 'Student', 52, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('Admission No.:', 128, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(stu.studentId || '—', 160, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('Class:', 15, 62);
  doc.setFont('helvetica', 'normal');
  doc.text(`${stu.className || ''}${stu.armName ? ` ${stu.armName}` : ''}`, 52, 62);

  doc.setFont('helvetica', 'bold');
  doc.text('Session / Term:', 128, 62);
  doc.setFont('helvetica', 'normal');
  doc.text(`${receipt.sessionName || ''} · ${receipt.termName || ''}`, 160, 62);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Date:', 15, 69);
  doc.setFont('helvetica', 'normal');
  doc.text(receipt.paymentDate || '—', 52, 69);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Method:', 128, 69);
  doc.setFont('helvetica', 'normal');
  doc.text(formatPaymentMethod(receipt.paymentMethod), 160, 69);

  if (receipt.invoiceNumber) {
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice Ref.:', 15, 76);
    doc.setFont('helvetica', 'normal');
    doc.text(receipt.invoiceNumber, 52, 76);
  }
  if (receipt.transactionReference) {
    doc.setFont('helvetica', 'bold');
    doc.text('Transaction Ref.:', 128, 76);
    doc.setFont('helvetica', 'normal');
    doc.text(receipt.transactionReference, 160, 76);
  }

  autoTable(doc, {
    startY: 85,
    head: [['Description', 'Amount']],
    body: [
      [`Payment Purpose: ${receipt.purpose || 'School Fees'}`, pdfNaira(receipt.currentPayment)],
      ['Amount Expected', pdfNaira(receipt.amountExpected)],
      ['Previous Payments', pdfNaira(receipt.previousPayments)],
      ['Current Payment Received', pdfNaira(receipt.currentPayment)],
      ['Total Amount Paid', pdfNaira(receipt.totalAmountPaid)],
      ['Outstanding Balance', pdfNaira(receipt.outstandingBalance)],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [10, 92, 54],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9.5,
    },
    styles: {
      fontSize: 9.5,
      cellPadding: 3.5,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      1: { halign: 'right', cellWidth: 50, fontStyle: 'bold' },
    },
  });

  const y = (doc.lastAutoTable?.finalY || 140) + 10;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  if (receipt.description) {
    const descLines = doc.splitTextToSize(`Remarks: ${receipt.description}`, 180);
    doc.text(descLines, 15, y);
  }

  doc.setFontSize(8.5);
  doc.text(`Issued By: ${receipt.issuedByName || 'Bursary Office'}`, 15, y + 14);
  doc.text(
    `Issued On: ${receipt.issuedAt ? new Date(receipt.issuedAt).toLocaleString() : new Date().toLocaleString()}`,
    125,
    y + 14
  );

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`This is an official electronic receipt issued by ${schoolName}.`, 15, 285);

  const safeName = (stu.fullName || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${receipt.receiptNumber || 'Receipt'}_${safeName}.pdf`);
}
