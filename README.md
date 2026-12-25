# Statement Analyzer

Statement Analyzer will accept Indian bank and credit card statement PDFs, extract and review transactions, provide server-side search and reporting, and export filtered results to Excel.

## Architecture

- **Frontend:** Angular 20 standalone application with Angular Material, routing, reactive forms, and an `HttpClient` API boundary. Feature areas: dashboard, uploads/statements, transaction search/review, reports, and settings.
- **Backend:** TypeScript Node.js/Express REST API. Controllers handle HTTP concerns; services contain business logic; Mongoose models provide persistence; Zod validates requests. PDF parsing, classification, storage, and XLSX export are separate service boundaries.
- **Persistence:** MongoDB `Statement`, `Transaction`, and `ExtractionLog` collections. Index transaction date and statement/account/category/search fields, plus common compound filters. De-duplication will use statement-scoped stable transaction fingerprints and must retain repeated legitimate transactions.
- **Document processing:** Private local storage behind a storage interface; content-checked upload; selectable-text extraction with OCR fallback; common parser contract with bank-specific and generic parsers. Low-confidence records go to review before being trusted.
- **Security and operations:** Separate environment configuration, Helmet, rate limiting, restricted CORS, upload limits, private download routes, and authentication-ready middleware. Never commit statement PDFs or secrets.

### Planned repository layout

```text
frontend/                 Angular application
backend/src/
  config/ controllers/ middleware/ models/ routes/ validators/
  services/{pdf,extraction,classification,export,storage}/
  parsers/{hdfc,icici,sbi,axis,kotak,generic}/
```

## Implementation plan

1. **Foundation:** establish frontend/backend projects, MongoDB configuration, Angular Material, environment examples, and a health endpoint.
2. **PDF upload (current phase):** multi-file UI, validation, private local storage abstraction, and statement records.
3. **Extraction:** text extraction, OCR fallback, parser interface and generic/bank parsers, normalization and confidence.
4. **Persistence (current phase):** transaction schema, indexes, safe idempotency and duplicate handling.
5. **Search (current phase):** validated server-side query/filter/pagination, classification, and search UI.
6. **Excel export:** selected/filtered server-side exports with transaction and summary worksheets.
7. **Dashboard/reports:** date/bank scoped summaries and charts.
8. **Review/security:** correction and verification workflow, hardening, and automated tests.
9. **Finalization:** performance, documentation, and production build checks.

Work will stop after each phase for review, as requested.

## Phase 1 setup

Requirements: Node.js 20.19+ (or a compatible current Node 22 LTS), npm 10+, and MongoDB 7+ locally or an Atlas URI. The available shell currently has Node 14.17.3/npm 6.14.13, which cannot install or run this Angular 20 / modern TypeScript toolchain. Upgrade Node before installing dependencies.

```sh
cp backend/.env.example backend/.env
npm install
npm run dev
```

The frontend runs at `http://localhost:4200` and calls the backend directly at `http://localhost:3000/api`. The browser origin is allowed by backend CORS using `FRONTEND_ORIGIN`. The API health check is `GET http://localhost:3000/api/health`. MongoDB is configured through `MONGODB_URI`; the health endpoint reports whether the database connection is ready. Change `frontend/src/environments/environment.ts` when the API has a different address.

## Upload API

- `GET /api/config` returns the configured per-file size and batch-count limits.
- `POST /api/statements/upload` accepts multipart `files` fields. It validates file extension, MIME type, PDF signature, and size; stores accepted files under the private `STORAGE_DIRECTORY`; and returns per-file `UPLOADED`, `DUPLICATE`, or `FAILED` results.
- `GET /api/statements` lists the latest 200 statement records without exposing storage paths or content hashes.

The UI sends files individually so one failed upload does not prevent other selected files from saving. Exact PDF content is deduplicated using SHA-256; this does not compare transaction values. New records remain `UPLOADED` until extraction is requested.

## PDF extraction

`POST /api/statements/:id/extract` extracts selectable text with `pdf-parse`, and uses Tesseract.js OCR for scanned or text-poor pages. It detects HDFC, ICICI, SBI, Axis, and Kotak format headers, otherwise selects the generic parser. The response contains statement metadata, normalized transaction records, extraction confidence, source page, parser/method, review warnings, and persistence counts.

OCR defaults to English (`OCR_LANGUAGE=eng`) and is limited to 40 pages per request (`MAX_OCR_PAGES`). Tesseract may need to fetch its English language data when it runs for the first time. The upload UI has an **Extract / retry** action and shows up to 20 preview rows.

Run parser tests with `npm run test -w backend` after installing dependencies under Node 20.19+.

## Transaction persistence

The `Transaction` collection stores numeric INR amounts, debit/credit values, extraction confidence, and verification state. It has single-field search/filter indexes plus statement/date, bank/account/date, category/date, and text-search indexes. Reprocessing fingerprints normalized transaction content within each statement and numbers identical occurrences separately. This makes reruns idempotent while preserving two identical-looking transactions in one statement and repeated transactions across statements. Empty extraction results do not erase previously saved transactions; stale unverified records are reconciled after a non-empty successful extraction.

## Transaction search

- `GET /api/transactions/search` and `GET /api/transactions` accept `q`, `startDate`, `endDate`, `bankName`, `accountLastFour`, `category`, `transactionType`, `minAmount`, `maxAmount`, `page`, `pageSize`, `sortBy`, and `sortOrder`.
- `GET /api/transactions/filters` returns available banks/accounts and supported categories.
- Search and all filters run in MongoDB with validated, allowlisted query values. Search terms expand known aliases, so `petroleum` includes PETROL, HPCL, IOCL, BPCL, Bharat Petroleum, Shell, Nayara, and related fuel descriptions.
- Responses include server-paginated rows, matching count, debit/credit/expenditure totals, and the active query summary.

## API

Phase 1 exposes `GET /api/health`, returning service and database readiness. Later API routes will be documented here as they are implemented.
