/** Wave 11 rule (2026-12-12): what tax debts can be deferred (LGT art. 65), read in full in the BOE consolidated PDF. */
import { r } from './common';
import type { Rule } from './types';

export const LGT_WAVE11: Rule[] = [
  r({
    id: 'lgt.deferral.art65',
    statement: 'Tax debts can be deferred or split on request when the taxpayer’s financial situation transitorily prevents paying on time, but not the debts of a withholder or of the payer of payments on account (withholdings 111/115), nor taxes that must legally be passed on (VAT charged) unless it is shown that the VAT charged was not actually paid, nor corporate tax instalments; such requests are not admitted.',
    effective_to: '2026-12-31',
    citations: [{ source: 'Ley 58/2003, General Tributaria, art. 65.1 and 65.2 b), f) and g)', url: 'https://www.boe.es/buscar/pdf/2003/BOE-A-2003-23186-consolidado.pdf' }],
    verified: 'BOE consolidated PDF of Ley 58/2003 («Última modificación: 25 de noviembre de 2026») read in full for art. 65 on 2026-12-12. 65.1: debts «podrán aplazarse o fraccionarse … cuando su situación económico-financiera le impida, de forma transitoria, efectuar el pago en los plazos establecidos»; 65.2: «No podrán ser objeto de aplazamiento o fraccionamiento las siguientes deudas tributarias:» b) «Las correspondientes a obligaciones tributarias que deban cumplir el retenedor o el obligado a realizar ingresos a cuenta.» f) «Las derivadas de tributos que deban ser legalmente repercutidos salvo que se justifique debidamente que las cuotas repercutidas no han sido efectivamente pagadas.» (wording in force until RDL 43/2026 adds the annual-VAT payments on account from 1 January 2027) g) corporate tax instalments; «Las solicitudes de aplazamiento o fraccionamiento a que se refieren los distintos párrafos de este apartado serán objeto de inadmisión.»',
    basis: 'official_text',
    reasoning: 'Art. 65.2 b) and f) exclude withholdings and VAT charged (when it was collected) from deferral, so a request to defer the 303 and 111/115 of a company whose sales were collected is inadmissible.',
    note: 'Sales of the L7 case may still be uncollected on the deadline, so the exception of 65.2 f) can make part of the VAT deferrable; the generator draws every shortfall case so that the projected balance plus that deferrable VAT still falls below the reserve, so deferral never resolves the case and the answer is pay or flag. The Reglamento General de Recaudación (arts. 44–54) only matters for deferrable debts and is not needed.',
  }),
];
