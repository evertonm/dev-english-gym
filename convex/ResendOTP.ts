import { Email } from "@convex-dev/auth/providers/Email"

// Native Convex Auth OTP provider. The code is hashed, bound to the password
// account, expires after 15 minutes and is consumed only once by Convex Auth.
function generateOTP(length: number): string {
  let result = ""
  // Rejection sampling avoids modulo bias.
  while (result.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length))
    for (const byte of bytes) {
      if (byte < 250 && result.length < length) result += String(byte % 10)
    }
  }
  return result
}

export const ResendOTP = Email({
  id: "resend-otp",
  apiKey: process.env.AUTH_RESEND_KEY,
  maxAge: 60 * 15,
  async generateVerificationToken() {
    return generateOTP(8)
  },
  async sendVerificationRequest({ identifier: email, provider, token }) {
    const from = process.env.AUTH_EMAIL_FROM
    if (!provider.apiKey || !from || !/@(?:[a-z0-9-]+\.)?dev-english\.com>?$/i.test(from.trim())) {
      throw new Error("EMAIL_SERVICE_NOT_CONFIGURED")
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Confirme seu e-mail | Dev English",
        text: `Seu código de confirmação do Dev English é: ${token}\n\nVálido por 15 minutos. Digite-o no aplicativo. Não compartilhe o código. Se não solicitou o cadastro ou a confirmação, ignore este e-mail.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;color:#18243b"><h1>Dev English</h1><h2>Confirme seu e-mail</h2><p>Digite o código abaixo no aplicativo para confirmar seu endereço.</p><p style="font-size:32px;font-weight:bold;letter-spacing:5px;background:#eef2f9;padding:20px;border-radius:10px;text-align:center">${token}</p><p>O código expira em 15 minutos. Não compartilhe com ninguém.</p><p>Se não solicitou esta confirmação, ignore este e-mail.</p></div>`,
      }),
    })
    if (!res.ok) {
      console.warn("Verification email delivery request failed", res.status)
      throw new Error("EMAIL_DELIVERY_FAILED")
    }
  },
})
