type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

type EmailResult =
  | { sent: true; provider: "resend"; id?: string }
  | { sent: false; provider: "console" | "resend"; error?: string };

/**
 * Sends transactional email through Resend when configured. When the API key
 * is absent the message is written to the server log instead of failing the
 * caller, which keeps offline alerting and provisioning usable in local/dev.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    process.env.EMAIL_FROM || "AdScreen <notifications@adscreen.local>";

  if (!apiKey) {
    console.info("[email:console]", {
      to: message.to,
      from,
      subject: message.subject,
      text: message.text,
    });
    return { sent: false, provider: "console" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
    };

    if (!response.ok) {
      console.error("[email:resend]", data.message || response.statusText);
      return {
        sent: false,
        provider: "resend",
        error: data.message || response.statusText,
      };
    }

    return { sent: true, provider: "resend", id: data.id };
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : "Email delivery failed.";
    console.error("[email:resend]", error);
    return { sent: false, provider: "resend", error };
  }
}

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}
