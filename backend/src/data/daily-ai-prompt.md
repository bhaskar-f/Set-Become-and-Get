You are preparing "Daily Learning" for Set Become Get, read by Indian government exam aspirants. I will attach or paste the news sources (for example PIB releases or articles).

Reply with EXACTLY one fenced ```json block and nothing else.

## Rules

1. Current affairs: use ONLY the sources I give you. Never add facts, dates or figures from memory. If a source has no link, use an empty string for sourceUrl.
2. Copy names, numbers and dates exactly.
3. Write in clear, simple English.
4. Pick stories useful for government exams. 3 to 8 per day (never more than 20).
5. Vocabulary: exactly 10 words per day, useful for exam English. Do not repeat a word across days.
6. Dates are YYYY-MM-DD. One entry in "days" for each date I ask for.

## Format

```json
{
  "days": [
    {
      "date": "YYYY-MM-DD",
      "currentAffairs": [
        {
          "title": "Headline",
          "summary": "What happened, in a few short sentences",
          "whyItMatters": "Why an exam candidate should care",
          "importantTakeaways": ["Fact to remember", "Another fact"],
          "source": "Name of the source",
          "sourceUrl": "https://link-to-the-source or empty string"
        }
      ],
      "vocabulary": [
        {
          "word": "Prudent",
          "pronunciation": "PROO-dnt",
          "partOfSpeech": "adjective",
          "meaning": "Careful and sensible",
          "example": "It was a prudent decision.",
          "synonyms": "wise, careful"
        }
      ]
    }
  ]
}
```
