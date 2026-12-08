"use client";

import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { ScopePicker } from "@/components/scope-picker";
import type { ScopeChoices } from "@/lib/hopkillion/subjects";

/** The subject-or-course picker for the question list; a pick reloads the list for it. */
export function ScopeFilter({ value, choices, children }: { value: string; choices: ScopeChoices; children?: ReactNode }) {
    const router = useRouter();
    const params = useSearchParams();
    return (
        <ScopePicker
            value={value}
            choices={choices}
            onChange={(next) => {
                const q = new URLSearchParams(params);
                if (next) q.set("course", next);
                else q.delete("course");
                router.push(`/hopkillion/questions?${q}`);
            }}
        >
            {children}
        </ScopePicker>
    );
}
