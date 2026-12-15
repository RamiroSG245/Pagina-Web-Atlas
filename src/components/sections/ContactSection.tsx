import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { Lock } from 'lucide-react'
import { FaInstagram, FaLinkedinIn, FaWhatsapp } from 'react-icons/fa6'
import SectionLabel from '../ui/SectionLabel'
import ShinyButton from '../ui/ShinyButton'
import { CommissioningChecklist, SubmitButton, type SubmitStatus } from '../contact/SubmitFeedback'
import { fadeUp, slideFromRight, staggerContainer } from '../../lib/animations'

const schema = z.object({
  nombre: z.string().min(2, 'Ingresá tu nombre completo'),
  email: z.string().min(1, 'El email es requerido').email('Email inválido'),
  empresa: z.string().min(2, 'Ingresá el nombre de tu empresa'),
  mensaje: z.string().min(10, 'El mensaje debe tener al menos 10 caracteres'),
  website: z.string().optional(),
})

type ContactFormData = z.infer<typeof schema>

const contactInfo = [
  { icon: 'phone_in_talk', text: '+54 9 2974 61-8990' },
  { icon: 'alternate_email', text: 'jorge.segovia@atlas-tecnologias.com' },
  { icon: 'location_on', text: 'Comodoro Rivadavia, Patagonia, Argentina' },
]

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-1.5 text-xs text-error"
    >
      {message}
    </motion.p>
  )
}

export default function ContactSection() {
  const [success, setSuccess] = useState(false)
  const [sendError, setSendError] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: ContactFormData) => {
    setSendError(false)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setSuccess(true)
    } catch {
      setSendError(true)
    }
  }

  const startOver = () => {
    reset()
    setSuccess(false)
    setSendError(false)
  }

  const status: SubmitStatus = success ? 'sent' : isSubmitting ? 'sending' : 'idle'

  return (
    <section id="contacto" className="py-20 md:py-32 bg-surface-container-lowest">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid lg:grid-cols-5 gap-12 lg:gap-16">
          {/* Info — stagger */}
          <motion.div
            className="lg:col-span-2"
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-80px' }}
          >
            <motion.div variants={fadeUp}>
              <SectionLabel>INICIEMOS TU PROYECTO</SectionLabel>
              <h2 className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter mb-8">
                Hablemos
              </h2>
              <p className="text-on-surface-variant mb-8 md:mb-12 leading-relaxed">
                Nuestro equipo está listo para asesorarte. Contáctanos para
                coordinar una evaluación técnica de tus procesos industriales.
              </p>
            </motion.div>

            <motion.div variants={staggerContainer} className="space-y-6">
              {contactInfo.map((item) => (
                <motion.div
                  key={item.icon}
                  variants={fadeUp}
                  className="flex items-center gap-4"
                >
                  <span className="material-symbols-outlined text-primary">
                    {item.icon}
                  </span>
                  <span className="text-on-surface font-medium text-sm">
                    {item.text}
                  </span>
                </motion.div>
              ))}
            </motion.div>

            <motion.div variants={fadeUp} className="mt-8 md:mt-12 flex gap-4">
              <ShinyButton
                href="https://www.instagram.com/atlastecnologias/?hl=es"
                ariaLabel="Instagram de Atlas Tecnologías"
                variant="red"
                icon={<FaInstagram size={22} className="text-rose-400" />}
              />
              <ShinyButton
                href="https://www.linkedin.com/in/jorge-s-58a6a156/"
                ariaLabel="LinkedIn de Jorge Segovia"
                variant="indigo"
                icon={<FaLinkedinIn size={22} className="text-indigo-400" />}
              />
              <ShinyButton
                href="https://wa.me/5492974618990"
                ariaLabel="WhatsApp de Atlas Tecnologías"
                variant="green"
                icon={<FaWhatsapp size={22} className="text-green-400" />}
              />
            </motion.div>
          </motion.div>

          {/* Form — slides from right */}
          <motion.div
            className="lg:col-span-3"
            variants={slideFromRight}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-80px' }}
          >
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="bg-surface-container p-5 sm:p-8 md:p-12 border border-outline-variant/30 rounded-xl"
            >
              <fieldset disabled={success} className="space-y-5 sm:space-y-6 disabled:opacity-70">
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <label htmlFor="nombre" className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">
                      Nombre Completo
                    </label>
                    <input
                      {...register('nombre')}
                      id="nombre"
                      type="text"
                      autoComplete="name"
                      className={`w-full bg-surface-container-lowest border ${
                        errors.nombre
                          ? 'border-error'
                          : 'border-outline-variant/30'
                      } focus:border-primary focus:ring-1 focus:ring-primary/50 transition-all px-4 py-3 text-on-surface rounded-sm outline-none`}
                    />
                    <FieldError message={errors.nombre?.message} />
                  </div>
                  <div>
                    <label htmlFor="email" className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">
                      Email Corporativo
                    </label>
                    <input
                      {...register('email')}
                      id="email"
                      type="email"
                      autoComplete="email"
                      className={`w-full bg-surface-container-lowest border ${
                        errors.email
                          ? 'border-error'
                          : 'border-outline-variant/30'
                      } focus:border-primary focus:ring-1 focus:ring-primary/50 transition-all px-4 py-3 text-on-surface rounded-sm outline-none`}
                    />
                    <FieldError message={errors.email?.message} />
                  </div>
                </div>

                <div>
                  <label htmlFor="empresa" className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">
                    Empresa
                  </label>
                  <input
                    {...register('empresa')}
                    id="empresa"
                    type="text"
                    autoComplete="organization"
                    className={`w-full bg-surface-container-lowest border ${
                      errors.empresa
                        ? 'border-error'
                        : 'border-outline-variant/30'
                    } focus:border-primary focus:ring-1 focus:ring-primary/50 transition-all px-4 py-3 text-on-surface rounded-sm outline-none`}
                  />
                  <FieldError message={errors.empresa?.message} />
                </div>

                <div>
                  <label htmlFor="mensaje" className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">
                    Mensaje / Requerimiento
                  </label>
                  <textarea
                    {...register('mensaje')}
                    id="mensaje"
                    rows={4}
                    className={`w-full bg-surface-container-lowest border ${
                      errors.mensaje
                        ? 'border-error'
                        : 'border-outline-variant/30'
                    } focus:border-primary focus:ring-1 focus:ring-primary/50 transition-all px-4 py-3 text-on-surface rounded-sm outline-none resize-none`}
                  />
                  <FieldError message={errors.mensaje?.message} />
                </div>

                {/* Honeypot: hidden from people and assistive tech, bots tend to fill it */}
                <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                  <label htmlFor="website">Website</label>
                  <input {...register('website')} id="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
              </fieldset>

              <div className="mt-5 sm:mt-6">
                <SubmitButton status={status} />
              </div>

              <div aria-live="polite" className="mt-4">
                {sendError && (
                  <p role="alert" className="flex items-start gap-2 text-sm text-error">
                    <span className="material-symbols-outlined text-lg leading-5" aria-hidden="true">
                      error
                    </span>
                    <span>
                      No pudimos enviar tu mensaje. Intentá de nuevo o escribinos a{' '}
                      <a href="mailto:jorge.segovia@atlas-tecnologias.com" className="underline underline-offset-2">
                        jorge.segovia@atlas-tecnologias.com
                      </a>
                      .
                    </span>
                  </p>
                )}
                {success && (
                  <div className="pt-2 space-y-5">
                    <CommissioningChecklist />
                    <button
                      type="button"
                      onClick={startOver}
                      className="text-xs font-bold uppercase tracking-widest text-on-surface-variant underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                    >
                      Enviar otro mensaje
                    </button>
                  </div>
                )}
              </div>

              {!success && (
                <p className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant mt-3">
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Tus datos están protegidos. Nos pondremos en contacto en menos de 24 horas.
                </p>
              )}
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
