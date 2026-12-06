import { currentUser } from "@/lib/auth";
import { diveState } from "@/lib/hopkillion/daily";
import { json } from "@/lib/http";

export async function GET() {
    const user = await currentUser();
    return json({ signedIn: Boolean(user), ...(await diveState(user?.id ?? null)) });
}
