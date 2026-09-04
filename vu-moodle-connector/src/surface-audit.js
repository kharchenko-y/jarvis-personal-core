const AUDITS = {
  forum_replies: {
    status: "rejected_semantic_write_risk",
    providerDeclaredType: "read",
    functions: ["mod_forum_get_discussion_posts"],
    reviewedAgainst: "Moodle 5.2 stable mod/forum/db/services.php + mod/forum/externallib.php",
    note: "Moodle declares the function as read, but get_discussion_posts may mark returned posts as read when forum tracking is enabled. Jarvis must not allowlist it under the strict no-provider-write policy.",
  },
  calendar_action_events: {
    status: "provider_declared_read_pending_review",
    providerDeclaredType: "read",
    functions: ["core_calendar_get_action_events_by_timesort"],
    reviewedAgainst: "Moodle 5.2 stable lib/db/services.php",
    note: "Provider service metadata declares the function read. Implementation/return-shape side-effect audit is still required before allowlisting.",
  },
  calendar_upcoming_view: {
    status: "provider_declared_read_pending_review",
    providerDeclaredType: "read",
    functions: ["core_calendar_get_calendar_upcoming_view"],
    reviewedAgainst: "Moodle 5.2 stable lib/db/services.php",
    note: "Provider service metadata declares the function read. Implementation/return-shape side-effect audit is still required before allowlisting.",
  },
  resource_files: {
    status: "audited_safe_read",
    providerDeclaredType: "read",
    functions: ["mod_resource_get_resources_by_courses"],
    reviewedAgainst: "Moodle 5.2 stable mod/resource/db/services.php + mod/resource/classes/external.php",
    note: "Getter validates visible courses, enumerates visible Resource instances and content file metadata; it does not call the Resource view/event/completion path.",
  },
  pages: {
    status: "audited_safe_read",
    providerDeclaredType: "read",
    functions: ["mod_page_get_pages_by_courses"],
    reviewedAgainst: "Moodle 5.2 stable mod/page/db/services.php + mod/page/classes/external.php",
    note: "Getter validates visible courses and formats Page content/files; it does not call page_view or trigger completion/view events.",
  },
  urls: {
    status: "audited_safe_read",
    providerDeclaredType: "read",
    functions: ["mod_url_get_urls_by_courses"],
    reviewedAgainst: "Moodle 5.2 stable mod/url/db/services.php + mod/url/classes/external.php",
    note: "Getter validates visible courses and returns URL activity metadata; it does not call url_view or trigger completion/view events.",
  },
  labels: {
    status: "audited_safe_read",
    providerDeclaredType: "read",
    functions: ["mod_label_get_labels_by_courses"],
    reviewedAgainst: "Moodle 5.2 stable mod/label/db/services.php + mod/label/classes/external.php",
    note: "Getter validates visible courses and returns formatted Label content without a view/event mutation path.",
  },
  books: {
    status: "audited_safe_read",
    providerDeclaredType: "read",
    functions: ["mod_book_get_books_by_courses"],
    reviewedAgainst: "Moodle 5.2 stable mod/book/db/services.php + mod/book/classes/external.php",
    note: "Getter validates visible courses and returns Book instance metadata; unlike view_book it does not trigger module/chapter viewed events.",
  },
};

export const MOODLE_SURFACE_AUDITS = Object.freeze(Object.fromEntries(
  Object.entries(AUDITS).map(([id, audit]) => [id, Object.freeze({
    ...audit,
    functions: Object.freeze([...audit.functions]),
  })]),
));

export function getMoodleSurfaceAudit(surfaceId) {
  const audit = MOODLE_SURFACE_AUDITS[surfaceId];
  if (audit) return audit;
  return Object.freeze({
    status: "not_audited",
    providerDeclaredType: null,
    functions: Object.freeze([]),
    reviewedAgainst: null,
    note: "This maximum-context surface has not yet completed a Jarvis side-effect and privacy audit.",
  });
}
