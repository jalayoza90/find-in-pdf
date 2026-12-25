import { InferSchemaType, Schema, Types, model } from 'mongoose';

const transactionSchema = new Schema({
  statementId: { type: Schema.Types.ObjectId, ref: 'Statement', required: true, index: true },
  transactionDate: { type: Date, required: true, index: true },
  postingDate: { type: Date, default: null, index: true },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  merchantName: { type: String, default: null, trim: true, maxlength: 200, index: true },
  category: { type: String, default: 'OTHER', trim: true, uppercase: true, index: true },
  subCategory: { type: String, default: null, trim: true, uppercase: true },
  amount: { type: Number, required: true, min: 0.01 },
  debitAmount: { type: Number, default: null, min: 0 },
  creditAmount: { type: Number, default: null, min: 0 },
  currency: { type: String, default: 'INR', uppercase: true, minlength: 3, maxlength: 3 },
  transactionType: { type: String, required: true, enum: ['DEBIT', 'CREDIT'] },
  bankName: { type: String, default: null, trim: true, index: true },
  accountType: { type: String, enum: ['CREDIT_CARD', 'SAVINGS_ACCOUNT', 'CURRENT_ACCOUNT'], default: null },
  accountLastFour: { type: String, default: null, match: /^\d{4}$/, index: true },
  referenceNumber: { type: String, default: null, trim: true, maxlength: 100 },
  searchText: { type: String, required: true, lowercase: true },
  extractionConfidence: { type: Number, required: true, min: 0, max: 1 },
  isVerified: { type: Boolean, default: false, required: true },
  sourcePageNumber: { type: Number, min: 1, default: null },
  transactionFingerprint: { type: String, required: true, select: false },
  extractionOccurrence: { type: Number, required: true, min: 1, select: false }
}, { timestamps: true, versionKey: false });

transactionSchema.index({ statementId: 1, transactionFingerprint: 1 }, { unique: true });
transactionSchema.index({ statementId: 1, transactionDate: -1 });
transactionSchema.index({ bankName: 1, accountLastFour: 1, transactionDate: -1 });
transactionSchema.index({ category: 1, transactionDate: -1 });
transactionSchema.index({ searchText: 'text' });

export type TransactionRecord = InferSchemaType<typeof transactionSchema> & { statementId: Types.ObjectId };
export const Transaction = model('Transaction', transactionSchema);
