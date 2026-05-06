const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String, trim: true },
    password: { type: String, select: false }, // null for Google/OTP-only users

    // Encrypted sensitive fields
    pan: { type: String }, // AES-256 encrypted
    aadhaar: { type: String }, // AES-256 encrypted

    role: {
      type: String,
      enum: ['user', 'ca', 'admin'],
      default: 'user',
    },

    googleId: { type: String },
    avatar: { type: String },

    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    // CA-specific fields
    caProfile: {
      licenseNo: String,
      specializations: [String], // ['GST', 'ITR', 'both']
      maxClients: { type: Number, default: 20 },
    },

    // Notification preferences
    notifyEmail: { type: Boolean, default: true },
    notifyWhatsapp: { type: Boolean, default: false },

    refreshTokens: [{ type: String, select: false }], // store hashed refresh tokens
  },
  { timestamps: true }
);

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Never expose sensitive fields in API response
userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.refreshTokens;
  delete obj.pan;
  delete obj.aadhaar;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
