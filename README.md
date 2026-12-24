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
4. **Persistence:** transaction schema, indexes, safe idempotency and duplicate handling.
5. **Search:** validated server-side query/filter/pagination, classification, and search UI.
6. **Excel export:** selected/filtered server-side exports with transaction and summary worksheets.
7. **Dashboard/reports:** date/bank scoped summaries and charts.
8. **Review/security:** correction and verification workflow, hardening, and automated tests.
9. **Finalization:** performance, documentation, and production build checks.

Work will stop after each phase for review, as requested.

## Phase 1 setup

Requirements: Node.js 20.19+ (or a compatible current Node 22 LTS), npm 10+, and MongoDB 7+ locally or an Atlas URI. The available shell currently has Node 14.17.3/npm 6.14.13, which cannot install or run this Angular 20 / modern TypeScript toolchain. Upgrade Node before installing dependencies.

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm install
npm run dev
```

The API health check is `GET http://localhost:3000/api/health`. The frontend development server uses `http://localhost:4200` and proxies `/api` to the backend. MongoDB is configured through `MONGODB_URI`; the health endpoint reports whether the database connection is ready.

## Upload API

- `GET /api/config` returns the configured per-file size and batch-count limits.
- `POST /api/statements/upload` accepts multipart `files` fields. It validates file extension, MIME type, PDF signature, and size; stores accepted files under the private `STORAGE_DIRECTORY`; and returns per-file `UPLOADED`, `DUPLICATE`, or `FAILED` results.
- `GET /api/statements` lists the latest 200 statement records without exposing storage paths or content hashes.

The UI sends files individually so one failed upload does not prevent other selected files from saving. Exact PDF content is deduplicated using SHA-256; this does not compare transaction values. New records remain `UPLOADED` until the extraction phase is implemented.

## API

Phase 1 exposes `GET /api/health`, returning service and database readiness. Later API routes will be documented here as they are implemented.
