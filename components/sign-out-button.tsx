"use client";

export function SignOutButton() {
    return (
        <button
            className="ghost"
            onClick={async () => {
                await fetch("/api/auth/signout", { method: "POST" });
                window.location.href = "/";
            }}
        >
            Sign out
        </button>
    );
}
