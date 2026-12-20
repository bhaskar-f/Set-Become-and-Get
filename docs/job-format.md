# Job post format (v2)

Status: tier 1 built (paste editor, job page, eligibility check, profile fields, Eligibility Checker page); old format removed. Decided 4 Dec 2026.

Implementation: [`frontend/job-format.js`](../frontend/job-format.js) parses and checks the answer, converts the Markdown to `contentDocument`, builds the payload and evaluates eligibility. Its eligibility block is copied verbatim into [`backend/src/services/eligibility.js`](../backend/src/services/eligibility.js) for job matching; `frontend/job-format.test.js` fails if the copies differ. The paste screen is `renderPasteEditor` in `frontend/admin.js`. Only jobs saved from it (`formatVersion: 2`) can be submitted, approved or published.

## Goal

One job format that authors can fill in minutes, that shows clearly on the job page, and that every later automation step reuses.

| Tier | How a post is created | Uses |
|---|---|---|
| 1 | Author copies the AI prompt, pastes notification + prompt into any AI, pastes the answer into admin | This format |
| 2 | Author uploads the PDF; the server calls an AI with the same prompt | Same format, same checks |
| 3 | Discovery finds new notices on official sites and sends them to tier 2 | Same format, same checks |

The prompt lives in [`backend/src/data/job-ai-prompt.md`](../backend/src/data/job-ai-prompt.md). Tiers 1 and 2 must use that one file.

## The format: two parts

**Part A: JSON.** Facts the site acts on: search, filters, sorting, expiry, deadline reminders, job matching and the eligibility check. Validated strictly.

**Part B: Markdown article.** Everything a candidate reads. Fixed list of H2 headings in a fixed order, any of which may be left out. Rendered in the existing paper design with a table of contents.

The author pastes the AI's full answer. The admin page extracts the ```json and ```markdown blocks.

## How Part A maps to the Job model

Existing field names are kept where other code already reads them, so search, reminders, expiry and matching need few changes.

| Pasted JSON | Job field | Read by |
|---|---|---|
| title | title | search, reminders, announcements |
| organization | organization | search, publish check |
| board | board (lookup by slug) + boardName | filters, search, matching |
| category | category | search, deadline alerts, matching |
| location | location | search, matching |
| advertisementNumber | advertisementNumber (new) | job page |
| totalVacancies | vacancyCount | job page, cards |
| dates.applyStart / applyEnd / exam | applicationStartDate / applicationDeadline / examDate | sorting, expiry, deadline alerts |
| dates.feeLastDate | feeLastDate (new) | job page |
| links.notification / apply / website | officialNotificationUrl / officialApplyUrl / officialWebsite | job page, duplicate checks |
| posts[] | posts[] (simplified, see below) | eligibility check, matching |
| — | qualification (derived: lowest level across posts) | search, matching |
| — | ageMin / ageMax / ageCutoffDate (derived: widest range) | matching |
| uploads[] | articleData.uploads, returned as `uploads` | "Get your files ready" on the job page |
| Part B | article (new, Markdown string) | job page, search (`description` = Overview text) |

### New `posts[]` shape

```
name, vacancies,
age: { min, max, cutoffDate },
relaxationYears: { OBC, SC, ST, EWS, PwD, ExServicemen },
qualification: { level, detail },
gender, domicileRequired, otherConditions[]
```

`qualification.level` is a fixed list (8th, 10th, 12th, iti, diploma, graduate, postgraduate, doctorate, other), so the eligibility check compares levels instead of guessing from free text.

### `uploads[]`: files the form asks for

```
type (photo, signature, thumb, declaration, document), name, format (jpg, png, pdf),
widthPx, heightPx, widthCm, heightCm, minKb, maxKb, nameAndDate, note
```

Optional, and only what the notice states. The job page turns each entry into a button that opens the matching file tool with the sizes filled in (`uploadTool` in `job-format.js`); centimetres become pixels at 300 DPI. Jobs without `uploads` show the same tools with no sizes and tell the candidate to check the notice. To add sizes to an existing job, open it in the paste editor, add `uploads` to the JSON and save.

## Admin workflow (one screen)

1. **Copy AI prompt** button.
2. **Paste AI answer** box.
3. Checks:
   - Errors (block saving): no title, no organisation, invalid JSON, invalid date, no posts.
   - Warnings (allowed, shown in yellow): no last date; last date in the past; post vacancies don't add up to the total; a link that is not `.gov.in`, `.nic.in` or the board's official site; an unknown H2 heading; a `posts` entry with no qualification level.
4. Preview of the job page beside the pasted text.
5. Save draft → Submit for review → Publish (existing workflow).

Editing an existing job opens the same screen, pre-filled with its JSON and Markdown.

## Job details page

1. Top card: organisation, board, last date with days left, total vacancies, Apply and Notification buttons.
2. Eligibility check, per post, from the user's profile:
   - ✅ eligible, ❌ not eligible with the reason, or ⚠️ check manually (when `otherConditions`, gender or domicile can't be evaluated).
   - Signed-out users can enter date of birth, category and qualification on the page without an account.
3. Table of contents, then the article.

## User profile

The profile stores date of birth, education level and, under `preferences.eligibility`: gender, reservation category (General, OBC, SC, ST, EWS), PwD and ex-serviceman. The job page and the Eligibility Checker page (`/services/eligibility`, which checks every open job at once) prefill from it; visitors can enter the same details without an account (kept only in their browser).

## Removed

The old structured job fields and editors, document templates and saved sections (pages and `/api/author/*` routes), per-field Hindi/Bengali job translations, the translation preview page, and seeded demo jobs. Jobs promoted from Job Discovery start as drafts and must be completed in the paste editor.

## Later

- Hindi and Bengali: an optional translated article per language, pasted the same way.
- Tier 2 (in-app AI) and tier 3 (discovery feeding tier 2).
- Change log on the job page ("Last date extended to …").
