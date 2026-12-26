import nodemailer from 'nodemailer'

interface SystemEmail {
  to: string
  subject: string
  text: string
}

function getEmailConfig() {
  const config = useRuntimeConfig()
  if (!config.smtpHost || !config.smtpPort || !config.smtpUser || !config.smtpPassword || !config.smtpFrom) {
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  return config
}

export function ensureEmailConfigured() {
  getEmailConfig()
}

export async function sendSystemEmail(message: SystemEmail) {
  const config = getEmailConfig()

  const transport = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPassword
    }
  })

  await transport.sendMail({
    from: config.smtpFrom,
    to: message.to,
    subject: message.subject,
    text: message.text
  })
}
