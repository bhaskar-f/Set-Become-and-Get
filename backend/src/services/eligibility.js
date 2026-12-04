// Eligibility rules shared with the website (frontend/job-format.js).
// Do not edit the block below here only: change frontend/job-format.js and copy the block across.
"use strict";
  // <eligibility> This block is copied verbatim into backend/src/services/eligibility.js
  // (job-format.test.js fails if the two copies differ).
  const LEVELS = {
    BELOW_10TH: { label: "Below 10th", rank: 0 },
    CLASS_10: { label: "10th / Matriculation", rank: 1 },
    CLASS_12: { label: "12th / Higher Secondary", rank: 2 },
    ITI: { label: "ITI", rank: 2, specific: true },
    CERTIFICATE: { label: "Certificate", rank: 2, specific: true },
    DIPLOMA: { label: "Diploma", rank: 3, specific: true },
    ADVANCED_DIPLOMA: { label: "Advanced Diploma", rank: 3, specific: true },
    BACHELORS: { label: "Bachelor's degree", rank: 4 },
    PROFESSIONAL: { label: "Professional degree", rank: 4, specific: true },
    PG_DIPLOMA: { label: "Postgraduate Diploma", rank: 5, specific: true },
    MASTERS: { label: "Master's degree", rank: 5 },
    DOCTORAL: { label: "PhD", rank: 6 },
    OTHER: { label: "Other qualification", rank: null },
  };
  const RESERVATION = ["General", "OBC", "SC", "ST", "EWS"];
  function ageOn(dateOfBirth, onDate) {
    const dob = new Date(dateOfBirth), at = new Date(onDate);
    if (Number.isNaN(dob.getTime()) || Number.isNaN(at.getTime())) return null;
    let age = at.getUTCFullYear() - dob.getUTCFullYear();
    if (at.getUTCMonth() < dob.getUTCMonth() || (at.getUTCMonth() === dob.getUTCMonth() && at.getUTCDate() < dob.getUTCDate())) age--;
    return age;
  }
  // candidate: { dateOfBirth, reservation: General|OBC|SC|ST|EWS, pwd, exServiceman, gender: female|male|other, qualificationLevel }
  // Returns status "eligible" (no failed rule; "checks" may still list conditions to confirm),
  // "not_eligible" (a rule clearly fails) or "incomplete" (details are missing to judge).
  function evaluatePost(post, candidate, job = {}) {
    const fails = [], checks = [], passes = [];
    const age = post.age || {};
    if (age.min != null || age.max != null) {
      const cutoff = age.cutoffDate || job.applicationDeadline || new Date().toISOString();
      const years = candidate.dateOfBirth ? ageOn(candidate.dateOfBirth, cutoff) : null;
      if (years == null) checks.push("Add your date of birth to check the age limit.");
      else {
        const relax = post.relaxationYears || {};
        const category = RESERVATION.includes(candidate.reservation) && candidate.reservation !== "General" ? candidate.reservation : null;
        const extra = (category && Number(relax[category]) || 0) + (candidate.pwd && Number(relax.PwD) || 0);
        const max = age.max != null ? age.max + extra : null;
        const on = String(cutoff).slice(0, 10);
        if (age.min != null && years < age.min) fails.push(`You are ${years} on ${on}; the minimum age is ${age.min}.`);
        else if (max != null && years > max) {
          const message = `You are ${years} on ${on}; the maximum age is ${max}${extra ? ` including ${extra} years' relaxation` : ""}.`;
          if (candidate.exServiceman && relax.ExServicemen != null) checks.push(`${message} Ex-servicemen relaxation (${relax.ExServicemen} years, per the notice's rules) may still make you eligible.`);
          else fails.push(message);
        } else passes.push(`Age ${years} on ${on} is within ${age.min ?? "any"}–${max ?? "any"}${extra ? ` (includes ${extra} years' relaxation)` : ""}.`);
        if (category && relax[category] == null)
          checks.push(`The notice data has no age relaxation listed for ${category}; check the notification.`);
      }
    }
    const required = post.qualification?.level;
    if (required && LEVELS[required]) {
      const need = LEVELS[required], have = LEVELS[candidate.qualificationLevel];
      if (!have) checks.push(`Requires ${need.label}${post.qualification.detail ? `: ${post.qualification.detail}` : ""}. Add your highest qualification to check.`);
      else if (candidate.qualificationLevel === required || (!need.specific && need.rank != null && have.rank != null && have.rank > need.rank))
        passes.push(`Education level meets ${need.label}.`);
      else if (need.rank != null && have.rank != null && have.rank < need.rank)
        fails.push(`Requires ${need.label}; your highest qualification is ${have.label}.`);
      else checks.push(`Requires ${need.label}; check whether your qualification is accepted.`);
      if (post.qualification.detail && !fails.length) checks.push(`Required qualification: ${post.qualification.detail}`);
    } else if (post.qualification?.detail) checks.push(`Required qualification: ${post.qualification.detail}`);
    if (post.gender && post.gender !== "any") {
      if (candidate.gender && candidate.gender !== post.gender) fails.push(`Only ${post.gender} candidates may apply.`);
      else if (!candidate.gender) checks.push(`Only ${post.gender} candidates may apply.`);
    }
    if (post.domicileRequired) checks.push(`Must be a resident of ${post.domicileRequired}.`);
    (post.otherConditions || []).forEach((item) => checks.push(item));
    const status = fails.length ? "not_eligible" : checks.some((item) => /^Add your/.test(item)) ? "incomplete" : "eligible";
    return { status, fails, checks, passes };
  }
  // </eligibility>

module.exports = { LEVELS, RESERVATION, ageOn, evaluatePost };
