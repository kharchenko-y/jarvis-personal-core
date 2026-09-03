import { createHash } from "node:crypto";

const MAX_PREVIEW = 800;

export function createMoodleAssignmentsAdapter({ client, account, now = Date.now }) {
  if (!client || typeof client.listCourses !== "function" || typeof client.listAssignments !== "function") {
    throw new TypeError("Moodle client with course and assignment reads is required");
  }
  if (!account) throw new TypeError("Moodle account identifier is required");

  return Object.freeze({
    sourceType: "vu_moodle",
    sourceAccount: account,
    readOnly: true,
    async read() {
      const currentUnix = Math.floor(now() / 1000);
      const activeCourses = (await client.listCourses())
        .filter((course) => !course.enddate || course.enddate >= currentUnix);
      const courseIds = activeCourses.map((course) => course.id);
      const activeCourseIds = new Set(courseIds.map(String));
      const result = courseIds.length > 0 ? await client.listAssignments(courseIds) : { courses: [] };
      const items = [];

      for (const course of result?.courses || []) {
        if (!activeCourseIds.has(String(course.id))) continue;
        for (const assignment of course.assignments || []) {
          if (assignment.cutoffdate && assignment.cutoffdate < currentUnix) continue;
          const instructions = normalizeText(assignment.intro);
          items.push({
            entityType: "academic_assignment",
            entityKey: String(assignment.id),
            payload: {
              id: assignment.id,
              courseId: course.id,
              courseName: course.fullname || course.shortname || "",
              courseModuleId: assignment.cmid || null,
              name: normalizeText(assignment.name),
              instructionsPreview: preview(instructions),
              instructionsHash: sha256(instructions),
              allowsSubmissionsFromUnix: assignment.allowsubmissionsfromdate || null,
              dueUnix: assignment.duedate || null,
              cutoffUnix: assignment.cutoffdate || null,
              modifiedUnix: assignment.timemodified || null,
              noSubmissions: Boolean(assignment.nosubmissions),
              attachments: (assignment.introattachments || []).map((file) => ({
                filename: file.filename || "",
                fileUrl: sanitizeUrl(file.fileurl),
                mimeType: file.mimetype || null,
                bytes: Number.isFinite(file.filesize) ? file.filesize : null,
              })),
            },
            evidence: {
              connector: "vu-moodle-connector",
              connectorVersion: "0.1.12",
              moodleFunction: "mod_assign_get_assignments",
              courseId: course.id,
              assignmentId: assignment.id,
            },
          });
        }
      }

      return {
        complete: true,
        cursor: { observed_unix: currentUnix, active_course_ids: courseIds },
        items,
      };
    },
  });
}

function normalizeText(value) {
  return String(value || "")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();
}

function preview(value) {
  return value.length <= MAX_PREVIEW ? value : `${value.slice(0, MAX_PREVIEW - 1).trimEnd()}…`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function sanitizeUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    url.searchParams.delete("token");
    url.searchParams.delete("wstoken");
    return url.toString();
  } catch {
    return null;
  }
}
