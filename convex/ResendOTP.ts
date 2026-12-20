import { Email } from "@convex-dev/auth/providers/Email";

// Only the backend reads the Resend credential and verified sender.
export function emailConfigured() {
  return Boolean(process.env.AUTH_RESEND_KEY?.trim() && process.env.AUTH_EMAIL_FROM?.trim())
}

export async function sendTransactionalEmail(to: string, subject: string, text: string, idempotencyKey?: string) {
  if (!emailConfigured()) throw new Error("EMAIL_NOT_CONFIGURED")
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: process.env.AUTH_EMAIL_FROM, to: [to], subject, text }),
  })
  if (!res.ok) throw new Error(`EMAIL_SEND_FAILED (${res.status})`)
}

// Uniformly distributed 8 decimal digits; reject bytes that would bias modulo 10.
export function generateOTP(): string {
  let result = ""
  while (result.length < 8) {
    const bytes = crypto.getRandomValues(new Uint8Array(8))
    for (const byte of bytes) {
      if (byte < 250) result += String(byte % 10)
      if (result.length === 8) break
    }
  }
  return result
}

// Separate provider IDs prevent a reset code from being used as a confirmation code.
// Email() binds the short verification code to the email supplied by the client.
export const ResendOTP = Email({
  id: "resend-confirm-email",
  maxAge: 60 * 15,
  async generateVerificationToken() { return generateOTP() },
  async sendVerificationRequest({ identifier, token }) {
    await sendTransactionalEmail(identifier, "Confirme seu e-mail | Dev English",
      `Seu código de confirmação é: ${token}\n\nDigite-o no Dev English. Ele é válido por 15 minutos e só pode ser usado uma vez.\nNão compartilhe este código. Se não foi você quem solicitou, ignore este e-mail.`)
  },
})

export const ResendPasswordReset = Email({
  id: "resend-reset-password",
  maxAge: 60 * 15,
  async generateVerificationToken() { return generateOTP() },
  async sendVerificationRequest({ identifier, token }) {
    await sendTransactionalEmail(identifier, "Redefinição de senha | Dev English",
      `Seu código para redefinir a senha é: ${token}\n\nDigite-o no Dev English. Ele é válido por 15 minutos e só pode ser usado uma vez.\nNão compartilhe este código. Se não foi você quem solicitou, ignore este e-mail.`)
  },
})
