// @version 1.0.0
// Proxy (formerly middleware; Next 16 proxy.ts convention) — T-20261208-007 items 2 and 3.
//
// item 2: reject a malformed percent-encoding before route matching decodes a
//   dynamic segment. Without this the decode throws below the handler and the
//   caller gets a 5xx (measured: `/api/share/%E0%A4%A` and `/wiki/%E0%A4%A`
//   both returned 500 from the production container).
//
// item 3: put the security-header baseline on *every* response, including the
//   400 above and any later 5xx. `next.config.ts` `headers()` applies to normal
//   routed responses but not to error responses generated outside that
//   pipeline (measured: the production 500 above carried no CSP/nosniff/HSTS).
//   Next copies proxy response headers onto the underlying response
//   before routing continues, so they survive a handler or router error too.
//   The baseline is duplicated on route-handler error envelopes in
//   lib/envelope.ts as a belt-and-suspenders for direct handler invocation.
import { NextResponse, type NextRequest } from "next/server";
import { hasMalformedPercentEncoding } from "./lib/request-path.ts";
import { securityHeaders, type HeaderRule } from "./lib/security-headers.ts";

const BASELINE: HeaderRule[] = securityHeaders(process.env.NODE_ENV === "production");

function withBaseline(response: Response): Response {
  for (const { key, value } of BASELINE) response.headers.set(key, value);
  return response;
}

export function proxy(request: NextRequest): Response {
  if (hasMalformedPercentEncoding(request.nextUrl.pathname)) {
    return withBaseline(
      NextResponse.json(
        {
          data: null,
          meta: {},
          error: {
            code: "invalid_path",
            message: "Malformed percent-encoding in the request path.",
          },
        },
        { status: 400 },
      ),
    );
  }
  // Headers set on the pass-through response are applied to the final response
  // by the router, including one produced by a later thrown error.
  return withBaseline(NextResponse.next());
}

export const config = {
  // Every application path. Static assets and the framework's image endpoint
  // are excluded so the header work stays off the hot asset path.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
