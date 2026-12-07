// While a page loads: a thin bar across the top, nothing else. Pages show
// their own loading state once they are on screen, so one bar at a time.
export default function Loading() {
    return (
        <div className="route-loading" aria-hidden>
            <span />
        </div>
    );
}
