# Recorded lectures

**Goal:** staff upload recorded lectures (MP4 or WebM) to private R2 storage; enrolled students watch them in the dashboard with resume and progress.

**Decision (user, 2026-12-17):** videos are stored in R2 only (no YouTube). Free Google Meet can't record, so teachers record with a screen recorder (e.g. OBS, saved as MP4) and upload the file.

## Design
- **Storage** (`lib/storage`): keys may end in `.pdf`, `.mp4` or `.webm`; `newKey(prefix, ext)`; content type follows the key. Videos are at most 2 GB (one presigned PUT; R2 allows 5 GB). Upload intents carry a purpose (`material` or `lecture`), and claiming checks the file's first bytes (`%PDF-`, MP4 `ftyp` at byte 4, WebM `1A 45 DF A3`). The local development store serves byte ranges so videos can seek.
- **Models:** `Lecture` (title, description, batches, courses, subject/chapter/topic, optional `liveClass` it records, `durationSec`, file key/name/size, `isFree`, `isPublished`, `uploadedBy`) and `LectureProgress` (lecture, student, position, duration, completed, lastWatchedAt; unique per pair).
- **Access:** as study material. Admins see everything; teachers see what they uploaded plus their batches' lectures, and edit only their own; students see published lectures for batches with active access, plus free ones.
- **Playback:** `GET /api/lectures/[id]/play` checks access and returns a 4-hour signed URL as JSON (one function call per play; the video then streams straight from R2). The player refetches the URL on error and resumes. `POST /api/lectures/[id]/progress` saves position every 60 s while playing, on pause, on end and when the page is hidden (about 60 calls per hour of viewing, inside Netlify's free invocations). Completed at 90 %.
- **Player:** native controls with `nodownload`, playback speed buttons, resume prompt, and a faint moving watermark with the student's email to discourage sharing screen recordings. (No DRM: a determined user can still save the stream.)
- **Pages:** `/admin/lectures`, `/teacher/lectures` (list, upload, edit, delete), `/student/lectures` (filters, progress) and `/student/lectures/[id]` (player and more lectures from the same subject). Nav entries for all three roles. A past class with a published recording shows "Watch recording". The student course page links to classes, lectures, material and tests.

## Verification
Unit and integration tests for keys, upload intents and claims for video, lecture access and scope, progress; Playwright: admin uploads a small MP4, the student finds it, opens the player and the play URL works. Lint, `tsc`, `npm test`, full Playwright, `next build`, desktop and phone screenshots.
