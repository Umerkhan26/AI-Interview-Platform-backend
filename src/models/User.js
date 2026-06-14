const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, minlength: 6, select: false },
    role: {
      type: String,
      enum: ['candidate', 'recruiter', 'admin'],
      default: 'candidate',
    },
    avatar: { type: String, default: '' },
    avatarPublicId: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },
    plan: {
      type: String,
      enum: ['free', 'professional', 'enterprise'],
      default: 'free',
    },
    interviewsUsedThisMonth: { type: Number, default: 0 },
    billingPeriodStart: { type: Date, default: Date.now },
    googleId: { type: String },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
    teamRole: { type: String, enum: ['owner', 'member'], default: 'owner' },
    publicSlug: { type: String, unique: true, sparse: true },
    calendarSyncEmail: { type: String, default: '' },
    emailVerificationToken: String,
    emailVerificationExpire: Date,
    resetPasswordToken: String,
    resetPasswordExpire: Date,
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
