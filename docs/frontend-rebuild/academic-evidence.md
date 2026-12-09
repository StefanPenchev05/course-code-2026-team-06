# Academic evidence and coordinator review

## Implemented qualification workflow

A verified applicant selects a subject in their current program, enters a decimal grade and submits a description. The authorized faculty coordinator can inspect the declaration, approve the application or reject it with a reason. The server applies the published eligibility policy and records the decision. Discovery exposes the approved offering and aggregate rating. The current API has no transcript upload, extraction job, evidence store, reviewer attachment read or evidence verification endpoint.

## Proposed contract for U03 and U04

The following design needs a backend decision and institutional review before implementation. The application service would link an evidence record to one application and its selected canonical subject. Authenticate the owner on upload and derive the reviewer faculty from the application. Issue short-lived, authorized read access for the assigned review. Reject requests from unrelated students, tutors and coordinators. Keep bytes in encrypted private storage using random object names. Prevent public paths, indexing and caching. Keep grades, filenames and extracted content out of notifications, logs and WebSocket payloads.

| Data | Purpose and proposed access |
| --- | --- |
| Original PDF, content type, size and digest | Validate integrity and support a bounded review. Applicant and authorized reviewer only |
| Application ID, selected subject ID and declared grade | Existing qualification inputs. Applicant and faculty review |
| Candidate grade, subject match, extraction outcome | Private reviewer suggestion for the selected subject only. Discard unrelated subject rows during processing |
| Human verification status, reviewer, timestamp, decision and correction note | Explain the decision and distinguish the declaration, suggestion and reviewed result |
| Audit metadata | Record actor, object reference, status transition, timestamp and access outcome without copying document contents |

Use bounded, streamed uploads, byte-level PDF validation, malware screening, size/page/time limits and an isolated local parser. Refuse encrypted or unsupported inputs with an actionable message. Repeated or interrupted uploads should resume or replace an incomplete object through an idempotent application-scoped operation. A background failure must preserve the application and its declaration. Release partial uploads under an approved lifecycle policy. Do not send documents to external extraction services.

Show a candidate only when extraction finds a plausible match. A coordinator checks the selected subject, source page and grade before confirming. For a mismatch or ambiguous mapping, allow an authorized correction with a reason, or return the application for clearer evidence under an agreed policy. A failed parse permits manual review or resubmission. Approval remains a separate explicit decision with the existing eligibility checks. A low grade, extraction timeout or lost network response must never produce an approval.

U03 requires agreement on accepted academic evidence, supported layouts, subject matching and reviewer responsibilities. U04 requires an approved retention, deletion, access logging and appeal policy for the source and derived data. No retention period has been assumed.

## Synthetic acceptance inputs

Run `python infra/transcript_examples.py` with ReportLab, Pillow and pypdf installed. It creates private fixtures in the rebuild runtime directory. The scan has an image-only page. The locked file uses a fixture-only password specified in the generator. All examples use fictional data.

| Cases | Expected result for a future implementation |
| --- | --- |
| Valid, decimal | Suggest the exact selected subject and decimal grade, await reviewer verification |
| Missing subject, duplicate name, ambiguous mapping | Explain the uncertainty, require a manual match or new evidence |
| Declared mismatch, incorrect extraction, unreadable grade | Display source and declared values to the reviewer, record correction and reason |
| Below threshold | Apply the current policy to the human-verified value |
| Scanned, password-protected, malformed, unsupported | Distinguish manual-review cases from invalid uploads and permit safe resubmission |
| Interrupted upload, duplicate retry | Simulate dropped connection, retry with the same operation ID, verify one complete object |
| Unauthorized read | Exercise another applicant, unrelated tutor, foreign coordinator, suspended user and expired link. Check denial and private audit handling |

The fixtures exercise input generation today. End-to-end evidence authorization, parser correctness and deletion tests depend on the proposed backend implementation.
