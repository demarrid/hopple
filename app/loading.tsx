import { LoadingBar } from "@/components/ui";

export default function Loading() {
    return (
        <>
            <div className="route-loading" aria-hidden>
                <span />
            </div>
            <LoadingBar />
        </>
    );
}
