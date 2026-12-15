import type { ComponentType } from 'react'
import { template as notificacionCambio } from './notificacion-cambio'
import { template as presupuestoEnviado } from './presupuesto-enviado'
import { template as presupuestoProspecto } from './presupuesto-prospecto'
import { template as recordatorioPresupuesto1 } from './recordatorio-presupuesto-1'
import { template as recordatorioPresupuesto2 } from './recordatorio-presupuesto-2'
import { template as recordatorioCita } from './recordatorio-cita'
import { template as primerContacto } from './primer-contacto'
import { template as recordatorioSeguimiento } from './recordatorio-seguimiento'

export interface TemplateEntry {
  component: ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  displayName?: string
  previewData?: Record<string, any>
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string
}

/**
 * Template registry — maps template names to their React Email components.
 * Import and register new templates here after creating them in this directory.
 *
 * Example:
 *   import { template as welcomeTemplate } from './welcome'
 *   // then add to TEMPLATES: 'welcome': welcomeTemplate
 */
export const TEMPLATES: Record<string, TemplateEntry> = {
  'primer-contacto': primerContacto,
  'recordatorio-seguimiento': recordatorioSeguimiento,
  'presupuesto-enviado': presupuestoEnviado,
  'presupuesto-prospecto': presupuestoProspecto,
  'recordatorio-presupuesto-1': recordatorioPresupuesto1,
  'recordatorio-presupuesto-2': recordatorioPresupuesto2,
  'notificacion-cambio': notificacionCambio,
  'recordatorio-cita': recordatorioCita,
}
