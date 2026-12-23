import crypto from 'crypto';
import express from 'express';
import {
  AcademicSession,
  ClassModel,
  FeeStructure,
  Invoice,
  Payment,
  Receipt,
  Student,
  StudentFeeAdjustment,
  Term,
  TransportationConfig,
} from '../models/index.js';
import { authenticate, authorize, canParentAccessStudent } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';
import {
  createOrRefreshStudentInvoice,
  generateClassInvoicesForTerm,
  getStudentFinanceSnapshot,
  getTransportCharge,
  getTransportConfigForPeriod,
  normalizeEnrollmentType,
  normalizeTransportOption,
  notifyInvoiceIssued,
  recalculateInvoiceFinancials,
  recordPaymentAndGenerateReceipt,
  resolvePeriod,
  reversePaymentTransaction,
  roundMoney,
  withComputedAge,
} from '../services/financeService.js';
import { getSchoolConfigDoc } from '../services/gradingService.js';

const router = express.Router();

// ---------------------------------------------------------------------------
// A. Overview Dashboard (Admin only)
// ---------------------------------------------------------------------------
router.get('/overview', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { session, term } = await resolvePeriod(req.query.sessionId, req.query.termId);
    const invQuery = { status: { $ne: 'void' } };
    const payQuery = {};
    if (session?._id) {
      invQuery.sessionId = session._id;
      payQuery.sessionId = session._id;
    }
    if (term?._id) {
      invQuery.termId = term._id;
      payQuery.termId = term._id;
    }

    const [invoices, payments, registeredStudents, classes, allSessions, allTerms] = await Promise.all([
      Invoice.find(invQuery).lean(),
      Payment.find(payQuery).lean(),
      Student.countDocuments({ status: 'active' }),
      ClassModel.find().sort({ order: 1 }).lean(),
      AcademicSession.find().sort({ name: -1 }).lean(),
      Term.find().populate('sessionId', 'name').lean(),
    ]);

    const issuedInvoices = invoices.filter((i) => i.status !== 'draft');
    const draftInvoices = invoices.filter((i) => i.status === 'draft');

    const totalExpected = roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.totalExpected || 0), 0));
    const totalInvoicedPaid = roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.amountPaid || 0), 0));
    const totalOutstanding = roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.balance || 0), 0));
    const totalCollected = roundMoney(Math.max(0, payments.reduce((s, p) => s + Number(p.amount || 0), 0)));

    const collectionPercentage =
      totalExpected > 0 ? Math.min(100, Math.round((totalInvoicedPaid / totalExpected) * 1000) / 10) : 0;

    const classBreakdown = classes.map((cls) => {
      const clsInvs = issuedInvoices.filter((i) => String(i.classId) === String(cls._id));
      const expected = roundMoney(clsInvs.reduce((s, i) => s + Number(i.totalExpected || 0), 0));
      const collected = roundMoney(clsInvs.reduce((s, i) => s + Number(i.amountPaid || 0), 0));
      const outstanding = roundMoney(clsInvs.reduce((s, i) => s + Number(i.balance || 0), 0));
      return {
        classId: cls._id,
        className: cls.name,
        invoiceCount: clsInvs.length,
        expected,
        collected,
        outstanding,
        collectionRate: expected > 0 ? Math.round((collected / expected) * 1000) / 10 : 0,
      };
    });

    const recentPayments = [...payments]
      .sort((a, b) => new Date(b.createdAt || b.paymentDate) - new Date(a.createdAt || a.paymentDate))
      .slice(0, 6);

    const statusCounts = {
      draft: draftInvoices.length,
      issued: issuedInvoices.filter((i) => i.status === 'issued').length,
      partial: issuedInvoices.filter((i) => i.status === 'partial').length,
      paid: issuedInvoices.filter((i) => i.status === 'paid').length,
    };

    res.json({
      session,
      term,
      sessions: allSessions,
      terms: allTerms,
      summary: {
        totalExpected,
        totalCollected,
        totalInvoicedPaid,
        totalOutstanding,
        registeredStudents,
        collectionPercentage,
        issuedInvoicesCount: issuedInvoices.length,
        draftInvoicesCount: draftInvoices.length,
        statusCounts,
      },
      classBreakdown,
      recentPayments,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// B. Fee Structure (Admin only)
// ---------------------------------------------------------------------------
function inferFeeCategory(name, fallback = 'custom') {
  const n = String(name || '').toLowerCase();
  if (n.includes('tuition')) return 'tuition';
  if (n.includes('exam')) return 'exam';
  if (n.includes('ca ') || n === 'ca' || n.includes('continuous')) return 'ca';
  if (n.includes('uniform')) return 'uniform';
  if (n.includes('textbook') || n.includes('text book')) return 'textbooks';
  if (n.includes('notebook') || n.includes('note book')) return 'notebooks';
  if (n.includes('registration') || n.includes('levy')) return 'registration_levy';
  return fallback || 'custom';
}

async function archiveOtherActiveStructures({ classId, sessionId, termId, studentType, excludeId = null }) {
  const targetType = normalizeEnrollmentType(studentType);
  const existingActives = await FeeStructure.find({
    classId,
    sessionId,
    termId,
    status: 'active',
  }).lean();

  const idsToArchive = existingActives
    .filter((fs) => {
      if (excludeId && String(fs._id) === String(excludeId)) return false;
      return normalizeEnrollmentType(fs.studentType) === targetType;
    })
    .map((fs) => fs._id);

  if (idsToArchive.length > 0) {
    await FeeStructure.updateMany(
      { _id: { $in: idsToArchive } },
      { $set: { status: 'archived' } }
    );
  }
}

router.get('/fee-structures', authenticate, authorize('admin'), async (req, res) => {
  try {
    const query = {};
    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.termId) query.termId = req.query.termId;
    if (req.query.classId) query.classId = req.query.classId;
    if (req.query.status) query.status = req.query.status;

    let structures = await FeeStructure.find(query)
      .populate('classId', 'name level order')
      .populate('sessionId', 'name isCurrent')
      .populate('termId', 'name isCurrent')
      .sort({ createdAt: -1 })
      .lean();

    structures = structures.map((fs) => ({
      ...fs,
      studentType: normalizeEnrollmentType(fs.studentType),
    }));

    if (req.query.studentType) {
      const targetType = normalizeEnrollmentType(req.query.studentType);
      structures = structures.filter((fs) => fs.studentType === targetType);
    }

    res.json(structures);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/fee-structures', authenticate, authorize('admin'), async (req, res) => {
  try {
    const {
      classId,
      sessionId,
      termId,
      studentType: rawStudentType,
      title,
      items,
      dueDate,
      notes,
      activateNow,
      generateInvoices,
    } = req.body;
    if (!classId || !sessionId || !termId) {
      return res.status(400).json({ error: 'Class, academic session, and term are required.' });
    }
    const studentType = normalizeEnrollmentType(rawStudentType);
    const cleanItems = (Array.isArray(items) ? items : [])
      .filter((i) => i && String(i.name || '').trim() && Number(i.amount) >= 0)
      .map((i) => ({
        id: i.id || crypto.randomUUID(),
        name: String(i.name).trim(),
        description: '',
        category: inferFeeCategory(i.name, i.category),
        amount: roundMoney(i.amount),
      }));

    if (cleanItems.length === 0) {
      return res.status(400).json({ error: 'At least one fee item with a valid name and amount is required.' });
    }

    const subtotal = roundMoney(cleanItems.reduce((s, i) => s + i.amount, 0));
    const existingForClass = await FeeStructure.find({ classId, sessionId, termId }).lean();
    const priorCount = existingForClass.filter(
      (fs) => normalizeEnrollmentType(fs.studentType) === studentType
    ).length;
    const cls = await ClassModel.findById(classId).lean();
    const term = await Term.findById(termId).lean();

    const shouldActivate = Boolean(activateNow);
    if (shouldActivate) {
      await archiveOtherActiveStructures({ classId, sessionId, termId, studentType });
    }

    const typeLabel = studentType === 'newly_enrolled' ? 'Newly Enrolled' : 'Preexisting';
    const created = await FeeStructure.create({
      classId,
      sessionId,
      termId,
      studentType,
      title: String(title || `${cls?.name || 'Class'} ${term?.name || 'Term'} ${typeLabel} Fees`).trim(),
      items: cleanItems,
      subtotal,
      status: shouldActivate ? 'active' : 'draft',
      version: priorCount + 1,
      dueDate: dueDate || term?.endDate || '',
      notes: String(notes || '').trim(),
      activatedAt: shouldActivate ? new Date().toISOString() : null,
      activatedBy: shouldActivate ? req.user._id : null,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    let generatedInvoices = [];
    if (shouldActivate && generateInvoices !== false) {
      generatedInvoices = await generateClassInvoicesForTerm({
        classId,
        sessionId,
        termId,
        feeStructure: created,
        issueNow: true,
        allowUpdateIssued: false,
        adminUser: req.user,
        req,
      });
    }

    await logAudit({
      user: req.user,
      action: shouldActivate ? 'ACTIVATE_FEE_STRUCTURE' : 'CREATE_FEE_STRUCTURE',
      resource: 'FeeStructure',
      resourceId: created._id,
      details: `${created.title} [${typeLabel}] (v${created.version}) · Total ₦${subtotal.toLocaleString('en-NG')} · ${generatedInvoices.length} invoice(s) generated`,
      req,
    });

    res.status(201).json({ feeStructure: created, generatedInvoicesCount: generatedInvoices.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/fee-structures/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await FeeStructure.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Fee structure not found.' });
    if (existing.status === 'archived') {
      return res.status(400).json({ error: 'Archived fee structures are preserved for history and cannot be modified. Create a new version instead.' });
    }

    const updates = { updatedBy: req.user._id };
    if (req.body.title !== undefined) updates.title = String(req.body.title).trim();
    if (req.body.dueDate !== undefined) updates.dueDate = String(req.body.dueDate);
    if (req.body.notes !== undefined) updates.notes = String(req.body.notes).trim();
    if (existing.status === 'draft' && req.body.studentType !== undefined) {
      updates.studentType = normalizeEnrollmentType(req.body.studentType);
    }

    if (Array.isArray(req.body.items)) {
      const cleanItems = req.body.items
        .filter((i) => i && String(i.name || '').trim() && Number(i.amount) >= 0)
        .map((i) => ({
          id: i.id || crypto.randomUUID(),
          name: String(i.name).trim(),
          description: '',
          category: inferFeeCategory(i.name, i.category),
          amount: roundMoney(i.amount),
        }));
      if (cleanItems.length === 0) {
        return res.status(400).json({ error: 'At least one fee item is required.' });
      }
      updates.items = cleanItems;
      updates.subtotal = roundMoney(cleanItems.reduce((s, i) => s + i.amount, 0));
    }

    const updated = await FeeStructure.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });

    let refreshedInvoicesCount = 0;
    if (updated.status === 'active' && req.body.refreshUnpaidInvoices) {
      const targetType = normalizeEnrollmentType(updated.studentType);
      const classStudents = await Student.find({ classId: updated.classId, status: 'active' }).lean();
      const matchingStudentIds = new Set(
        classStudents
          .filter((s) => normalizeEnrollmentType(s.enrollmentType) === targetType)
          .map((s) => String(s._id))
      );
      const openInvoices = await Invoice.find({
        classId: updated.classId,
        sessionId: updated.sessionId,
        termId: updated.termId,
        status: { $in: ['draft', 'issued', 'partial'] },
      }).lean();
      for (const inv of openInvoices) {
        if (!matchingStudentIds.has(String(inv.studentId))) continue;
        await createOrRefreshStudentInvoice({
          studentId: inv.studentId,
          sessionId: updated.sessionId,
          termId: updated.termId,
          feeStructure: updated,
          issueNow: inv.status !== 'draft',
          allowUpdateIssued: true,
          adminUser: req.user,
          req,
          notifyStudent: false,
        });
        refreshedInvoicesCount++;
      }
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_FEE_STRUCTURE',
      resource: 'FeeStructure',
      resourceId: updated._id,
      details: `Updated ${updated.title} · Total ₦${updated.subtotal.toLocaleString('en-NG')}${refreshedInvoicesCount ? ` · Refreshed ${refreshedInvoicesCount} invoice(s)` : ''}`,
      req,
    });

    res.json({
      ...(typeof updated.toObject === 'function' ? updated.toObject() : updated),
      refreshedInvoicesCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/fee-structures/:id/activate', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await FeeStructure.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Fee structure not found.' });
    const studentType = normalizeEnrollmentType(existing.studentType);

    // Preserve previous active fee structure of the same studentType by archiving it
    await archiveOtherActiveStructures({
      classId: existing.classId,
      sessionId: existing.sessionId,
      termId: existing.termId,
      studentType,
      excludeId: existing._id,
    });

    const activated = await FeeStructure.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          studentType,
          status: 'active',
          activatedAt: new Date().toISOString(),
          activatedBy: req.user._id,
          updatedBy: req.user._id,
        },
      },
      { new: true }
    );

    const issueNow = req.body.issueNow !== false;
    const invoices = await generateClassInvoicesForTerm({
      classId: activated.classId,
      sessionId: activated.sessionId,
      termId: activated.termId,
      feeStructure: activated,
      issueNow,
      allowUpdateIssued: Boolean(req.body.refreshExistingInvoices),
      adminUser: req.user,
      req,
    });

    await logAudit({
      user: req.user,
      action: 'ACTIVATE_FEE_STRUCTURE',
      resource: 'FeeStructure',
      resourceId: activated._id,
      details: `Activated ${activated.title} (v${activated.version}) and generated/updated ${invoices.length} invoice(s)`,
      req,
    });

    res.json({ feeStructure: activated, invoicesCount: invoices.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/fee-structures/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await FeeStructure.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Fee structure not found.' });
    if (existing.status === 'archived') {
      return res.status(400).json({
        error: 'Archived fee structures are preserved for historical integrity.',
      });
    }

    const referencedCount = await Invoice.countDocuments({ feeStructureId: existing._id });
    if (existing.status === 'active' && referencedCount > 0) {
      await FeeStructure.findByIdAndUpdate(existing._id, {
        $set: { status: 'archived', updatedBy: req.user._id },
      });
      await logAudit({
        user: req.user,
        action: 'ARCHIVE_FEE_STRUCTURE',
        resource: 'FeeStructure',
        resourceId: existing._id,
        details: `Archived active fee structure ${existing.title} (referenced by ${referencedCount} invoice(s))`,
        req,
      });
      return res.json({
        archived: true,
        message: 'Fee structure deactivated and archived (existing invoices preserved).',
      });
    }

    await FeeStructure.findByIdAndDelete(req.params.id);
    await logAudit({
      user: req.user,
      action: 'DELETE_FEE_STRUCTURE',
      resource: 'FeeStructure',
      resourceId: existing._id,
      details: `Removed fee structure ${existing.title}`,
      req,
    });
    res.json({ deleted: true, message: 'Fee structure deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// C. Transportation Management (Admin only)
// ---------------------------------------------------------------------------
router.get('/transportation', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { session, term } = await resolvePeriod(req.query.sessionId, req.query.termId);
    const [config, students] = await Promise.all([
      getTransportConfigForPeriod(session?._id, term?._id),
      Student.find({ status: 'active' })
        .populate('classId', 'name level order')
        .populate('armId', 'name')
        .sort({ fullName: 1 })
        .lean(),
    ]);

    const grouped = { none: [], one_way: [], two_way: [] };
    for (const s of students) {
      const opt = normalizeTransportOption(s.transportationOption);
      grouped[opt].push({
        ...s,
        transportationOption: opt,
        transportCharge: getTransportCharge(opt, config),
      });
    }

    const expectedOneWayRevenue = roundMoney(grouped.one_way.length * Number(config.oneWayAmount || 0));
    const expectedTwoWayRevenue = roundMoney(grouped.two_way.length * Number(config.twoWayAmount || 0));

    res.json({
      session,
      term,
      config,
      summary: {
        noneCount: grouped.none.length,
        oneWayCount: grouped.one_way.length,
        twoWayCount: grouped.two_way.length,
        expectedOneWayRevenue,
        expectedTwoWayRevenue,
        totalExpectedTransportRevenue: roundMoney(expectedOneWayRevenue + expectedTwoWayRevenue),
      },
      grouped,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/transportation', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { sessionId, termId, oneWayAmount, twoWayAmount, description, refreshUnpaidInvoices } = req.body;
    const { session, term } = await resolvePeriod(sessionId, termId);
    if (!session || !term) {
      return res.status(400).json({ error: 'Academic session and term are required.' });
    }

    const cleanOneWay = roundMoney(Math.max(0, Number(oneWayAmount || 0)));
    const cleanTwoWay = roundMoney(Math.max(0, Number(twoWayAmount || 0)));

    const saved = await TransportationConfig.findOneAndUpdate(
      { sessionId: session._id, termId: term._id },
      {
        $set: {
          sessionId: session._id,
          termId: term._id,
          oneWayAmount: cleanOneWay,
          twoWayAmount: cleanTwoWay,
          description: String(description || 'School bus transportation service').trim(),
          isActive: true,
          updatedBy: req.user._id,
        },
      },
      { upsert: true, new: true }
    );

    let refreshedCount = 0;
    if (refreshUnpaidInvoices) {
      const invoices = await Invoice.find({
        sessionId: session._id,
        termId: term._id,
        status: { $in: ['draft', 'issued', 'partial'] },
      }).lean();
      for (const inv of invoices) {
        await createOrRefreshStudentInvoice({
          studentId: inv.studentId,
          sessionId: session._id,
          termId: term._id,
          issueNow: inv.status !== 'draft',
          allowUpdateIssued: true,
          adminUser: req.user,
          req,
          notifyStudent: false,
        });
        refreshedCount++;
      }
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_TRANSPORT_CONFIG',
      resource: 'TransportationConfig',
      resourceId: saved._id,
      details: `${session.name} ${term.name}: One-way ₦${cleanOneWay.toLocaleString('en-NG')}, Two-way ₦${cleanTwoWay.toLocaleString('en-NG')}`,
      req,
    });

    res.json({ config: saved, refreshedInvoicesCount: refreshedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/transportation/students/:studentId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const opt = normalizeTransportOption(req.body.transportationOption);
    const student = await Student.findByIdAndUpdate(
      req.params.studentId,
      { $set: { transportationOption: opt } },
      { new: true }
    );
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const { session, term } = await resolvePeriod(req.body.sessionId || student.sessionId, req.body.termId || student.currentTermId);
    let updatedInvoice = null;
    if (req.body.refreshInvoice !== false && session && term) {
      const existingInv = await Invoice.findOne({
        studentId: student._id,
        sessionId: session._id,
        termId: term._id,
        status: { $in: ['draft', 'issued', 'partial'] },
      }).lean();
      if (existingInv) {
        updatedInvoice = await createOrRefreshStudentInvoice({
          studentId: student._id,
          sessionId: session._id,
          termId: term._id,
          issueNow: existingInv.status !== 'draft',
          allowUpdateIssued: true,
          adminUser: req.user,
          req,
          notifyStudent: false,
        });
      }
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_STUDENT_TRANSPORT',
      resource: 'Student',
      resourceId: student._id,
      details: `${student.fullName} set to ${opt}`,
      req,
    });

    res.json({ student, invoice: updatedInvoice });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Student Fee Adjustments (Discounts, Exemptions, Additional Charges)
// ---------------------------------------------------------------------------
router.get('/adjustments', authenticate, authorize('admin'), async (req, res) => {
  try {
    const query = {};
    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.termId) query.termId = req.query.termId;
    if (req.query.studentId) query.studentId = req.query.studentId;
    const rows = await StudentFeeAdjustment.find(query)
      .populate('studentId', 'fullName studentId classId')
      .populate('sessionId', 'name')
      .populate('termId', 'name')
      .sort({ createdAt: -1 })
      .lean();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/adjustments', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { studentId, sessionId, termId, type, label, appliesTo, amountType, amount, reason, refreshInvoice } = req.body;
    if (!studentId || !sessionId || !termId || !type || !label || Number(amount) < 0) {
      return res.status(400).json({ error: 'Student, session, term, type, label, and non-negative amount are required.' });
    }
    if (!['discount', 'exemption', 'additional_charge'].includes(type)) {
      return res.status(400).json({ error: 'Invalid adjustment type.' });
    }
    if (amountType === 'percentage' && Number(amount) > 100) {
      return res.status(400).json({ error: 'Percentage adjustment cannot exceed 100%.' });
    }

    const stu = await Student.findById(studentId).lean();
    if (!stu) return res.status(404).json({ error: 'Student not found.' });

    const created = await StudentFeeAdjustment.create({
      studentId,
      sessionId,
      termId,
      type,
      label: String(label).trim(),
      appliesTo: ['total', 'tuition', 'transportation'].includes(appliesTo) ? appliesTo : 'total',
      amountType: amountType === 'percentage' ? 'percentage' : 'fixed',
      amount: roundMoney(amount),
      reason: String(reason || '').trim(),
      status: 'approved',
      approvedBy: req.user._id,
      approvedByName: req.user.fullName || 'Administrator',
      approvedAt: new Date().toISOString(),
    });

    if (refreshInvoice !== false) {
      const existingInv = await Invoice.findOne({
        studentId,
        sessionId,
        termId,
        status: { $in: ['draft', 'issued', 'partial'] },
      }).lean();
      if (existingInv) {
        await createOrRefreshStudentInvoice({
          studentId,
          sessionId,
          termId,
          issueNow: existingInv.status !== 'draft',
          allowUpdateIssued: true,
          adminUser: req.user,
          req,
          notifyStudent: false,
        });
      }
    }

    await logAudit({
      user: req.user,
      action: 'CREATE_FEE_ADJUSTMENT',
      resource: 'StudentFeeAdjustment',
      resourceId: created._id,
      details: `${stu.fullName} · ${type} (${created.label}): ${amountType === 'percentage' ? `${created.amount}%` : `₦${created.amount.toLocaleString('en-NG')}`}`,
      req,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/adjustments/:id/revoke', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await StudentFeeAdjustment.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Adjustment not found.' });
    const updated = await StudentFeeAdjustment.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          status: 'revoked',
          revokedBy: req.user._id,
          revokedReason: String(req.body.reason || 'Revoked by administrator').trim(),
          revokedAt: new Date().toISOString(),
        },
      },
      { new: true }
    );

    const existingInv = await Invoice.findOne({
      studentId: existing.studentId,
      sessionId: existing.sessionId,
      termId: existing.termId,
      status: { $in: ['draft', 'issued', 'partial'] },
    }).lean();
    if (existingInv) {
      await createOrRefreshStudentInvoice({
        studentId: existing.studentId,
        sessionId: existing.sessionId,
        termId: existing.termId,
        issueNow: existingInv.status !== 'draft',
        allowUpdateIssued: true,
        adminUser: req.user,
        req,
        notifyStudent: false,
      });
    }

    await logAudit({
      user: req.user,
      action: 'REVOKE_FEE_ADJUSTMENT',
      resource: 'StudentFeeAdjustment',
      resourceId: existing._id,
      details: `Revoked ${existing.label}`,
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// D. Finance Student Directory & Individual Profile (Admin only)
// ---------------------------------------------------------------------------
router.get('/students', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { session, term } = await resolvePeriod(req.query.sessionId, req.query.termId);
    const stuQuery = {};
    if (req.query.classId) stuQuery.classId = req.query.classId;
    if (req.query.transportationOption) stuQuery.transportationOption = normalizeTransportOption(req.query.transportationOption);
    if (req.query.status) stuQuery.status = req.query.status;

    const [students, invoices, payments, transportConfig] = await Promise.all([
      Student.find(stuQuery)
        .populate('classId', 'name level order')
        .populate('armId', 'name')
        .sort({ fullName: 1 })
        .lean(),
      Invoice.find({
        ...(session?._id ? { sessionId: session._id } : {}),
        ...(term?._id ? { termId: term._id } : {}),
        status: { $ne: 'void' },
      }).lean(),
      Payment.find({
        ...(session?._id ? { sessionId: session._id } : {}),
        ...(term?._id ? { termId: term._id } : {}),
      }).lean(),
      getTransportConfigForPeriod(session?._id, term?._id),
    ]);

    const q = String(req.query.search || '').trim().toLowerCase();
    const enriched = students
      .map((s) => {
        const sid = String(s._id);
        const stuInvs = invoices.filter((i) => String(i.studentId) === sid);
        const stuPays = payments.filter((p) => String(p.studentId) === sid);
        const totalExpected = roundMoney(stuInvs.reduce((acc, i) => acc + Number(i.totalExpected || 0), 0));
        const totalPaid = roundMoney(Math.max(0, stuPays.reduce((acc, p) => acc + Number(p.amount || 0), 0)));
        const outstandingBalance = roundMoney(stuInvs.reduce((acc, i) => acc + Number(i.balance || 0), 0));
        const opt = normalizeTransportOption(s.transportationOption);
        const enrollmentType = normalizeEnrollmentType(s.enrollmentType);
        return {
          ...withComputedAge(s),
          enrollmentType,
          transportationOption: opt,
          transportCharge: getTransportCharge(opt, transportConfig),
          invoiceCount: stuInvs.length,
          totalExpected,
          totalPaid,
          outstandingBalance,
          latestInvoiceStatus: stuInvs[0]?.status || 'none',
        };
      })
      .filter((s) => {
        if (req.query.enrollmentType) {
          if (s.enrollmentType !== normalizeEnrollmentType(req.query.enrollmentType)) return false;
        }
        if (!q) return true;
        return (
          (s.fullName || '').toLowerCase().includes(q) ||
          (s.firstName || '').toLowerCase().includes(q) ||
          (s.lastName || '').toLowerCase().includes(q) ||
          (s.studentId || '').toLowerCase().includes(q) ||
          (s.classId?.name || '').toLowerCase().includes(q)
        );
      });

    res.json({ session, term, students: enriched });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/students/:studentId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const snapshot = await getStudentFinanceSnapshot({
      studentId: req.params.studentId,
      sessionId: req.query.sessionId || null,
      termId: req.query.termId || null,
    });
    if (!snapshot) return res.status(404).json({ error: 'Student not found.' });
    const schoolConfig = await getSchoolConfigDoc();
    res.json({ ...snapshot, schoolConfig });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// F. Invoices
// ---------------------------------------------------------------------------
router.get('/invoices', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found.' });
      query.studentId = req.studentProfile._id;
      query.status = { $in: ['issued', 'partial', 'paid'] };
    } else if (req.user.role === 'parent') {
      const childIds = (req.parentProfile?.children || []).map(String);
      if (req.query.studentId) {
        if (!canParentAccessStudent(req.parentProfile, req.query.studentId)) {
          return res.status(403).json({ error: 'Access denied.' });
        }
        query.studentId = req.query.studentId;
      } else {
        query.studentId = { $in: childIds };
      }
      query.status = { $in: ['issued', 'partial', 'paid'] };
    } else if (req.user.role === 'admin') {
      if (req.query.sessionId) query.sessionId = req.query.sessionId;
      if (req.query.termId) query.termId = req.query.termId;
      if (req.query.classId) query.classId = req.query.classId;
      if (req.query.studentId) query.studentId = req.query.studentId;
      if (req.query.status) query.status = req.query.status;
    } else {
      return res.status(403).json({ error: 'Access denied.' });
    }

    let invoices = await Invoice.find(query)
      .populate('studentId', 'fullName studentId firstName lastName email transportationOption')
      .populate('classId', 'name')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('termId', 'name')
      .sort({ createdAt: -1 })
      .lean();

    const q = String(req.query.search || '').trim().toLowerCase();
    if (q) {
      invoices = invoices.filter(
        (i) =>
          (i.invoiceNumber || '').toLowerCase().includes(q) ||
          (i.snapshotStudentName || '').toLowerCase().includes(q) ||
          (i.snapshotStudentId || '').toLowerCase().includes(q) ||
          (i.snapshotClassName || '').toLowerCase().includes(q)
      );
    }

    const schoolConfig = await getSchoolConfigDoc();
    res.json({ invoices, schoolConfig });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/invoices/:id', authenticate, async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('studentId', 'fullName studentId firstName lastName email guardianName guardianPhone')
      .populate('classId', 'name')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('termId', 'name')
      .lean();
    if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });

    if (req.user.role === 'student') {
      if (String(invoice.studentId?._id || invoice.studentId) !== String(req.studentProfile?._id)) {
        return res.status(403).json({ error: 'Access denied to another student’s invoice.' });
      }
      if (invoice.status === 'draft' || invoice.status === 'void') {
        return res.status(403).json({ error: 'Invoice is not yet issued.' });
      }
    } else if (req.user.role === 'parent') {
      if (!canParentAccessStudent(req.parentProfile, invoice.studentId?._id || invoice.studentId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const [payments, schoolConfig] = await Promise.all([
      Payment.find({ invoiceId: invoice._id }).sort({ paymentDate: 1, createdAt: 1 }).lean(),
      getSchoolConfigDoc(),
    ]);
    res.json({ invoice, payments, schoolConfig });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/invoices/generate', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { classId, studentId, sessionId, termId, issueNow, refreshExisting } = req.body;
    const { session, term } = await resolvePeriod(sessionId, termId);
    if (!session || !term) {
      return res.status(400).json({ error: 'Academic session and term are required.' });
    }

    if (studentId) {
      const inv = await createOrRefreshStudentInvoice({
        studentId,
        sessionId: session._id,
        termId: term._id,
        issueNow: Boolean(issueNow),
        allowUpdateIssued: Boolean(refreshExisting),
        adminUser: req.user,
        req,
      });
      if (!inv) {
        return res.status(400).json({ error: 'No active fee structure found for this student’s class and selected term.' });
      }
      return res.status(201).json({ count: 1, invoices: [inv] });
    }

    if (!classId) {
      return res.status(400).json({ error: 'Select a class or an individual student.' });
    }

    const invoices = await generateClassInvoicesForTerm({
      classId,
      sessionId: session._id,
      termId: term._id,
      issueNow: Boolean(issueNow),
      allowUpdateIssued: Boolean(refreshExisting),
      adminUser: req.user,
      req,
    });

    res.status(201).json({ count: invoices.length, invoices });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/invoices/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await Invoice.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Invoice not found.' });
    if (existing.status === 'void') {
      return res.status(400).json({ error: 'Void invoices cannot be edited.' });
    }

    const updates = {};
    if (req.body.dueDate !== undefined) updates.dueDate = String(req.body.dueDate);
    if (req.body.notes !== undefined) updates.notes = String(req.body.notes).trim();

    if (Array.isArray(req.body.lineItems)) {
      const cleanItems = req.body.lineItems
        .filter((i) => i && String(i.description || i.name || '').trim())
        .map((i) => ({
          id: i.id || crypto.randomUUID(),
          description: String(i.description || i.name).trim(),
          category: i.category || 'custom',
          amount: roundMoney(Math.max(0, Number(i.amount || 0))),
        }));
      const feeSubtotal = roundMoney(cleanItems.reduce((s, i) => s + i.amount, 0));
      const transportAmt =
        req.body.transportationAmount !== undefined
          ? roundMoney(Math.max(0, Number(req.body.transportationAmount || 0)))
          : roundMoney(existing.transportationAmount || 0);
      const discountTotal = roundMoney(existing.discountTotal || 0);
      const additionalTotal = roundMoney(existing.additionalChargeTotal || 0);
      const totalExpected = roundMoney(Math.max(0, feeSubtotal + transportAmt + additionalTotal - discountTotal));

      updates.lineItems = cleanItems;
      updates.feeSubtotal = feeSubtotal;
      updates.transportationAmount = transportAmt;
      updates.totalExpected = totalExpected;
    }

    await Invoice.findByIdAndUpdate(existing._id, { $set: updates });
    const recalculated = await recalculateInvoiceFinancials(existing._id);

    await logAudit({
      user: req.user,
      action: 'ADJUST_INVOICE',
      resource: 'Invoice',
      resourceId: existing._id,
      details: `Adjusted ${existing.invoiceNumber} · Total due ₦${recalculated.totalExpected.toLocaleString('en-NG')}`,
      req,
    });

    res.json(recalculated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/invoices/:id/issue', authenticate, authorize('admin'), async (req, res) => {
  try {
    const existing = await Invoice.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Invoice not found.' });
    if (existing.status === 'void') {
      return res.status(400).json({ error: 'Cannot issue a void invoice.' });
    }

    const nextStatus =
      Number(existing.totalExpected || 0) === 0
        ? 'paid'
        : Number(existing.balance || 0) <= 0
        ? 'paid'
        : Number(existing.amountPaid || 0) > 0
        ? 'partial'
        : 'issued';

    const updated = await Invoice.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          status: nextStatus,
          issuedAt: existing.issuedAt || new Date().toISOString(),
          issuedBy: existing.issuedBy || req.user._id,
        },
      },
      { new: true }
    );

    const stu = await Student.findById(existing.studentId).lean();
    if (stu) await notifyInvoiceIssued(stu, updated);

    await logAudit({
      user: req.user,
      action: 'ISSUE_INVOICE',
      resource: 'Invoice',
      resourceId: existing._id,
      details: `Issued ${existing.invoiceNumber} · ₦${updated.totalExpected.toLocaleString('en-NG')}`,
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// E. Payments (Admin write, strictly immutable + reversal entries)
// ---------------------------------------------------------------------------
router.get('/payments', authenticate, authorize('admin'), async (req, res) => {
  try {
    const query = {};
    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.termId) query.termId = req.query.termId;
    if (req.query.classId) query.classId = req.query.classId;
    if (req.query.studentId) query.studentId = req.query.studentId;
    if (req.query.paymentMethod) query.paymentMethod = req.query.paymentMethod;
    if (req.query.entryType) query.entryType = req.query.entryType;

    let payments = await Payment.find(query)
      .populate('invoiceId', 'invoiceNumber totalExpected balance status')
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    if (req.query.startDate) {
      payments = payments.filter((p) => String(p.paymentDate) >= String(req.query.startDate));
    }
    if (req.query.endDate) {
      payments = payments.filter((p) => String(p.paymentDate) <= String(req.query.endDate));
    }
    const q = String(req.query.search || '').trim().toLowerCase();
    if (q) {
      payments = payments.filter(
        (p) =>
          (p.paymentReference || '').toLowerCase().includes(q) ||
          (p.transactionReference || '').toLowerCase().includes(q) ||
          (p.snapshotStudentName || '').toLowerCase().includes(q) ||
          (p.snapshotStudentId || '').toLowerCase().includes(q) ||
          (p.purpose || '').toLowerCase().includes(q)
      );
    }

    // Attach receiptNumber lookup
    const paymentIds = payments.map((p) => p._id);
    const receipts =
      paymentIds.length > 0
        ? await Receipt.find({ paymentId: { $in: paymentIds } }).select('paymentId receiptNumber _id paymentStatus').lean()
        : [];
    const recMap = new Map(receipts.map((r) => [String(r.paymentId), r]));

    const enriched = payments.map((p) => ({
      ...p,
      receipt: recMap.get(String(p._id)) || null,
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/payments', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await recordPaymentAndGenerateReceipt({
      ...req.body,
      adminUser: req.user,
      req,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message, code: err.code || undefined });
  }
});

router.post('/payments/:id/reverse', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await reversePaymentTransaction({
      paymentId: req.params.id,
      reason: req.body.reason,
      adminUser: req.user,
      req,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// G. Receipts
// ---------------------------------------------------------------------------
router.get('/receipts', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found.' });
      query.studentId = req.studentProfile._id;
    } else if (req.user.role === 'parent') {
      const childIds = (req.parentProfile?.children || []).map(String);
      if (req.query.studentId) {
        if (!canParentAccessStudent(req.parentProfile, req.query.studentId)) {
          return res.status(403).json({ error: 'Access denied.' });
        }
        query.studentId = req.query.studentId;
      } else {
        query.studentId = { $in: childIds };
      }
    } else if (req.user.role === 'admin') {
      if (req.query.sessionId) query.sessionId = req.query.sessionId;
      if (req.query.termId) query.termId = req.query.termId;
      if (req.query.classId) query.classId = req.query.classId;
      if (req.query.studentId) query.studentId = req.query.studentId;
      if (req.query.paymentStatus) query.paymentStatus = req.query.paymentStatus;
    } else {
      return res.status(403).json({ error: 'Access denied.' });
    }

    let receipts = await Receipt.find(query).sort({ issuedAt: -1, createdAt: -1 }).lean();
    const q = String(req.query.search || '').trim().toLowerCase();
    if (q) {
      receipts = receipts.filter(
        (r) =>
          (r.receiptNumber || '').toLowerCase().includes(q) ||
          (r.snapshotStudent?.fullName || '').toLowerCase().includes(q) ||
          (r.snapshotStudent?.studentId || '').toLowerCase().includes(q) ||
          (r.purpose || '').toLowerCase().includes(q)
      );
    }

    res.json(receipts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/receipts/:id', authenticate, async (req, res) => {
  try {
    const receipt = await Receipt.findById(req.params.id).lean();
    if (!receipt) return res.status(404).json({ error: 'Receipt not found.' });

    if (req.user.role === 'student') {
      if (String(receipt.studentId) !== String(req.studentProfile?._id)) {
        return res.status(403).json({ error: 'Access denied to another student’s receipt.' });
      }
    } else if (req.user.role === 'parent') {
      if (!canParentAccessStudent(req.parentProfile, receipt.studentId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' });
    }

    res.json(receipt);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// H. Financial Reports (Admin only)
// ---------------------------------------------------------------------------
router.get('/reports', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { type = 'class_revenue', sessionId, termId, classId, status, startDate, endDate, search } = req.query;
    const { session, term } = await resolvePeriod(sessionId, termId);

    const invQuery = { status: { $ne: 'void' } };
    const payQuery = {};
    if (session?._id) {
      invQuery.sessionId = session._id;
      payQuery.sessionId = session._id;
    }
    if (term?._id) {
      invQuery.termId = term._id;
      payQuery.termId = term._id;
    }
    if (classId) {
      invQuery.classId = classId;
      payQuery.classId = classId;
    }

    const [classes, invoices, payments, students, transportConfig] = await Promise.all([
      ClassModel.find().sort({ order: 1 }).lean(),
      Invoice.find(invQuery).lean(),
      Payment.find(payQuery).sort({ paymentDate: -1, createdAt: -1 }).lean(),
      Student.find({ status: 'active', ...(classId ? { classId } : {}) }).populate('classId', 'name').lean(),
      getTransportConfigForPeriod(session?._id, term?._id),
    ]);

    const issuedInvoices = invoices.filter((i) => i.status !== 'draft');
    let filteredPayments = payments;
    if (startDate) filteredPayments = filteredPayments.filter((p) => String(p.paymentDate) >= String(startDate));
    if (endDate) filteredPayments = filteredPayments.filter((p) => String(p.paymentDate) <= String(endDate));

    if (type === 'class_revenue') {
      const targetClasses = classId ? classes.filter((c) => String(c._id) === String(classId)) : classes;
      const rows = targetClasses.map((cls) => {
        const clsInvs = issuedInvoices.filter((i) => String(i.classId) === String(cls._id));
        const expected = roundMoney(clsInvs.reduce((s, i) => s + Number(i.totalExpected || 0), 0));
        const collected = roundMoney(clsInvs.reduce((s, i) => s + Number(i.amountPaid || 0), 0));
        const outstanding = roundMoney(clsInvs.reduce((s, i) => s + Number(i.balance || 0), 0));
        return {
          className: cls.name,
          studentsCount: clsInvs.length,
          expected,
          collected,
          outstanding,
          paidCount: clsInvs.filter((i) => i.status === 'paid').length,
          partialCount: clsInvs.filter((i) => i.status === 'partial').length,
          unpaidCount: clsInvs.filter((i) => i.status === 'issued').length,
          collectionPercentage: expected > 0 ? Math.round((collected / expected) * 1000) / 10 : 0,
        };
      });
      return res.json({ type, session, term, rows });
    }

    if (type === 'outstanding_balances') {
      const q = String(search || '').trim().toLowerCase();
      let rows = issuedInvoices
        .filter((i) => (status ? i.status === status : Number(i.balance || 0) > 0))
        .map((i) => ({
          invoiceId: i._id,
          invoiceNumber: i.invoiceNumber,
          studentId: i.snapshotStudentId,
          studentName: i.snapshotStudentName,
          className: i.snapshotClassName,
          totalExpected: roundMoney(i.totalExpected),
          amountPaid: roundMoney(i.amountPaid),
          balance: roundMoney(i.balance),
          status: i.status,
          dueDate: i.dueDate || '',
        }))
        .filter((r) => {
          if (!q) return true;
          return (
            String(r.studentName || '').toLowerCase().includes(q) ||
            String(r.studentId || '').toLowerCase().includes(q) ||
            String(r.invoiceNumber || '').toLowerCase().includes(q) ||
            String(r.className || '').toLowerCase().includes(q)
          );
        })
        .sort((a, b) => b.balance - a.balance);
      return res.json({ type, session, term, rows });
    }

    if (type === 'transportation_revenue') {
      const options = ['none', 'one_way', 'two_way'];
      const rows = options.map((opt) => {
        const optInvs = issuedInvoices.filter((i) => normalizeTransportOption(i.transportationOption) === opt);
        const expected = roundMoney(optInvs.reduce((s, i) => s + Number(i.transportationAmount || 0), 0));
        const collectedProportional = roundMoney(
          optInvs.reduce((s, i) => {
            const total = Number(i.totalExpected || 0);
            const tAmt = Number(i.transportationAmount || 0);
            const paid = Number(i.amountPaid || 0);
            if (total <= 0 || tAmt <= 0) return s;
            return s + Math.min(tAmt, paid * (tAmt / total));
          }, 0)
        );
        const stuCount = students.filter((s) => normalizeTransportOption(s.transportationOption) === opt).length;
        return {
          option: opt,
          label: opt === 'one_way' ? 'One-way' : opt === 'two_way' ? 'Two-way' : 'No Transport',
          unitCharge: getTransportCharge(opt, transportConfig),
          registeredStudents: stuCount,
          invoicedStudents: optInvs.length,
          expectedRevenue: expected,
          estimatedCollected: collectedProportional,
          estimatedOutstanding: roundMoney(Math.max(0, expected - collectedProportional)),
        };
      });
      // Direct transport-purpose payments not linked to an invoice
      const directTransportPaid = roundMoney(
        Math.max(
          0,
          filteredPayments
            .filter((p) => p.purposeCategory === 'transportation' && !p.invoiceId)
            .reduce((s, p) => s + Number(p.amount || 0), 0)
        )
      );
      return res.json({ type, session, term, transportConfig, directTransportPaid, rows });
    }

    if (type === 'term_history') {
      let rows = filteredPayments.map((p) => ({
        paymentId: p._id,
        paymentReference: p.paymentReference,
        paymentDate: p.paymentDate,
        studentId: p.snapshotStudentId,
        studentName: p.snapshotStudentName,
        className: p.snapshotClassName,
        purpose: p.purpose,
        method: p.paymentMethod,
        entryType: p.entryType,
        isReversed: Boolean(p.isReversed),
        amount: roundMoney(p.amount),
        transactionReference: p.transactionReference || '',
        recordedByName: p.recordedByName || '',
      }));
      if (status === 'reversed') rows = rows.filter((r) => r.isReversed || r.entryType === 'reversal');
      else if (status === 'active') rows = rows.filter((r) => !r.isReversed && r.entryType === 'payment');
      return res.json({ type, session, term, rows });
    }

    if (type === 'daily_collections') {
      const byDate = new Map();
      for (const p of filteredPayments) {
        const d = String(p.paymentDate || '').slice(0, 10);
        if (!d) continue;
        const cur = byDate.get(d) || {
          date: d,
          grossCollected: 0,
          reversals: 0,
          netCollected: 0,
          transactionCount: 0,
          cashTotal: 0,
          transferTotal: 0,
          otherTotal: 0,
        };
        const amt = roundMoney(p.amount);
        cur.transactionCount += 1;
        if (p.entryType === 'reversal' || amt < 0) {
          cur.reversals = roundMoney(cur.reversals + Math.abs(amt));
        } else {
          cur.grossCollected = roundMoney(cur.grossCollected + amt);
          if (p.paymentMethod === 'cash') cur.cashTotal = roundMoney(cur.cashTotal + amt);
          else if (p.paymentMethod === 'bank_transfer') cur.transferTotal = roundMoney(cur.transferTotal + amt);
          else cur.otherTotal = roundMoney(cur.otherTotal + amt);
        }
        cur.netCollected = roundMoney(cur.grossCollected - cur.reversals);
        byDate.set(d, cur);
      }
      const rows = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
      return res.json({ type, session, term, rows });
    }

    return res.status(400).json({ error: 'Unknown report type.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Student Read-Only Finance Summary
// ---------------------------------------------------------------------------
router.get('/my-summary', authenticate, authorize('student'), async (req, res) => {
  try {
    if (!req.studentProfile) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const snapshot = await getStudentFinanceSnapshot({
      studentId: req.studentProfile._id,
      sessionId: req.query.sessionId || null,
      termId: req.query.termId || null,
    });
    // Students only see issued/partial/paid invoices, never draft or void
    const issuedInvoices = (snapshot.invoices || []).filter((i) => ['issued', 'partial', 'paid'].includes(i.status));
    const totalExpected = roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.totalExpected || 0), 0));
    const totalOutstanding = roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.balance || 0), 0));
    const totalPaid = roundMoney(Math.max(0, (snapshot.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0)));
    const schoolConfig = await getSchoolConfigDoc();

    res.json({
      student: snapshot.student,
      schoolConfig,
      summary: { totalExpected, totalPaid, totalOutstanding },
      invoices: issuedInvoices,
      payments: snapshot.payments || [],
      receipts: snapshot.receipts || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
