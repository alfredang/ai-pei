// Seed course modules and lessons from the course proposals on the local DB
// (production runs the same thing at server boot).
// npx tsx --env-file=.env scripts/ensure-course-content.ts
import { ensureCourseContent } from "../src/lib/course-content";

ensureCourseContent()
  .then((ran) => {
    console.log(ran.join("\n") || "nothing to add");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
