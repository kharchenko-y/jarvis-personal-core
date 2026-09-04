# Moodle Maximum-Context Content Wave 1 — Runtime Summary

Date: 2026-09-04  
Windows runtime baseline for the implementation: `b171f85373005bd2866e76f208cf19f2c384b954`  
Connector package during live proofs: `vu-moodle-connector 0.1.12`

## Result

All five first-wave Moodle content surfaces completed the full lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

| Surface | Moodle function | Runtime result | Current count |
| --- | --- | --- | ---: |
| Resources | `mod_resource_get_resources_by_courses` | verified | 47 |
| Pages | `mod_page_get_pages_by_courses` | verified empty | 0 |
| URLs | `mod_url_get_urls_by_courses` | verified | 20 |
| Labels | `mod_label_get_labels_by_courses` | verified empty | 0 |
| Books | `mod_book_get_books_by_courses` | verified empty | 0 |

Total provider-backed material facts in Wave 1: **67**.

## Course distribution

- Arqus Plurilingualism Module, course 811: **22 Resources**.
- Creation of Information Systems on the Basis of Team Work, course 1204: **25 Resources + 2 URLs = 27 Wave-1 material facts**.
- Mobile Applications Development Techniques, course 1543: **18 URLs**.
- The other four active courses are verified empty across these five specific Wave-1 surfaces at the last provider reads.

Verified-empty only means no visible instances of these five Moodle module types. It does not imply a course has no assignments, forums, quizzes, SCORM/H5P, Lessons, Feedback, Database activities, files embedded through other module types, Teams content, email context or other future Maximum-Context surfaces.

## Final World State after Books proof

- runs: 27
- events: 343
- checkpoints: 13
- current entities: 298
- projection scopes: 13
- scope commits: 20
- stale scopes: 0
- active locks: 0
- replay matched: true
- replay digest: `502d0d1581611ffc8a31fad13b2ae43603483e36a29db9c6c20573a49c1a8415`
- parent operation mode restored to `halt`
- parent network permission restored to `false`

The material coverage read model reported:

- `state = fresh`
- `verifiedSurfaces = 5`
- `uninitializedSurfaces = 0`
- `runtimeDeniedSurfaces = 0`
- `limitations = []`

## Epistemic result

Wave 1 provides a concrete proof of the Jarvis rule:

**verified empty is knowledge; uninitialized is uncertainty.**

Pages, Labels and Books each produced a new authoritative empty scope/checkpoint/scope commit without inventing observation events or current entities. Resources and URLs produced durable facts with replayable provenance.

## Next step

Build course-centric context over these proven surfaces, then expand in small audited waves. The next recommended Moodle surface group remains bounded and privacy-conscious: H5P discovery, SCORM structure, Feedback structure, Database schema and Choice metadata/options. Calendar remains a separate integration package because actionable-event coverage, standard Calendar coverage, pagination and redaction have distinct semantics.