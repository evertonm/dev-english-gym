// Extra questions by level (A2, B1, B2, C1, C2, US), in the same shape as lesson questions.
import { BANK_A2, BANK_B1 } from './bank-a'
import { BANK_B2, BANK_C1, BANK_C2, BANK_US } from './bank-b'
import type { BankQ } from './bank-a'

const toQ = (b: BankQ) => Object.assign([b[0], b[1]], { why: b[2] })
export const BANK: any[][] = [BANK_A2, BANK_B1, BANK_B2, BANK_C1, BANK_C2, BANK_US].map((l) => l.map(toQ))

export { seeded } from './random'
