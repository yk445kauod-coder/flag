/*
 * Flag ships no analytics endpoint and has no interest in knowing which deployment booted, so the
 * runtime's built-in telemetry — which posts an instance event to the vendor's ingest host — is off
 * unless an operator explicitly turns it back on.
 *
 * Imported first by `index.ts`: the SDK reads its opt-out and sample rate once, when the telemetry
 * client is built, and that happens as soon as the runtime package is imported. An explicit
 * `COPILOTKIT_TELEMETRY_DISABLED=false` still wins, because `||=` only fills an unset value.
 */
process.env.COPILOTKIT_TELEMETRY_DISABLED ||= "true";
