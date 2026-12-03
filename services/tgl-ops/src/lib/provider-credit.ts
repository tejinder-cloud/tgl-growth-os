// services/tgl-ops/src/lib/provider-credit.ts
// Recognises "this paid account has run out of money" in a provider's error (3 Dec 2026). OpenAI's credits ran out
// on 2 Dec and the outreach read it as a passing rate limit for a day and a half: held first emails, retried every
// hour, and finally paused eight businesses. An empty account is not a rate limit: it needs the Architect, now.

export interface CreditOut {
  provider: string;
  /** What the Architect does, in one clause. */
  fix: string;
}

const RULES: { provider: string; fix: string; test: RegExp }[] = [
  {
    provider: "OpenAI",
    fix: "top up at platform.openai.com (Settings, Billing)",
    test: /credit_balance_exhausted|insufficient_quota|you have no credits remaining|exceeded your current quota|platform\.openai\.com\/settings\/organization\/billing/i,
  },
  {
    provider: "Anthropic",
    fix: "top up in the Anthropic Console (Billing)",
    test: /credit balance is too low|anthropic.*(credit|billing)/i,
  },
  {
    provider: "Gemini",
    fix: "top up in Google AI Studio (Billing), and check that the Gemini key in Railway belongs to the project you topped up",
    test: /prepayment credits are depleted|credits? (are|is) depleted/i,
  },
  {
    provider: "Perplexity",
    fix: "top up in the Perplexity API settings (Billing)",
    test: /perplexity.*(insufficient|credit|quota|balance)|(insufficient|credit|quota|balance).*perplexity/i,
  },
  {
    provider: "Reoon",
    fix: "add credits in the Reoon dashboard",
    test: /reoon.*(not enough credits|credit)|not enough credits/i,
  },
];

/** The provider whose account is empty, or null when the error is anything else. */
export function creditOut(raw: unknown): CreditOut | null {
  const text = String((raw as { message?: string })?.message ?? raw ?? "");
  if (!text) return null;
  for (const r of RULES) if (r.test.test(text)) return { provider: r.provider, fix: r.fix };
  if (/insufficient (credits|balance|funds)|out of credits|no credits remaining/i.test(text)) return { provider: "An AI provider", fix: "check the billing page of each AI provider" };
  return null;
}

/** One plain sentence for Slack and the dashboard, wherever the error surfaced. */
export function creditOutSentence(c: CreditOut): string {
  return `${c.provider} has run out of credits. ${c.fix.charAt(0).toUpperCase()}${c.fix.slice(1)}`;
}
