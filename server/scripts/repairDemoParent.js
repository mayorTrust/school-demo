import bcrypt from 'bcryptjs';
import { Parent, Student, User } from '../models/index.js';

export async function repairDemoParentAccount() {
  const email = 'ngozi.nwosu@parent.crestview.sch.ng';
  const parentId = 'PAR-2026-001';

  let parent = await Parent.findOne({ parentId }).lean();
  const emailUser = await User.findOne({ email }).lean();

  let user = parent
    ? await User.findById(parent.userId).lean()
    : null;

  if (user && emailUser && String(user._id) !== String(emailUser._id)) {
    throw new Error('Parent account conflict. No changes made.');
  }

  user = user || emailUser;

  if (user && user.role !== 'parent') {
    throw new Error('Existing email belongs to a non-parent account. No changes made.');
  }

  if (!parent) {
    const amara = await Student.findOne({
      studentId: 'CRV-2026-0142',
    }).lean();

    if (!amara) {
      throw new Error('Amara student record not found. No changes made.');
    }
  }

  if (!user) {
    user = await User.create({
      email,
      passwordHash: bcrypt.hashSync('Crestview@2026', 10),
      fullName: 'Mrs. Ngozi Nwosu',
      role: 'parent',
      phone: '+234 803 741 2201',
      isActive: true,
      isDemo: true,
    });
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash: bcrypt.hashSync('Crestview@2026', 10),
        role: 'parent',
        isActive: true,
        isDemo: true,
      },
    }
  );

  if (parent) {
    await Parent.updateOne(
      { _id: parent._id },
      {
        $set: {
          userId: user._id,
          isActive: true,
          isDemo: true,
        },
      }
    );
  } else {
    const amara = await Student.findOne({
      studentId: 'CRV-2026-0142',
    }).lean();

    const chinedu = await Student.findOne({
      studentId: 'CRV-2026-0215',
    }).lean();

    await Parent.create({
      userId: user._id,
      parentId,
      fullName: 'Mrs. Ngozi Nwosu',
      email,
      phone: '+234 803 741 2201',
      address: '42 Allen Avenue, Ikeja, Lagos',
      relationship: 'Mother',
      occupation: 'Architect',
      children: [amara._id, ...(chinedu ? [chinedu._id] : [])],
      isActive: true,
      isDemo: true,
    });
  }

  console.log('Demo parent account repair completed.');
  console.log('Parent ID:', parentId);
  console.log('Parent email:', email);
}