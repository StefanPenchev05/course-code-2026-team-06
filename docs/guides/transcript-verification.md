# Verify a tutor application with a synthetic transcript

## Start the isolated demo

Use the [frontend rebuild environment](../frontend-rebuild/run.md). On a fresh checkout run its setup and large synthetic seed first. Install Python 3.10+ and the pinned dependency in a virtual environment using `python -m pip install -r backend/internal/tutoring/infrastructure/pdf/requirements.txt`. Set `TUTTI_TRANSCRIPT_PYTHON` to that environment's Python executable. On this Windows demo the rebuild launcher also discovers `%LOCALAPPDATA%\TuttiDemo\tools\transcripts\Scripts\python.exe`.

Run `python infra/rebuild.py transcripts` to migrate the isolated database and bind the verified synthetic applicants and three dedicated browser-test identities. Run `python infra/rebuild.py api` and `python infra/rebuild.py web` in separate terminals. The launcher selects `TUTTI_TRANSCRIPT_MODE=synthetic-delete-on-decision`. The API also requires development mode. Real-data deployments require a separately approved evidence and retention procedure. Open [Tutti](http://127.0.0.1:5174/login) and choose university sign-in. From the repository root, `node frontend/tests/rebuild-transcripts.mjs` creates the four example cases via the actual upload API. Re-running it preserves existing decisions. Run the same command with `--verify` to exercise three separate accounts through Keycloak and the browser UI. This verifies matching approval, corrected-grade approval, scan rejection, invalid uploads, download and retention. The four pending examples remain available for the demonstration. Use `--accessibility` with the fresh upload account and the pending mismatch to run the responsive accessibility checks.

## Try both sides

1. Sign in as **tutti-demo-c3-upload**. Open **Become a tutor**, choose **Linear Algebra I (PEER-001)**, enter **17.50**, add a tutoring description and choose [matching-grade.pdf](../../backend/tests/fixtures/transcripts/matching-grade.pdf). Submit and check **Grade matches** under **Your applications**. The status is pending.
2. In a separate browser profile sign in as **tutti-demo-c3-second**. Use the same subject, declare **18.00**, and upload [mismatching-grade.pdf](../../backend/tests/fixtures/transcripts/mismatching-grade.pdf). The extracted grade is **16.50**. To demonstrate a scan instead, choose [scanned-transcript.pdf](../../backend/tests/fixtures/transcripts/scanned-transcript.pdf).
3. Sign in as **tutti-demo-coordinator**. Open **Tutor applications**, choose a pending case, inspect both grades and download the original PDF. Try approving a mismatch with an empty note. The UI requires a note and the API returns 422. Record the independently verified eligible grade and the basis for the decision, or reject with a reason if eligibility cannot be established.
4. Refresh both views. The decision, extraction and review timestamps persist. Download disappears and the same coordinator download URL now returns 404. The applicant sees the rejection reason when applicable. A second decision returns 409.
5. For a privacy check, open that pending case and its download URL as **tutti-demo-arts** (different faculty). Both return 404. An applicant using the coordinator download route receives 403. Signed out, the API returns 401.

All C3 identities use the rebuild's existing demo password. Retrieve it locally in PowerShell with `(Get-Content -Raw "$env:LOCALAPPDATA\TuttiDemo\rebuild\environment.json" | ConvertFrom-Json).password`.

## Ready-made cases

| Applicant suffix after `tutti-demo-c3-` | PDF | Declared | Extracted | Finding |
|---|---|---:|---:|---|
| match | matching-grade.pdf | 17.50 | 17.50 | MATCH |
| mismatch | mismatching-grade.pdf | 18.00 | 16.50 | MISMATCH |
| missing | subject-not-found.pdf | 17.50 | — | SUBJECT_NOT_FOUND |
| scan | scanned-transcript.pdf | 17.50 | — | UNREADABLE |

The [fixture directory](../../backend/tests/fixtures/transcripts/) also contains decimal-comma (17.50), below-minimum-grade (12.00), missing-grade, password-protected and conflicting-grades examples. The last three require manual review. The 41-page page-limit fixture also requires manual review. The text fixture is rejected with HTTP 422. To reproduce the files, install ReportLab, Pillow and pypdf and run `python infra/transcript_examples.py`. The two upload accounts begin without a C3 application. A decision is durable. Use rejection to repeat an upload with the same account and subject when testing unverified evidence.

See [Tutoring](../modules/tutoring.md) for parsing boundaries, access rules, resource limits and the demo retention policy. The [verification record](../verification/c3-transcripts.md) lists commands, results and coverage limits.
