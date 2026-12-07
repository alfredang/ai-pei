// Provision the LMS tables on the local DB (prod uses POST /api/admin/sync/migrate).
// npx tsx --env-file=.env scripts/ensure-lms.ts
import { ensureLmsTables } from "../src/lib/ensure-lms-tables";

ensureLmsTables()
  .then((ran) => {
    console.log(ran.join("\n"));
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
