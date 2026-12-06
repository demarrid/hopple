// Applies migrations and syncs the hopkillion seed bank, then exits.
// Runs before each production build; locally the dev server does this itself.
import { db } from "@/lib/db";

db()
    .then(() => {
        console.log("[migrate] database is up to date");
        process.exit(0);
    })
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
