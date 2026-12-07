import type { Metadata } from "next";

import { Room } from "./room";

export const metadata: Metadata = { title: "Room · Wormparty" };

export default async function RoomPage({ params }: PageProps<"/wormparty/[code]">) {
    const { code } = await params;
    return (
        <div className="wrap wide">
            <Room code={code.toUpperCase()} />
        </div>
    );
}
