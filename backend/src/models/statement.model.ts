import { InferSchemaType, Schema, model } from 'mongoose';

const statementSchema = new Schema({
  fileName: { type: String, required: true },
  originalFileName: { type: String, required: true },
  filePath: { type: String, required: true },
  mimeType: { type: String, required: true, enum: ['application/pdf'] },
  fileSize: { type: Number, required: true, min: 1 },
  contentHash: { type: String, required: true, unique: true, select: false },
  bankName: { type: String, default: null },
  accountType: { type: String, enum: ['CREDIT_CARD', 'SAVINGS_ACCOUNT', 'CURRENT_ACCOUNT'], default: null },
  accountLastFour: { type: String, default: null },
  statementStartDate: { type: Date, default: null },
  statementEndDate: { type: Date, default: null },
  statementMonth: { type: String, default: null },
  totalTransactions: { type: Number, default: 0, min: 0 },
  totalDebit: { type: Number, default: 0, min: 0 },
  totalCredit: { type: Number, default: 0, min: 0 },
  processingStatus: {
    type: String,
    enum: ['UPLOADED', 'PROCESSING', 'REVIEW_REQUIRED', 'PROCESSED', 'FAILED'],
    default: 'UPLOADED',
    required: true
  },
  processingStartedAt: { type: Date, default: null },
  uploadedAt: { type: Date, default: Date.now, required: true },
  processedAt: { type: Date, default: null },
  errorMessage: { type: String, default: null }
}, { timestamps: false, versionKey: false });

export type StatementRecord = InferSchemaType<typeof statementSchema>;
export const Statement = model('Statement', statementSchema);
