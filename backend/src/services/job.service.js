const { Job, Board, AuditLog } = require("../models");
const mongoose = require("mongoose");
const { pagination, pageMeta } = require("../utils/pagination");
const { AppError } = require("../utils/http");
const { slugify } = require("./source.service");
const { isYoutubeUrl } = require("../utils/urls");
const { earliestOpenDeadline } = require("../utils/deadline");
const { background } = require("../utils/background");
const HEAVY_FIELDS = { article: 0, articleData: 0, contentDocument: 0 };
function filtersFrom(query) {
  const filter = { status: "PUBLISHED" };
  for (const key of ["category", "location", "qualification", "organization"])
    if (query[key])
      filter[key] = new RegExp(`^${escapeRegex(query[key])}$`, "i");
  if (query.board) filter.board = query.board;
  if (query.tag) filter.tags = query.tag.toLowerCase();
  if (query.excludeJobId && mongoose.isValidObjectId(query.excludeJobId))
    filter._id = { $ne: new mongoose.Types.ObjectId(query.excludeJobId) };
  if (query.deadlineBefore)
    filter.applicationDeadline = {
      ...filter.applicationDeadline,
      $lte: new Date(query.deadlineBefore),
    };
  if (query.deadlineAfter)
    filter.applicationDeadline = {
      ...filter.applicationDeadline,
      $gte: new Date(query.deadlineAfter),
    };
  if (query.status && ["ADMIN", "SUPER_ADMIN", "AUTHOR"].includes(query._role))
    filter.status = query.status;
  return filter;
}
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
// Newest first is for the app's "New" list; every other list keeps the nearest deadline first.
const orderFor = (query) => (query.sort === "newest" ? { publishedAt: -1, createdAt: -1, _id: -1 } : { applicationDeadline: 1, _id: 1 });
async function list(query, role) {
  const { page, limit, skip } = pagination(query);
  const q = (query.q || "").trim();
  const filter = filtersFrom({ ...query, _role: role });
  if (query.board && !/^[a-f\d]{24}$/i.test(query.board)) {
    const board = await Board.findOne({
      slug: query.board.toLowerCase(),
    }).select("_id");
    filter.board = board?._id || new mongoose.Types.ObjectId();
  }
  if (q) {
    const stages = [
      {
        $search: {
          index: "jobs_search",
          compound: {
            must: [
              {
                text: {
                  query: q,
                  path: [
                    "title",
                    "organization",
                    "boardName",
                    "tags",
                    "category",
                    "qualification",
                    "location",
                    "description",
                  ],
                },
              },
            ],
            filter:
              role === "ADMIN" || role === "SUPER_ADMIN" || role === "AUTHOR"
                ? [{ equals: { path: "status", value: filter.status } }]
                : [{ equals: { path: "status", value: "PUBLISHED" } }],
          },
        },
      },
      {
        $match: Object.fromEntries(
          Object.entries(filter).filter(([key]) => key !== "status"),
        ),
      },
      { $sort: orderFor(query) },
      {
        $facet: {
          data: [
            { $skip: skip },
            { $limit: limit },
            ...(["ADMIN", "SUPER_ADMIN"].includes(role) ? [] : [{ $project: HEAVY_FIELDS }]),
          ],
          total: [{ $count: "count" }],
        },
      },
    ];
    try {
      const [result] = await Job.aggregate(stages);
      const total = result?.total[0]?.count || 0;
      return {
        data: result?.data || [],
        pagination: pageMeta(page, limit, total),
      };
    } catch (error) {
      if (
        error.codeName === "AtlasSearchIndexNotFound" ||
        /search index/i.test(error.message)
      )
        throw new AppError(
          503,
          "SEARCH_NOT_CONFIGURED",
          "MongoDB Atlas Search index jobs_search is not configured.",
        );
      throw error;
    }
  }q
  // Lists never show the full notice, which is most of a job's size. Staff screens keep it.
  const [data, total] = await Promise.all([
    Job.find(filter)
      .select(["ADMIN", "SUPER_ADMIN"].includes(role) ? {} : HEAVY_FIELDS)
      .populate("board", "name slug")
      .sort(orderFor(query))
      .skip(skip)
      .limit(limit)
      .lean(),
    Job.countDocuments(filter),
  ]);
  return { data, pagination: pageMeta(page, limit, total) };
}
async function related(jobId, limit = 3) {
  if (!mongoose.isValidObjectId(jobId))
    throw new AppError(400, "INVALID_ID", "Invalid job id.");
  const current = await Job.findOne({
    _id: jobId,
    status: { $in: ["PUBLISHED", "EXPIRED"] },
  })
    .select("board category organization tags")
    .lean();
  if (!current) throw new AppError(404, "JOB_NOT_FOUND", "Job not found.");
  const or = [];
  if (current.board) or.push({ board: current.board });
  if (current.category)
    or.push({
      category: new RegExp(`^${escapeRegex(current.category)}$`, "i"),
    });
  if (current.organization)
    or.push({
      organization: new RegExp(`^${escapeRegex(current.organization)}$`, "i"),
    });
  if (current.tags?.length) or.push({ tags: { $in: current.tags } });
  if (!or.length) return [];
  const candidates = await Job.find({
    status: "PUBLISHED",
    _id: { $ne: current._id },
    $or: or,
  })
    .populate("board", "name slug")
    .sort({ applicationDeadline: 1, _id: 1 })
    .limit(100)
    .lean();
  return rankRelated(current, candidates, limit);
}
function rankRelated(current, candidates, limit = 3) {
  const tags = new Set(
    (current.tags || []).map((tag) => String(tag).toLowerCase()),
  );
  const score = (item) =>
    (current.board &&
    String(item.board?._id || item.board) === String(current.board)
      ? 8
      : 0) +
    (current.category &&
    item.category?.toLowerCase() === current.category.toLowerCase()
      ? 4
      : 0) +
    (current.organization &&
    item.organization?.toLowerCase() === current.organization.toLowerCase()
      ? 2
      : 0) +
    (item.tags || []).filter((tag) => tags.has(String(tag).toLowerCase()))
      .length;
  return candidates
    .filter(
      (item) =>
        String(item._id) !== String(current._id) && item.status === "PUBLISHED",
    )
    .sort((a, b) => score(b) - score(a))
    .slice(0, Math.min(3, limit));
}
function makeSlug(title) {
  const value = String(title || "").trim();
  return value
    ? `${slugify(value)}-${Date.now().toString(36)}`
    : `draft-${new mongoose.Types.ObjectId().toString()}`;
}
async function create(input, user) {
  if (input.howToApplyYoutubeUrl && !isYoutubeUrl(input.howToApplyYoutubeUrl))
    throw new AppError(
      400,
      "INVALID_YOUTUBE_URL",
      "Use a YouTube URL for how-to-apply videos.",
    );
  const board = input.board ? await Board.findById(input.board) : null;
  if (input.board && !board)
    throw new AppError(400, "INVALID_BOARD", "Board does not exist.");
  const created = await Job.create({
    ...input,
    board: board?._id,
    boardName: board?.name,
    slug: makeSlug(input.title),
    author: user._id,
    status: "DRAFT",
    verificationStatus: "UNVERIFIED",
  });
  await background("job_audit_failure", () => AuditLog.create({
    actor: user._id,
    actorRole: user.role,
    action: "job.created",
    targetType: "Job",
    targetId: String(created._id),
    summary: `Created draft ${created.title || "Untitled Draft"}`,
  }));
  return created;
}
async function update(jobId, input, user) {
  const job = await Job.findById(jobId);
  if (!job) throw new AppError(404, "JOB_NOT_FOUND", "Job not found.");
  if (user.role === "AUTHOR" && String(job.author) !== String(user._id))
    throw new AppError(
      403,
      "FORBIDDEN",
      "Authors can edit only their own jobs.",
    );
  if (
    user.role === "AUTHOR" &&
    job.status !== "DRAFT" &&
    job.status !== "REJECTED"
  )
    throw new AppError(
      409,
      "JOB_LOCKED",
      "Only draft or rejected jobs may be edited.",
    );
  if (input.howToApplyYoutubeUrl && !isYoutubeUrl(input.howToApplyYoutubeUrl))
    throw new AppError(
      400,
      "INVALID_YOUTUBE_URL",
      "Use a YouTube URL for how-to-apply videos.",
    );
  if (["PUBLISHED", "EXPIRED"].includes(job.status)) {
    const nextTitle = Object.prototype.hasOwnProperty.call(input, "title")
      ? input.title
      : job.title;
    const nextOrganization = Object.prototype.hasOwnProperty.call(
      input,
      "organization",
    )
      ? input.organization
      : job.organization;
    if (!nextTitle?.trim() || !nextOrganization?.trim())
      throw new AppError(
        400,
        "JOB_METADATA_REQUIRED",
        "Published jobs must keep a job title and recruiting organization.",
      );
  }
  const hasBoard = Object.prototype.hasOwnProperty.call(input, "board");
  const board =
    hasBoard && input.board ? await Board.findById(input.board) : null;
  if (hasBoard && input.board && !board)
    throw new AppError(400, "INVALID_BOARD", "Board does not exist.");
  Object.assign(job, input);
  if (hasBoard) {
    job.board = board?._id;
    job.boardName = board?.name;
  }
  if (input.title) job.slug = makeSlug(input.title);
  await job.save();
  return job;
}
async function submitReview(jobId, user) {
  const job = await Job.findById(jobId);
  if (!job) throw new AppError(404, "JOB_NOT_FOUND", "Job not found.");
  if (
    !["ADMIN", "SUPER_ADMIN"].includes(user.role) &&
    String(job.author) !== String(user._id)
  )
    throw new AppError(403, "FORBIDDEN", "You cannot submit this job.");
  if (!["DRAFT", "REJECTED"].includes(job.status))
    throw new AppError(
      409,
      "INVALID_WORKFLOW",
      "Only draft or rejected jobs can be submitted.",
    );
  if (job.formatVersion !== 2 || !job.contentDocument?.length)
    throw new AppError(
      400,
      "JOB_CONTENT_REQUIRED",
      "Paste the AI answer in the job editor and save it before submitting for review.",
    );
  job.status = "PENDING_REVIEW";
  job.rejectionReason = undefined;
  await job.save();
  await background("job_audit_failure", () => AuditLog.create({
    actor: user._id,
    actorRole: user.role,
    action: "job.submitted",
    targetType: "Job",
    targetId: String(job._id),
    summary: `Submitted ${job.title} for review`,
  }));
  return job;
}
async function review(jobId, reviewer, action, reason) {
  const job = await Job.findById(jobId);
  if (!job) throw new AppError(404, "JOB_NOT_FOUND", "Job not found.");
  if (
    job.status !== "PENDING_REVIEW" &&
    !(action === "publish" && job.status === "APPROVED") &&
    action !== "unpublish"
  )
    throw new AppError(
      409,
      "INVALID_WORKFLOW",
      "Job is not pending review or approved.",
    );
  if (
    ["approve", "publish"].includes(action) &&
    (!job.title?.trim() || !job.organization?.trim())
  )
    throw new AppError(
      400,
      "JOB_METADATA_REQUIRED",
      "Add a job title and recruiting organization before approving or publishing.",
    );
  if (["approve", "publish"].includes(action) && (job.formatVersion !== 2 || !job.contentDocument?.length))
    throw new AppError(
      400,
      "JOB_CONTENT_REQUIRED",
      "Open the job in the editor and paste the AI answer before approving or publishing.",
    );
  job.reviewedBy = reviewer._id;
  job.reviewedAt = new Date();
  if (action === "approve") job.status = "APPROVED";
  else if (action === "publish") {
    job.status = "PUBLISHED";
    job.publishedBy = reviewer._id;
    job.publishedAt = new Date();
    job.verificationStatus = "VERIFIED";
  } else if (action === "reject") {
    job.status = "REJECTED";
    job.rejectionReason =
      reason || "Please review and correct the submitted details.";
  } else if (action === "unpublish") job.status = "ARCHIVED";
  await job.save();
  const verb =
    {
      approve: "approved",
      publish: "published",
      reject: "rejected",
      unpublish: "unpublished",
    }[action] || action;
  await background("job_audit_failure", () => AuditLog.create({
    actor: reviewer._id,
    actorRole: reviewer.role,
    action: `job.${action}`,
    targetType: "Job",
    targetId: String(job._id),
    summary:
      `${verb} ${job.title}${action === "reject" ? `: ${job.rejectionReason}` : ""}`.slice(
        0,
        500,
      ),
  }));
  return job;
}
async function fetchExpired() {
  return Job.updateMany(
    { status: "PUBLISHED", applicationDeadline: { $lt: earliestOpenDeadline() } },
    { $set: { status: "EXPIRED" } },
  );
}
module.exports = {
  list,
  related,
  rankRelated,
  create,
  update,
  submitReview,
  review,
  fetchExpired,
  makeSlug,
};
