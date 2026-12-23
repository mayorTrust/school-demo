import crypto from 'crypto';
import mongoose from 'mongoose';
import { isMongoConnected } from '../db/connect.js';
import {
  AcademicSession,
  ClassArm,
  ClassModel,
  FeeStructure,
  Invoice,
  Parent,
  Payment,
  Receipt,
  Student,
  StudentFeeAdjustment,
  Term,
  TransportationConfig,
} from '../models/index.js';
import { logAudit } from './auditService.js';
import { getSchoolConfigDoc } from './gradingService.js';
import { notifyUsers } from './notificationService.js';

export function roundMoney(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function normalizeTransportOption(opt) {
  const v = String(opt || 'none').toLowerCase().trim();
  if (v === 'one_way' || v === 'one-way' || v === 'one way') return 'one_way';
  if (v === 'two_way' || v === 'two-way' || v === 'two way') return 'two_way';
  return 'none';
}

export function normalizeEnrollmentType(val) {
  const v = String(val || 'preexisting').toLowerCase().trim();
  if (
    v === 'newly_enrolled' ||
    v === 'newly-enrolled' ||
    v === 'newly enrolled' ||
    v === 'new'
  ) {
    return 'newly_enrolled';
  }
  return 'preexisting';
}

export async function findActiveFeeStructure({ classId, sessionId, termId, studentType = 'preexisting' }) {
  if (!classId || !sessionId || !termId) return null;
  const targetType = normalizeEnrollmentType(studentType);
  const candidates = await FeeStructure.find({
    classId,
    sessionId,
    termId,
    status: 'active',
  })
    .sort({ version: -1, createdAt: -1 })
    .lean();

  return (
    candidates.find((fs) => normalizeEnrollmentType(fs.studentType) === targetType) || null
  );
}

export function formatTransportLabel(opt) {
  const norm = normalizeTransportOption(opt);
  if (norm === 'one_way') return 'One-way';
  if (norm === 'two_way') return 'Two-way';
  return 'No Transport';
}

export function computeAgeFromDob(dob) {
  if (!dob) return null;
  const str = String(dob).trim();
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let birthYear;
  let birthMonth;
  let birthDay;
  if (ymd) {
    birthYear = Number(ymd[1]);
    birthMonth = Number(ymd[2]) - 1;
    birthDay = Number(ymd[3]);
  } else {
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return null;
    birthYear = parsed.getFullYear();
    birthMonth = parsed.getMonth();
    birthDay = parsed.getDate();
  }
  const today = new Date();
  let age = today.getFullYear() - birthYear;
  const m = today.getMonth() - birthMonth;
  if (m < 0 || (m === 0 && today.getDate() < birthDay)) {
    age--;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function withComputedAge(student) {
  if (!student) return student;
  const computed = computeAgeFromDob(student.dateOfBirth);
  return {
    ...student,
    age: computed !== null ? computed : student.age ?? null,
  };
}

export function deriveStudentNames({ firstName, lastName, fullName }) {
  const cleanFirst = String(firstName || '').trim();
  const cleanLast = String(lastName || '').trim();
  const cleanFull = String(fullName || '').trim();

  if (cleanFirst || cleanLast) {
    const derivedFull = `${cleanFirst} ${cleanLast}`.trim();
    return {
      firstName: cleanFirst,
      lastName: cleanLast,
      fullName: derivedFull || cleanFull,
    };
  }
  if (cleanFull) {
    const parts = cleanFull.split(/\s+/);
    return {
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' ') || '',
      fullName: cleanFull,
    };
  }
  return { firstName: '', lastName: '', fullName: '' };
}

/**
 * Executes a financial operation inside a MongoDB ACID transaction when supported
 * (replica set / Atlas). Falls back cleanly on standalone MongoDB or local JSON engine.
 */
export async function withFinancialTransaction(fn) {
  if (!isMongoConnected()) {
    return fn(null);
  }
  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    // Standalone MongoDB without replica set throws IllegalOperation / code 20
    const msg = String(err?.message || '');
    if (
      err?.code === 20 ||
      msg.includes('Transaction numbers are only allowed on a replica set') ||
      msg.includes('sessions are not supported')
    ) {
      return fn(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}

export async function generateUniqueRef(Model, field, prefix) {
  const year = new Date().getFullYear();
  const count = await Model.countDocuments();
  let seq = count + 1;
  for (let i = 0; i < 15; i++) {
    const candidate = `${prefix}-${year}-${String(seq + i).padStart(5, '0')}`;
    const exists = await Model.findOne({ [field]: candidate }).lean();
    if (!exists) return candidate;
  }
  return `${prefix}-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function resolvePeriod(sessionId, termId) {
  const [session, term] = await Promise.all([
    sessionId
      ? AcademicSession.findById(sessionId).lean()
      : AcademicSession.findOne({ isCurrent: true }).lean(),
    termId
      ? Term.findById(termId).lean()
      : Term.findOne({ isCurrent: true }).lean(),
  ]);
  return { session, term };
}

export async function getTransportConfigForPeriod(sessionId, termId) {
  if (!sessionId || !termId) return { oneWayAmount: 0, twoWayAmount: 0, description: 'School bus transportation service' };
  const doc = await TransportationConfig.findOne({ sessionId, termId }).lean();
  if (doc) return doc;
  return {
    sessionId,
    termId,
    oneWayAmount: 0,
    twoWayAmount: 0,
    description: 'School bus transportation service',
    isActive: true,
  };
}

export function getTransportCharge(transportationOption, transportConfig) {
  const opt = normalizeTransportOption(transportationOption);
  if (opt === 'one_way') return roundMoney(transportConfig?.oneWayAmount || 0);
  if (opt === 'two_way') return roundMoney(transportConfig?.twoWayAmount || 0);
  return 0;
}

export function computeFeeBreakdown({ feeItems = [], transportationOption = 'none', transportConfig = null, adjustments = [] }) {
  const lineItems = (Array.isArray(feeItems) ? feeItems : []).map((item) => ({
    id: item.id || crypto.randomUUID(),
    description: String(item.name || item.description || 'Fee Item').trim(),
    category: item.category || 'tuition',
    amount: roundMoney(item.amount || 0),
  }));

  const feeSubtotal = roundMoney(lineItems.reduce((sum, i) => sum + i.amount, 0));
  const tuitionSubtotal = roundMoney(
    lineItems.filter((i) => i.category === 'tuition').reduce((sum, i) => sum + i.amount, 0)
  );

  const normalizedTransport = normalizeTransportOption(transportationOption);
  const transportationAmount = getTransportCharge(normalizedTransport, transportConfig);

  const grossBeforeAdjustments = roundMoney(feeSubtotal + transportationAmount);
  const appliedAdjustments = [];
  let discountTotal = 0;
  let additionalChargeTotal = 0;

  for (const adj of Array.isArray(adjustments) ? adjustments : []) {
    if (adj.status && adj.status !== 'approved') continue;
    let base = grossBeforeAdjustments;
    if (adj.appliesTo === 'tuition') base = tuitionSubtotal;
    else if (adj.appliesTo === 'transportation') base = transportationAmount;

    const rawAmount =
      adj.amountType === 'percentage'
        ? roundMoney((base * Math.min(100, Math.max(0, Number(adj.amount || 0)))) / 100)
        : roundMoney(Math.max(0, Number(adj.amount || 0)));

    if (adj.type === 'additional_charge') {
      additionalChargeTotal = roundMoney(additionalChargeTotal + rawAmount);
      appliedAdjustments.push({
        adjustmentId: String(adj._id || adj.adjustmentId || ''),
        label: adj.label,
        type: adj.type,
        appliesTo: adj.appliesTo || 'total',
        amountType: adj.amountType || 'fixed',
        inputAmount: Number(adj.amount || 0),
        amount: rawAmount,
      });
    } else {
      // discount or exemption
      const effective = adj.type === 'exemption' && adj.amountType === 'percentage'
        ? rawAmount
        : rawAmount;
      discountTotal = roundMoney(discountTotal + effective);
      appliedAdjustments.push({
        adjustmentId: String(adj._id || adj.adjustmentId || ''),
        label: adj.label,
        type: adj.type,
        appliesTo: adj.appliesTo || 'total',
        amountType: adj.amountType || 'fixed',
        inputAmount: Number(adj.amount || 0),
        amount: -effective,
      });
    }
  }

  const totalExpected = roundMoney(
    Math.max(0, feeSubtotal + transportationAmount + additionalChargeTotal - discountTotal)
  );

  return {
    lineItems,
    feeSubtotal,
    transportationOption: normalizedTransport,
    transportationAmount,
    adjustments: appliedAdjustments,
    discountTotal,
    additionalChargeTotal,
    totalExpected,
  };
}

async function createOne(Model, data, txSession = null) {
  if (txSession && isMongoConnected()) {
    const [created] = await Model.create([data], { session: txSession });
    return created;
  }
  return Model.create(data);
}

export async function getInvoiceNetPaid(invoiceId, txSession = null) {
  if (!invoiceId) return 0;
  let query = Payment.find({ invoiceId });
  if (txSession && isMongoConnected()) query = query.session(txSession);
  const payments = await query.lean();
  const net = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  return roundMoney(Math.max(0, net));
}

export async function recalculateInvoiceFinancials(invoiceId, txSession = null) {
  if (!invoiceId) return null;
  let findQ = Invoice.findById(invoiceId);
  if (txSession && isMongoConnected()) findQ = findQ.session(txSession);
  const inv = await findQ.lean();
  if (!inv) return null;

  const amountPaid = await getInvoiceNetPaid(inv._id, txSession);
  const balance = roundMoney(Math.max(0, roundMoney(inv.totalExpected || 0) - amountPaid));

  let status = inv.status;
  if (status !== 'void') {
    if (status === 'draft' && amountPaid <= 0) {
      status = 'draft';
    } else if (roundMoney(inv.totalExpected || 0) > 0 && balance <= 0) {
      status = 'paid';
    } else if (amountPaid > 0) {
      status = 'partial';
    } else if (roundMoney(inv.totalExpected || 0) === 0 && status !== 'draft') {
      status = 'paid';
    } else {
      status = 'issued';
    }
  }

  const updateOpts = txSession && isMongoConnected() ? { new: true, session: txSession } : { new: true };
  const updated = await Invoice.findByIdAndUpdate(
    inv._id,
    { $set: { amountPaid, balance, status } },
    updateOpts
  );
  return updated;
}

export async function createOrRefreshStudentInvoice({
  studentId,
  sessionId,
  termId,
  feeStructure,
  issueNow = false,
  allowUpdateIssued = false,
  adminUser = null,
  req = null,
  notifyStudent = true,
}) {
  const student = await Student.findById(studentId).lean();
  if (!student) throw new Error('Student not found');

  const cls = await ClassModel.findById(student.classId).lean();
  const arm = student.armId ? await ClassArm.findById(student.armId).lean() : null;
  const { session, term } = await resolvePeriod(sessionId, termId);
  if (!session || !term) throw new Error('Active academic session and term are required');

  const studentEnrollmentType = normalizeEnrollmentType(student.enrollmentType);
  const targetType = feeStructure
    ? normalizeEnrollmentType(feeStructure.studentType)
    : studentEnrollmentType;

  const activeStructure =
    feeStructure ||
    (await findActiveFeeStructure({
      classId: student.classId,
      sessionId: session._id,
      termId: term._id,
      studentType: targetType,
    }));

  if (!activeStructure) return null;

  const [transportConfig, adjustments, existing] = await Promise.all([
    getTransportConfigForPeriod(session._id, term._id),
    StudentFeeAdjustment.find({
      studentId: student._id,
      sessionId: session._id,
      termId: term._id,
      status: 'approved',
    }).lean(),
    Invoice.findOne({
      studentId: student._id,
      sessionId: session._id,
      termId: term._id,
      status: { $ne: 'void' },
    }).lean(),
  ]);

  if (existing && existing.status !== 'draft' && !allowUpdateIssued) {
    return existing;
  }

  const breakdown = computeFeeBreakdown({
    feeItems: activeStructure.items || [],
    transportationOption: student.transportationOption || 'none',
    transportConfig,
    adjustments,
  });

  if (existing) {
    const netPaid = await getInvoiceNetPaid(existing._id);
    const balance = roundMoney(Math.max(0, breakdown.totalExpected - netPaid));
    let nextStatus = existing.status;
    if (issueNow && nextStatus === 'draft') {
      nextStatus = breakdown.totalExpected === 0 ? 'paid' : netPaid >= breakdown.totalExpected ? 'paid' : netPaid > 0 ? 'partial' : 'issued';
    } else if (nextStatus !== 'draft') {
      nextStatus = breakdown.totalExpected === 0 ? 'paid' : balance <= 0 ? 'paid' : netPaid > 0 ? 'partial' : 'issued';
    }

    const updated = await Invoice.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          classId: student.classId,
          armId: student.armId || null,
          feeStructureId: activeStructure._id,
          studentType: targetType,
          lineItems: breakdown.lineItems,
          feeSubtotal: breakdown.feeSubtotal,
          transportationOption: breakdown.transportationOption,
          transportationAmount: breakdown.transportationAmount,
          adjustments: breakdown.adjustments,
          discountTotal: breakdown.discountTotal,
          additionalChargeTotal: breakdown.additionalChargeTotal,
          totalExpected: breakdown.totalExpected,
          amountPaid: netPaid,
          balance,
          status: nextStatus,
          dueDate: existing.dueDate || activeStructure.dueDate || term.endDate || '',
          issuedAt: issueNow && !existing.issuedAt ? new Date().toISOString() : existing.issuedAt,
          issuedBy: issueNow && !existing.issuedBy ? adminUser?._id || null : existing.issuedBy,
          snapshotStudentName: student.fullName,
          snapshotStudentId: student.studentId,
          snapshotClassName: cls?.name || '',
          snapshotArmName: arm?.name || '',
          snapshotSessionName: session.name,
          snapshotTermName: term.name,
        },
      },
      { new: true }
    );

    if (issueNow && existing.status === 'draft' && notifyStudent) {
      await notifyInvoiceIssued(student, updated);
    }
    return updated;
  }

  const invoiceNumber = await generateUniqueRef(Invoice, 'invoiceNumber', 'INV');
  const initialStatus = issueNow
    ? breakdown.totalExpected === 0
      ? 'paid'
      : 'issued'
    : 'draft';

  const created = await Invoice.create({
    invoiceNumber,
    studentId: student._id,
    classId: student.classId,
    armId: student.armId || null,
    sessionId: session._id,
    termId: term._id,
    feeStructureId: activeStructure._id,
    studentType: targetType,
    lineItems: breakdown.lineItems,
    feeSubtotal: breakdown.feeSubtotal,
    transportationOption: breakdown.transportationOption,
    transportationAmount: breakdown.transportationAmount,
    adjustments: breakdown.adjustments,
    discountTotal: breakdown.discountTotal,
    additionalChargeTotal: breakdown.additionalChargeTotal,
    totalExpected: breakdown.totalExpected,
    amountPaid: 0,
    balance: breakdown.totalExpected,
    status: initialStatus,
    dueDate: activeStructure.dueDate || term.endDate || '',
    notes: activeStructure.notes || '',
    issuedAt: issueNow ? new Date().toISOString() : null,
    issuedBy: issueNow ? adminUser?._id || null : null,
    snapshotStudentName: student.fullName,
    snapshotStudentId: student.studentId,
    snapshotClassName: cls?.name || '',
    snapshotArmName: arm?.name || '',
    snapshotSessionName: session.name,
    snapshotTermName: term.name,
  });

  if (issueNow && notifyStudent) {
    await notifyInvoiceIssued(student, created);
  }

  if (adminUser) {
    await logAudit({
      user: adminUser,
      action: issueNow ? 'ISSUE_INVOICE' : 'GENERATE_DRAFT_INVOICE',
      resource: 'Invoice',
      resourceId: created._id,
      details: `${invoiceNumber} for ${student.fullName} (${student.studentId}) · ₦${created.totalExpected.toLocaleString()}`,
      req,
    });
  }

  return created;
}

export async function notifyInvoiceIssued(student, invoice) {
  try {
    const userIds = [];
    if (student?.userId) userIds.push(student.userId);
    const linkedParents = await Parent.find({ children: student._id, isActive: true }).lean();
    for (const p of linkedParents) {
      if (p.userId) userIds.push(p.userId);
    }
    if (userIds.length > 0) {
      await notifyUsers({
        userIds,
        title: `New Fee Invoice Issued (${invoice.invoiceNumber})`,
        message: `${invoice.snapshotSessionName} · ${invoice.snapshotTermName}: Total due ₦${roundMoney(invoice.totalExpected).toLocaleString('en-NG')}.`,
        type: 'finance',
        link: '/portal/student/finances',
      });
    }
  } catch {
    // non-fatal
  }
}

export async function generateClassInvoicesForTerm({
  classId,
  sessionId,
  termId,
  feeStructure = null,
  issueNow = false,
  allowUpdateIssued = false,
  adminUser = null,
  req = null,
}) {
  const { session, term } = await resolvePeriod(sessionId, termId);
  if (!session || !term) throw new Error('Academic session and term are required');

  const students = await Student.find({ classId, status: 'active' }).lean();
  const invoices = [];

  if (feeStructure) {
    const targetType = normalizeEnrollmentType(feeStructure.studentType);
    const matchingStudents = students.filter(
      (stu) => normalizeEnrollmentType(stu.enrollmentType) === targetType
    );
    for (const stu of matchingStudents) {
      const inv = await createOrRefreshStudentInvoice({
        studentId: stu._id,
        sessionId: session._id,
        termId: term._id,
        feeStructure,
        issueNow,
        allowUpdateIssued,
        adminUser,
        req,
      });
      if (inv) invoices.push(inv);
    }
    return invoices;
  }

  const activeStructures = await FeeStructure.find({
    classId,
    sessionId: session._id,
    termId: term._id,
    status: 'active',
  })
    .sort({ version: -1, createdAt: -1 })
    .lean();

  const byType = new Map();
  for (const fs of activeStructures) {
    const t = normalizeEnrollmentType(fs.studentType);
    if (!byType.has(t)) byType.set(t, fs);
  }

  if (byType.size === 0) {
    throw new Error('No active fee structure found for this class and academic term.');
  }

  for (const stu of students) {
    const stuType = normalizeEnrollmentType(stu.enrollmentType);
    const matchedStructure = byType.get(stuType);
    if (!matchedStructure) continue;
    const inv = await createOrRefreshStudentInvoice({
      studentId: stu._id,
      sessionId: session._id,
      termId: term._id,
      feeStructure: matchedStructure,
      issueNow,
      allowUpdateIssued,
      adminUser,
      req,
    });
    if (inv) invoices.push(inv);
  }
  return invoices;
}

/**
 * Automatically generates the current term invoice for a newly registered student
 * ONLY if an active fee structure exists for their class and enrollment type in the current session/term.
 */
export async function maybeGenerateInvoiceForNewStudent(student, adminUser = null, req = null) {
  try {
    if (!student?.classId || !student?.sessionId || !student?.currentTermId) return null;
    const activeStructure = await findActiveFeeStructure({
      classId: student.classId,
      sessionId: student.sessionId,
      termId: student.currentTermId,
      studentType: normalizeEnrollmentType(student.enrollmentType),
    });
    if (!activeStructure) return null;
    return await createOrRefreshStudentInvoice({
      studentId: student._id,
      sessionId: student.sessionId,
      termId: student.currentTermId,
      feeStructure: activeStructure,
      issueNow: true,
      allowUpdateIssued: false,
      adminUser,
      req,
      notifyStudent: true,
    });
  } catch (err) {
    console.warn('Auto invoice generation for new student skipped:', err.message);
    return null;
  }
}

export async function recordPaymentAndGenerateReceipt({
  studentId,
  invoiceId = null,
  sessionId = null,
  termId = null,
  purpose,
  purposeCategory = 'school_fees',
  amount,
  paymentMethod = 'bank_transfer',
  transactionReference = '',
  paymentDate,
  description = '',
  idempotencyKey = '',
  confirmDuplicate = false,
  adminUser,
  req = null,
}) {
  const numAmount = roundMoney(amount);
  if (!studentId) {
    const err = new Error('Student selection is required.');
    err.status = 400;
    throw err;
  }
  if (!(numAmount > 0)) {
    const err = new Error('Payment amount must be greater than zero.');
    err.status = 400;
    throw err;
  }
  const cleanDate = paymentDate ? String(paymentDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
  const cleanTxRef = String(transactionReference || '').trim();
  const cleanIdem = String(idempotencyKey || '').trim();

  return await withFinancialTransaction(async (txSession) => {
    const withSess = (q) => (txSession && isMongoConnected() ? q.session(txSession) : q);
    const updOpts = (extra = {}) => (txSession && isMongoConnected() ? { ...extra, session: txSession } : extra);

    const student = await withSess(Student.findById(studentId)).lean();
    if (!student) {
      const err = new Error('Selected student not found.');
      err.status = 404;
      throw err;
    }

    let invoice = null;
    if (invoiceId) {
      invoice = await withSess(Invoice.findById(invoiceId)).lean();
      if (!invoice) {
        const err = new Error('Selected invoice not found.');
        err.status = 404;
        throw err;
      }
      if (String(invoice.studentId) !== String(student._id)) {
        const err = new Error('Invoice does not belong to the selected student.');
        err.status = 400;
        throw err;
      }
      if (invoice.status === 'void') {
        const err = new Error('Cannot record payment against a void invoice.');
        err.status = 400;
        throw err;
      }
    }

    const { session, term } = await resolvePeriod(
      invoice?.sessionId || sessionId || student.sessionId,
      invoice?.termId || termId || student.currentTermId
    );
    if (!session || !term) {
      const err = new Error('No active academic session and term found.');
      err.status = 400;
      throw err;
    }

    // Duplicate protection
    if (cleanIdem) {
      const existingKey = await withSess(Payment.findOne({ idempotencyKey: cleanIdem })).lean();
      if (existingKey) {
        const err = new Error(`Duplicate submission prevented. Payment already recorded (${existingKey.paymentReference}).`);
        err.status = 409;
        throw err;
      }
    }

    if (cleanTxRef) {
      const dupRef = await withSess(Payment.findOne({
        studentId: student._id,
        transactionReference: cleanTxRef,
        entryType: 'payment',
        isReversed: false,
      })).lean();
      if (dupRef) {
        const err = new Error(
          `Duplicate transaction reference detected (${cleanTxRef}) for this student under ${dupRef.paymentReference}.`
        );
        err.status = 409;
        throw err;
      }
    }

    const resolvedPurpose = String(purpose || '').trim() || (invoice ? `Invoice ${invoice.invoiceNumber}` : 'School Payment');

    if (!confirmDuplicate) {
      const dupSame = await withSess(Payment.findOne({
        studentId: student._id,
        invoiceId: invoice?._id || null,
        amount: numAmount,
        paymentDate: cleanDate,
        paymentMethod,
        entryType: 'payment',
        isReversed: false,
      })).lean();
      if (dupSame) {
        const err = new Error(
          `A matching payment of ₦${numAmount.toLocaleString('en-NG')} on ${cleanDate} was already recorded (${dupSame.paymentReference}). Verify and confirm if this is a separate transaction.`
        );
        err.status = 409;
        err.code = 'POTENTIAL_DUPLICATE';
        throw err;
      }
    }

    // Invoice balance check & snapshots
    let expectedAmountSnapshot = numAmount;
    let previousPaidTotal = 0;
    let totalPaidAfter = numAmount;
    let balanceAfter = 0;
    let paymentStatus = 'recorded';

    if (invoice) {
      previousPaidTotal = await getInvoiceNetPaid(invoice._id, txSession);
      expectedAmountSnapshot = roundMoney(invoice.totalExpected || 0);
      const currentBalance = roundMoney(Math.max(0, expectedAmountSnapshot - previousPaidTotal));

      if (numAmount > currentBalance + 0.009) {
        const err = new Error(
          `Amount (₦${numAmount.toLocaleString('en-NG')}) exceeds the invoice remaining balance (₦${currentBalance.toLocaleString('en-NG')}).`
        );
        err.status = 400;
        throw err;
      }

      totalPaidAfter = roundMoney(previousPaidTotal + numAmount);
      balanceAfter = roundMoney(Math.max(0, expectedAmountSnapshot - totalPaidAfter));
      paymentStatus = balanceAfter <= 0 ? 'paid' : 'partial';
    }

    const [cls, arm, schoolConfig] = await Promise.all([
      ClassModel.findById(invoice?.classId || student.classId).lean(),
      student.armId ? ClassArm.findById(student.armId).lean() : null,
      getSchoolConfigDoc(),
    ]);

    const paymentReference = await generateUniqueRef(Payment, 'paymentReference', 'PAY');
    const receiptNumber = await generateUniqueRef(Receipt, 'receiptNumber', 'RCP');

    const payment = await createOne(Payment, {
      paymentReference,
      transactionReference: cleanTxRef,
      idempotencyKey: cleanIdem,
      studentId: student._id,
      classId: invoice?.classId || student.classId,
      sessionId: session._id,
      termId: term._id,
      invoiceId: invoice?._id || null,
      purpose: resolvedPurpose,
      purposeCategory: purposeCategory || 'school_fees',
      entryType: 'payment',
      isReversed: false,
      amount: numAmount,
      paymentMethod,
      paymentDate: cleanDate,
      description: String(description || '').trim(),
      expectedAmountSnapshot,
      previousPaidTotal,
      totalPaidAfter,
      balanceAfter,
      recordedBy: adminUser._id,
      recordedByName: adminUser.fullName || 'Administrator',
      snapshotStudentName: student.fullName,
      snapshotStudentId: student.studentId,
      snapshotClassName: cls?.name || '',
      snapshotSessionName: session.name,
      snapshotTermName: term.name,
    }, txSession);

    let updatedInvoice = null;
    if (invoice) {
      // Ensure draft invoice moves to issued/partial/paid once money is received
      if (invoice.status === 'draft') {
        await Invoice.findByIdAndUpdate(
          invoice._id,
          { $set: { status: 'issued', issuedAt: new Date().toISOString(), issuedBy: adminUser._id } },
          updOpts()
        );
      }
      updatedInvoice = await recalculateInvoiceFinancials(invoice._id, txSession);
    }

    const receipt = await createOne(Receipt, {
      receiptNumber,
      paymentId: payment._id,
      invoiceId: invoice?._id || null,
      studentId: student._id,
      classId: invoice?.classId || student.classId,
      sessionId: session._id,
      termId: term._id,
      snapshotSchool: {
        schoolName: schoolConfig?.schoolName || 'Crestview Academy',
        motto: schoolConfig?.motto || 'Knowledge, Character, Service',
        email: schoolConfig?.email || '',
        phone: schoolConfig?.phone || '',
        address: schoolConfig?.address || '',
      },
      snapshotStudent: {
        fullName: student.fullName,
        studentId: student.studentId,
        className: cls?.name || '',
        armName: arm?.name || '',
      },
      invoiceNumber: invoice?.invoiceNumber || '',
      sessionName: session.name,
      termName: term.name,
      purpose: payment.purpose,
      paymentMethod: payment.paymentMethod,
      paymentDate: payment.paymentDate,
      transactionReference: payment.transactionReference,
      description: payment.description,
      amountExpected: expectedAmountSnapshot,
      previousPayments: previousPaidTotal,
      currentPayment: numAmount,
      totalAmountPaid: totalPaidAfter,
      outstandingBalance: balanceAfter,
      paymentStatus,
      issuedBy: adminUser._id,
      issuedByName: adminUser.fullName || 'Administrator',
      issuedAt: new Date().toISOString(),
    }, txSession);

    await logAudit({
      user: adminUser,
      action: 'RECORD_PAYMENT',
      resource: 'Payment',
      resourceId: payment._id,
      details: `${paymentReference} / ${receiptNumber} · ${student.fullName} · ₦${numAmount.toLocaleString('en-NG')} (${payment.purpose})`,
      req,
    });

    // Notify student & parents
    const userIds = [student.userId].filter(Boolean);
    const linkedParents = await Parent.find({ children: student._id, isActive: true }).lean();
    for (const p of linkedParents) {
      if (p.userId) userIds.push(p.userId);
    }
    if (userIds.length > 0) {
      await notifyUsers({
        userIds,
        title: `Payment Receipt Ready (${receiptNumber})`,
        message: `Payment of ₦${numAmount.toLocaleString('en-NG')} recorded for ${payment.purpose}. Remaining balance: ₦${balanceAfter.toLocaleString('en-NG')}.`,
        type: 'finance',
        link: '/portal/student/finances',
      });
    }

    return { payment, receipt, invoice: updatedInvoice };
  });
}

export async function reversePaymentTransaction({ paymentId, reason, adminUser, req = null }) {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    const err = new Error('A reversal reason is required for the financial audit trail.');
    err.status = 400;
    throw err;
  }

  return await withFinancialTransaction(async (txSession) => {
    const withSess = (q) => (txSession && isMongoConnected() ? q.session(txSession) : q);
    const updOpts = (extra = {}) => (txSession && isMongoConnected() ? { ...extra, session: txSession } : extra);

    const original = await withSess(Payment.findById(paymentId)).lean();
    if (!original) {
      const err = new Error('Payment record not found.');
      err.status = 404;
      throw err;
    }
    if (original.entryType === 'reversal') {
      const err = new Error('A reversal transaction cannot itself be reversed.');
      err.status = 400;
      throw err;
    }
    if (original.isReversed) {
      const err = new Error('This payment has already been reversed.');
      err.status = 409;
      throw err;
    }

    const revRef = await generateUniqueRef(Payment, 'paymentReference', 'REV');
    const nowIso = new Date().toISOString();

    const reversal = await createOne(Payment, {
      paymentReference: revRef,
      transactionReference: original.transactionReference ? `REV-${original.transactionReference}` : '',
      studentId: original.studentId,
      classId: original.classId,
      sessionId: original.sessionId,
      termId: original.termId,
      invoiceId: original.invoiceId || null,
      purpose: `Reversal: ${original.purpose}`,
      purposeCategory: original.purposeCategory,
      entryType: 'reversal',
      reversesPaymentId: original._id,
      isReversed: false,
      reversalReason: cleanReason,
      reversedBy: adminUser._id,
      reversedByName: adminUser.fullName || 'Administrator',
      reversedAt: nowIso,
      amount: -Math.abs(roundMoney(original.amount)),
      paymentMethod: original.paymentMethod,
      paymentDate: nowIso.slice(0, 10),
      description: `Reversal of ${original.paymentReference}: ${cleanReason}`,
      recordedBy: adminUser._id,
      recordedByName: adminUser.fullName || 'Administrator',
      snapshotStudentName: original.snapshotStudentName,
      snapshotStudentId: original.snapshotStudentId,
      snapshotClassName: original.snapshotClassName,
      snapshotSessionName: original.snapshotSessionName,
      snapshotTermName: original.snapshotTermName,
    }, txSession);

    // Preserve original payment permanently; only flag it as reversed with audit metadata
    await Payment.findByIdAndUpdate(
      original._id,
      {
        $set: {
          isReversed: true,
          reversalReason: cleanReason,
          reversedBy: adminUser._id,
          reversedByName: adminUser.fullName || 'Administrator',
          reversedAt: nowIso,
        },
      },
      updOpts()
    );

    // Mark original receipt status as reversed (without deleting it)
    await Receipt.findOneAndUpdate(
      { paymentId: original._id },
      { $set: { paymentStatus: 'reversed' } },
      updOpts()
    );

    let updatedInvoice = null;
    if (original.invoiceId) {
      updatedInvoice = await recalculateInvoiceFinancials(original.invoiceId, txSession);
    }

    await logAudit({
      user: adminUser,
      action: 'REVERSE_PAYMENT',
      resource: 'Payment',
      resourceId: original._id,
      details: `${original.paymentReference} reversed via ${revRef} (-₦${Math.abs(original.amount).toLocaleString('en-NG')}) · Reason: ${cleanReason}`,
      req,
    });

    return { originalPaymentId: original._id, reversal, invoice: updatedInvoice };
  });
}

export async function getStudentFinanceSnapshot({ studentId, sessionId = null, termId = null }) {
  const student = await Student.findById(studentId)
    .populate('classId', 'name level')
    .populate('armId', 'name')
    .populate('sessionId', 'name')
    .populate('currentTermId', 'name')
    .lean();
  if (!student) return null;

  const invQuery = { studentId: student._id, status: { $ne: 'void' } };
  const payQuery = { studentId: student._id };
  const recQuery = { studentId: student._id };
  const adjQuery = { studentId: student._id };

  if (sessionId) {
    invQuery.sessionId = sessionId;
    payQuery.sessionId = sessionId;
    recQuery.sessionId = sessionId;
    adjQuery.sessionId = sessionId;
  }
  if (termId) {
    invQuery.termId = termId;
    payQuery.termId = termId;
    recQuery.termId = termId;
    adjQuery.termId = termId;
  }

  const [invoices, payments, receipts, adjustments] = await Promise.all([
    Invoice.find(invQuery).sort({ createdAt: -1 }).lean(),
    Payment.find(payQuery).sort({ paymentDate: -1, createdAt: -1 }).lean(),
    Receipt.find(recQuery).sort({ issuedAt: -1, createdAt: -1 }).lean(),
    StudentFeeAdjustment.find(adjQuery).sort({ createdAt: -1 }).lean(),
  ]);

  const totalExpected = roundMoney(invoices.reduce((s, i) => s + Number(i.totalExpected || 0), 0));
  const totalInvoicedPaid = roundMoney(invoices.reduce((s, i) => s + Number(i.amountPaid || 0), 0));
  const totalNetPayments = roundMoney(Math.max(0, payments.reduce((s, p) => s + Number(p.amount || 0), 0)));
  const totalOutstanding = roundMoney(invoices.reduce((s, i) => s + Number(i.balance || 0), 0));

  return {
    student: withComputedAge(student),
    summary: {
      totalExpected,
      totalPaid: totalNetPayments,
      totalInvoicedPaid,
      totalOutstanding,
    },
    invoices,
    payments,
    receipts,
    adjustments,
  };
}
