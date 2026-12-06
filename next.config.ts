import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    // PGlite ships a WASM build and pg has optional native bindings; both are
    // happier loaded by Node than bundled.
    serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default nextConfig;
