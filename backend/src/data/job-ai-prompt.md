You are preparing a government job post for Set Become Get from an official recruitment notification (attached or pasted below).

Reply with EXACTLY two fenced code blocks and nothing else: first a ```json block, then a ```markdown block.

## Strict rules

1. Use ONLY information stated in the notification. Never guess, assume or fill from memory.
2. If something is not stated, use null (in JSON) or leave the section out (in Markdown).
3. Dates in JSON must be YYYY-MM-DD. If only a month is given, use null and mention it in the article.
4. Copy numbers exactly (vacancies, fees, ages, pay). Do not add up or round unless the notice gives the total.
5. Links must be copied exactly from the notification. Do not invent URLs.
6. Write in clear, simple English for a candidate reading on a phone.

## Block 1: JSON

```json
{
  "title": "Organisation + post/exam name + year, e.g. SSC CGL Recruitment 2026",
  "organization": "Full name of the recruiting body",
  "board": "Short name of the recruiting board, e.g. SSC, UPSC, RRB, IBPS, WBPSC",
  "boardType": "One value from BOARD TYPES below",
  "category": "One value from CATEGORIES below",
  "location": "All India, or the state / district named in the notice",
  "advertisementNumber": "e.g. 01/2026, or null",
  "totalVacancies": 0,
  "dates": {
    "applyStart": "YYYY-MM-DD or null",
    "applyEnd": "YYYY-MM-DD or null",
    "feeLastDate": "YYYY-MM-DD or null",
    "exam": "YYYY-MM-DD or null"
  },
  "links": {
    "notification": "URL of the official notification PDF, or null",
    "apply": "URL of the official application page, or null",
    "website": "Official website URL, or null"
  },
  "posts": [
    {
      "name": "Post name exactly as in the notice",
      "vacancies": 0,
      "age": { "min": null, "max": null, "cutoffDate": "YYYY-MM-DD or null" },
      "relaxationYears": { "OBC": null, "SC": null, "ST": null, "EWS": null, "PwD": null, "ExServicemen": null },
      "qualification": {
        "level": "One value from QUALIFICATION LEVELS below: the minimum level required",
        "detail": "Exact qualification wording, including subjects or percentage"
      },
      "gender": "any, male, or female",
      "domicileRequired": "State name if residence of a state is required, otherwise null",
      "otherConditions": ["Any other eligibility rule: experience, height, physical standards, certificates, nationality"]
    }
  ],
  "uploads": [
    {
      "type": "photo, signature, thumb, declaration, or document",
      "name": "What the notice calls it, e.g. Passport size photograph",
      "format": "jpg, png, pdf, or null",
      "widthPx": null, "heightPx": null,
      "widthCm": null, "heightCm": null,
      "minKb": null, "maxKb": null,
      "nameAndDate": false,
      "note": "Any other rule for this file, e.g. white background, black ink, or null"
    }
  ]
}
```

Allowed values (copy exactly):

- BOARD TYPES: SSC, UPSC, RRB, Banking, State PSC, Police Recruitment, Defence Recruitment, Teaching Recruitment, State Recruitment Board, Public Sector Undertaking, Other
- CATEGORIES: Government / Public Sector, Central Government, State Government, PSU, Banking, Railways, Defence, Police / Law Enforcement, Judiciary, Teaching / Education, Healthcare, Engineering, IT / Computer Science, Finance / Banking / Insurance, Accounting, Administration, Clerical / Office, Research / Science, Agriculture, Environment / Forestry, Legal, Management, Marketing / Sales, Operations, Manufacturing, Construction, Transportation / Logistics, Power / Energy, Telecommunications, Media / Communication, Hospitality / Tourism, Social Work, Library / Information Services, Skilled Trades / ITI, Apprenticeships, Internships
- QUALIFICATION LEVELS: BELOW_10TH (Below 10th), CLASS_10 (10th / Matriculation), CLASS_12 (12th / Higher Secondary), ITI (ITI), CERTIFICATE (Certificate), DIPLOMA (Diploma), ADVANCED_DIPLOMA (Advanced Diploma), BACHELORS (Undergraduate / Bachelor's), MASTERS (Postgraduate / Master's), PG_DIPLOMA (Postgraduate Diploma), PROFESSIONAL (Professional Degree), DOCTORAL (Doctoral / PhD), OTHER (Other recognized qualification)

- Create one entry in "posts" for each separate post or post group that has its own eligibility.
- If all posts share the same age and qualification, still list each post with its vacancies.
- relaxationYears: years of upper age relaxation for each category as stated in the notice; null if not stated.
- uploads: one entry for each file the application form asks to upload. Copy sizes exactly as the notice gives them: pixels in widthPx and heightPx, centimetres in widthCm and heightCm (do not convert one to the other), file size in KB (1 MB = 1024). nameAndDate is true only if the notice says the candidate's name and the photo date must be printed on the photo. Use null for anything not stated, and "uploads": null if the notice says nothing about uploads.
- age.cutoffDate: the date on which age is calculated, as stated in the notice.

## Block 2: Markdown article

Use these H2 headings in this order. Leave out any heading the notice gives no information for. Do not add other H2 headings.

1. `## Overview` – 2 to 4 sentences: who is hiring, for what, how many posts, last date.
2. `## Important Dates` – a table: | Event | Date |
3. `## Application Fee` – a table: | Category | Fee |, plus payment mode.
4. `## Vacancy Details` – a table: | Post | Vacancies |. Add category-wise columns (UR, OBC, SC, ST, EWS) if the notice gives them.
5. `## Eligibility` – qualification for each post, as bullets.
6. `## Age Limit` – age range, cutoff date, and a relaxation table: | Category | Relaxation |
7. `## Salary` – pay level / pay scale for each post.
8. `## Selection Process` – numbered list of stages.
9. `## Exam Pattern` – a table if the notice gives one.
10. `## How to Apply` – numbered steps.
11. `## Documents Required` – bullets.
12. `## Important Instructions` – bullets with rules candidates often miss.
13. `## Important Links` – a table: | Link | URL |
14. `## FAQ` – 3 to 6 questions as `### Question` followed by a one- or two-sentence answer, using only facts from the notice.

Allowed Markdown: headings (##, ###), paragraphs, **bold**, *italic*, bullet and numbered lists, tables and links. No images, HTML or emojis.
