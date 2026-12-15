import { z } from 'zod'

// Avoids adding @types/node just for env access.
declare const process: { env: Record<string, string | undefined> }

const MAX_BODY_BYTES = 10_000

// Mirrors the client schema in src/components/sections/ContactSection.tsx.
// Kept here so the function has no imports from the frontend bundle.
const schema = z.object({
  nombre: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  empresa: z.string().trim().min(2).max(160),
  mensaje: z.string().trim().min(10).max(5000),
  // Honeypot: real users never see this field.
  website: z.string().optional(),
})

function json(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status })
}

async function handle(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' })
  }

  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json(403, { error: 'forbidden' })
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) {
    return json(413, { error: 'payload_too_large' })
  }

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  const parsed = schema.safeParse(payload)
  if (!parsed.success) {
    return json(400, { error: 'invalid_fields' })
  }

  const { nombre, email, empresa, mensaje, website } = parsed.data

  // Bot filled the honeypot: pretend success, send nothing.
  if (website) {
    return json(200, { ok: true })
  }

  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.CONTACT_TO
  const from = process.env.CONTACT_FROM
  if (!apiKey || !to || !from) {
    console.error('[contact] Missing RESEND_API_KEY, CONTACT_TO or CONTACT_FROM')
    return json(500, { error: 'not_configured' })
  }

  const subject = `Nueva consulta web: ${empresa}`.replace(/[\r\n]+/g, ' ')
  const text = [
    `Nombre: ${nombre}`,
    `Email: ${email}`,
    `Empresa: ${empresa}`,
    '',
    'Mensaje:',
    mensaje,
    '',
    '--',
    'Enviado desde el formulario de contacto de atlas-tecnologias.com',
  ].join('\n')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: to.split(',').map((s) => s.trim()),
      reply_to: [email],
      subject,
      text,
    }),
  })

  if (!res.ok) {
    console.error('[contact] Resend error', res.status, await res.text())
    return json(502, { error: 'send_failed' })
  }

  return json(200, { ok: true })
}

export default {
  async fetch(request: Request) {
    try {
      return await handle(request)
    } catch (err) {
      console.error('[contact] Unexpected error', err)
      return json(500, { error: 'internal' })
    }
  },
}
