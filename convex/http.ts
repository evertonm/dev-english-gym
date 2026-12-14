import { httpRouter } from "convex/server"
import { auth } from "./auth"
import { registerRoutes } from '@convex-dev/stripe'
import { components } from './_generated/api'
import { STRIPE_API_VERSION } from './billingAccess'
import { handlePaidInvoice } from './billing'

const http = httpRouter()

auth.addHttpRoutes(http)
registerRoutes(http, components.stripe, { webhookPath: '/stripe/webhook', apiVersion: STRIPE_API_VERSION, events: { 'invoice.paid': handlePaidInvoice } })

export default http
