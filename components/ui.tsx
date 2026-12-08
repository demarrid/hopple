"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";

import { createPortal } from "react-dom";

import { PendingBar } from "@/components/pending-bar";

/**
 * The site's own controls: buttons, text fields, a dropdown, loading bars and
 * an inline confirm. Everything interactive goes through these so the whole
 * site moves and looks the same.
 */

/**
 * Keeps the browser and password managers from dropping their saved-entry
 * dropdowns over our fields. Spread it on any text input; a caller can still
 * pass its own autoComplete after it.
 */
export const noAutofill = {
    autoComplete: "off",
    "data-1p-ignore": "true",
    "data-lpignore": "true",
    "data-bwignore": "true",
    "data-form-type": "other",
} as const;

type Variant = "primary" | "secondary" | "ghost" | "danger" | "link";
type Size = "sm" | "md" | "lg";

function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
    return ["btn", `btn-${variant}`, `btn-${size}`, extra].filter(Boolean).join(" ");
}

export function Button({
    variant,
    size,
    loading,
    className,
    children,
    disabled,
    type = "button",
    ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
    return (
        <button {...rest} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
            {loading && <span className="btn-spinner" aria-hidden />}
            <span className="btn-label">{children}</span>
        </button>
    );
}

export function ButtonLink({
    variant,
    size,
    className,
    children,
    ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
    return (
        <Link {...rest} className={buttonClass(variant, size, className)}>
            {children}
            <PendingBar />
        </Link>
    );
}

export function TextField({
    label,
    hint,
    error,
    big,
    className,
    id,
    ...rest
}: ComponentProps<"input"> & { label?: ReactNode; hint?: ReactNode; error?: ReactNode; big?: boolean }) {
    const auto = useId();
    const fieldId = id ?? auto;
    return (
        <div className={["field", error ? "has-error" : "", className].filter(Boolean).join(" ")}>
            {label && <label htmlFor={fieldId}>{label}</label>}
            <input type="text" {...noAutofill} {...rest} id={fieldId} className={`input ${big ? "input-big" : ""}`} />
            {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
        </div>
    );
}

export function TextArea({ label, hint, className, id, ...rest }: ComponentProps<"textarea"> & { label?: ReactNode; hint?: ReactNode }) {
    const auto = useId();
    const fieldId = id ?? auto;
    return (
        <div className={["field", className].filter(Boolean).join(" ")}>
            {label && <label htmlFor={fieldId}>{label}</label>}
            <textarea {...noAutofill} {...rest} id={fieldId} className="input textarea" />
            {hint && <p className="field-hint">{hint}</p>}
        </div>
    );
}

export type Option<V extends string | number> = {
    value: V;
    label: ReactNode;
    hint?: ReactNode;
    /** Draw a rule above this option, to start a new group. */
    divider?: boolean;
};

/**
 * A text field with a suggestion menu under it, drawn like the site's
 * dropdown. Arrows move through suggestions, Enter picks the highlighted one
 * (or submits what was typed), Escape closes the menu. Submitting is up to
 * the caller: `onSubmit` gets the typed text or the picked option's value.
 */
export function Combobox({
    value,
    onChange,
    options,
    onSubmit,
    label,
    hint,
    error,
    big,
    busy,
    placeholder,
    autoFocus,
    inputRef,
    className,
}: {
    value: string;
    onChange: (text: string) => void;
    options: Option<string>[];
    onSubmit: (text: string) => void;
    label?: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    big?: boolean;
    /** Read-only while the caller is working: disabling would drop focus. */
    busy?: boolean;
    placeholder?: string;
    autoFocus?: boolean;
    inputRef?: Ref<HTMLInputElement>;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const fieldId = useId();
    const listId = useId();
    const showing = open && options.length > 0;

    function pick(text: string) {
        setOpen(false);
        setActive(-1);
        onSubmit(text);
    }

    function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) setOpen(true);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((a) => Math.max(-1, Math.min(options.length - 1, a + step)));
        } else if (e.key === "Enter") {
            e.preventDefault();
            const option = showing && active >= 0 ? options[active] : undefined;
            pick(option ? option.value : value);
        } else if (e.key === "Escape") {
            setOpen(false);
            setActive(-1);
        }
    }

    return (
        <div className={["field", "combobox", error ? "has-error" : "", className].filter(Boolean).join(" ")}>
            {label && <label htmlFor={fieldId}>{label}</label>}
            <div className="combobox-box">
                <input
                    ref={inputRef}
                    id={fieldId}
                    type="text"
                    role="combobox"
                    aria-expanded={showing}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
                    aria-busy={busy || undefined}
                    className={`input ${big ? "input-big" : ""}`}
                    value={value}
                    placeholder={placeholder}
                    autoFocus={autoFocus}
                    {...noAutofill}
                    autoCapitalize="off"
                    spellCheck={false}
                    readOnly={busy}
                    onChange={(e) => {
                        onChange(e.target.value);
                        setOpen(true);
                        setActive(-1);
                    }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setOpen(false)}
                    onKeyDown={onKeyDown}
                />
                {busy && <span className="btn-spinner combobox-spinner" aria-hidden />}
                <ul id={listId} role="listbox" className={`select-menu ${showing ? "open" : ""}`} aria-hidden={!showing}>
                    {options.map((o, i) => (
                        <li
                            key={o.value}
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            className={i === active ? "active" : ""}
                            onPointerEnter={() => setActive(i)}
                            onPointerDown={(e) => e.preventDefault()}
                            onClick={() => pick(o.value)}
                        >
                            <span>{o.label}</span>
                            {o.hint && <small>{o.hint}</small>}
                        </li>
                    ))}
                </ul>
            </div>
            {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
        </div>
    );
}

/**
 * A dropdown that looks like the rest of the site. Keyboard: arrows move,
 * Enter or Space picks, Escape closes, typing jumps to a matching option.
 * Give it `name` and it also submits with a plain form.
 */
export function Select<V extends string | number>({
    value,
    options,
    onChange,
    name,
    label,
    placeholder = "Choose…",
    width,
    submitOnChange,
}: {
    value: V;
    options: Option<V>[];
    onChange?: (value: V) => void;
    name?: string;
    label?: ReactNode;
    placeholder?: string;
    width?: number | string;
    /** Submit the surrounding form when the value changes (for GET filter forms). */
    submitOnChange?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [current, setCurrent] = useState(value);
    const root = useRef<HTMLDivElement>(null);
    const hidden = useRef<HTMLInputElement>(null);
    const listId = useId();
    const labelId = useId();
    const typed = useRef({ text: "", at: 0 });

    useEffect(() => setCurrent(value), [value]);
    const index = Math.max(0, options.findIndex((o) => o.value === current));
    const selected = options.find((o) => o.value === current);

    useEffect(() => {
        if (!open) return;
        const close = (e: PointerEvent) => {
            if (!root.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", close);
        return () => document.removeEventListener("pointerdown", close);
    }, [open]);

    function pick(i: number) {
        const option = options[i];
        if (!option) return;
        setCurrent(option.value);
        setOpen(false);
        onChange?.(option.value);
        if (submitOnChange && hidden.current) {
            hidden.current.value = String(option.value);
            hidden.current.form?.requestSubmit();
        }
    }

    function openAt(i: number) {
        setActive(i);
        setOpen(true);
    }

    function onKeyDown(e: React.KeyboardEvent) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            if (!open) return openAt(index);
            setActive((a) => (a + step + options.length) % options.length);
        } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open) pick(active);
            else openAt(index);
        } else if (e.key === "Escape" || e.key === "Tab") {
            setOpen(false);
        } else if (e.key.length === 1 && /\S/.test(e.key)) {
            const now = Date.now();
            typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
            const hit = options.findIndex((o) => String(typeof o.label === "string" ? o.label : o.value).toLowerCase().startsWith(typed.current.text));
            if (hit >= 0) (open ? setActive(hit) : pick(hit));
        }
    }

    return (
        <div className="select" ref={root} style={width !== undefined ? { width } : undefined}>
            {label && (
                <label id={labelId} onClick={() => openAt(index)}>
                    {label}
                </label>
            )}
            {name && <input ref={hidden} type="hidden" name={name} value={String(current)} />}
            <button
                type="button"
                className={`select-trigger ${open ? "open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                aria-labelledby={label ? labelId : undefined}
                onClick={() => (open ? setOpen(false) : openAt(index))}
                onKeyDown={onKeyDown}
            >
                <span className={selected ? "" : "placeholder"}>{selected?.label ?? placeholder}</span>
                <svg className="select-chevron" viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                    <path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            <ul id={listId} role="listbox" className={`select-menu ${open ? "open" : ""}`} aria-hidden={!open}>
                {options.map((o, i) => (
                    <li
                        key={String(o.value)}
                        role="option"
                        aria-selected={o.value === current}
                        className={[i === active && "active", o.divider && "divider"].filter(Boolean).join(" ") || undefined}
                        onPointerEnter={() => setActive(i)}
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={() => pick(i)}
                    >
                        <span>{o.label}</span>
                        {o.hint && <small>{o.hint}</small>}
                        {/* Always there, hidden unless picked, so the menu's width never depends on the pick. */}
                        <svg
                            viewBox="0 0 16 16"
                            width="14"
                            height="14"
                            aria-hidden
                            className="select-check"
                            style={o.value === current ? undefined : { visibility: "hidden" }}
                        >
                            <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** An indeterminate loading bar, with an optional line under it. */
export function LoadingBar({ label, className }: { label?: ReactNode; className?: string }) {
    return (
        <div className={["loading", className].filter(Boolean).join(" ")} role="status" aria-live="polite">
            <div className="loading-bar">
                <span />
            </div>
            {label && <p className="loading-label">{label}</p>}
        </div>
    );
}

const COLD_START_NOTE = "First game in a while? The server is waking up, which can take a few seconds.";

/**
 * Dims the whole screen with a progress bar over it, for a wait the player
 * should notice: the bar creeps most of the way, and after a moment a note
 * says why it might be slow (a server waking from a cold start).
 */
export function LoadingOverlay({ label, slowNote = COLD_START_NOTE }: { label: ReactNode; slowNote?: ReactNode }) {
    const [mounted, setMounted] = useState(false);
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        setMounted(true);
        const t = setTimeout(() => setSlow(true), 2500);
        return () => clearTimeout(t);
    }, []);
    if (!mounted) return null;
    return createPortal(
        <div className="loading-overlay" role="status" aria-live="polite">
            <div className="loading-overlay-box">
                <p className="loading-label">{label}</p>
                <div className="loading-bar progress">
                    <span />
                </div>
                <p className={`loading-note ${slow && slowNote ? "" : "hidden"}`}>{slowNote}</p>
            </div>
        </div>,
        document.body,
    );
}

/**
 * A button that asks "are you sure?" in place instead of a browser dialog:
 * the first press opens a small confirm strip, the second does it.
 */
export function ConfirmButton({
    children,
    question,
    confirmLabel,
    cancelLabel = "Cancel",
    onConfirm,
    variant = "ghost",
    size,
}: {
    children: ReactNode;
    question: ReactNode;
    confirmLabel: ReactNode;
    cancelLabel?: ReactNode;
    onConfirm: () => void | Promise<void>;
    variant?: Variant;
    size?: Size;
}) {
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const yes = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (asking) yes.current?.focus();
    }, [asking]);
    if (!asking) {
        return (
            <Button variant={variant} size={size} onClick={() => setAsking(true)}>
                {children}
            </Button>
        );
    }
    return (
        <div className="confirm" role="alertdialog" aria-label={typeof question === "string" ? question : undefined} onKeyDown={(e) => e.key === "Escape" && setAsking(false)}>
            <span>{question}</span>
            <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
                {cancelLabel}
            </Button>
            <Button
                ref={yes}
                variant="danger"
                size="sm"
                loading={busy}
                onClick={async () => {
                    setBusy(true);
                    try {
                        await onConfirm();
                    } finally {
                        setBusy(false);
                        setAsking(false);
                    }
                }}
            >
                {confirmLabel}
            </Button>
        </div>
    );
}
