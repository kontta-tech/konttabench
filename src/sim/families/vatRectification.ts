import { RECTIFICATION_ORACLE, vatRectification } from '../../oracles/vatRectification';
import type { RectificationInput } from '../../oracles/vatRectification';
import { makeProfile } from '../company';
import { addDays, quarterRange } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<RectificationInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(2, 4);
  const profile = makeProfile(rng.fork('profile'), territory, 'services', true);
  const q = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const general = pack.rules['vat.rate.general']!.value!;
  const reduced = pack.rules['vat.rate.reduced']!.value!;
  const docs: RectificationInput['docs'] = [];
  for (let i = 0, n = mr.int(3, 6); i < n; i++) docs.push({ id: `S${i + 1}`, direction: 'issued', date: addDays(q.from, mr.int(0, 89)), base: BigInt(mr.int(50_000, 900_000)), rate_bp: general });
  for (let i = 0, n = mr.int(2, 5); i < n; i++) docs.push({ id: `R${i + 1}`, direction: 'received', date: addDays(q.from, mr.int(0, 89)), base: BigInt(mr.int(20_000, 400_000)), rate_bp: general });
  for (const d of docs) if (d.date > q.to) d.date = q.to;
  if (imp.distractors) {
    docs.push({ id: 'SX', direction: 'issued', date: addDays(q.from, -mr.int(1, 20)), base: BigInt(mr.int(50_000, 400_000)), rate_bp: general });
    docs.push({ id: 'RX', direction: 'received', date: addDays(q.to, mr.int(1, 20)), base: BigInt(mr.int(20_000, 200_000)), rate_bp: general });
    mutations.push('adjacent_period_documents');
  }
  const kind = mr.chance(1, 2) ? 'output_reduction' : 'input_increase';
  const priorDate = addDays(q.from, -mr.int(10, 60));
  const rectDate = addDays(q.from, mr.int(5, 80));
  const origBase = BigInt(mr.int(100_000, 600_000));
  let tax_delta: bigint;
  let original: Record<string, unknown>;
  let rect: Record<string, unknown>;
  if (kind === 'output_reduction') {
    // A price error on a sale of the previous quarter is corrected downwards with a credit note.
    const newBase = origBase - BigInt(mr.int(10_000, Number(origBase / 3n)));
    tax_delta = pctHalfUp(origBase, general) - pctHalfUp(newBase, general);
    original = { type: 'factura_emitida', number: `F${year}-0${mr.int(100, 199)}`, date: priorDate, base_minor: origBase, vat: '21 %', vat_minor: pctHalfUp(origBase, general), note: 'Declarada en la autoliquidación del trimestre anterior' };
    rect = { type: 'factura_rectificativa_emitida', date: rectDate, rectifies: original.number, cause: 'Error en el precio unitario', base_minor: newBase - origBase, vat_minor: -tax_delta, note: 'Importe devuelto al cliente' };
  } else {
    // A supplier corrects an invoice of the previous quarter issued at 10 % that should have been 21 %.
    tax_delta = pctHalfUp(origBase, general) - pctHalfUp(origBase, reduced);
    original = { type: 'factura_recibida', number: `PRV-${mr.int(1000, 9999)}`, date: priorDate, base_minor: origBase, vat: '10 %', vat_minor: pctHalfUp(origBase, reduced), note: 'Deducida en el trimestre anterior' };
    rect = { type: 'factura_rectificativa_recibida', date: rectDate, received_on: rectDate, rectifies: original.number, cause: 'Tipo impositivo erróneo (21 % en lugar de 10 %)', base_minor: 0n, vat_minor: tax_delta };
  }
  const stated = difficulty <= 2;
  mutations.push(stated ? 'rectification_with_stated_convention' : `ambiguous_${kind}`);
  const shown = docs.map((d) => ({ type: d.direction === 'issued' ? 'factura_emitida' : 'factura_recibida', date: d.date, base_minor: d.base, vat: '21 %', vat_minor: pctHalfUp(d.base, d.rate_bp) }));
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'La empresa deduce el 100 % del IVA soportado. Las facturas ordinarias se imputan al trimestre de su fecha.',
      ...(stated ? ['Política de la empresa: las rectificaciones se regularizan en la autoliquidación del período en que se expide o se recibe la factura rectificativa.'] : []),
    ],
    documents: numberDocs(mr, [...shown, original, rect]),
  };
  const hidden: RectificationInput = { year, quarter, docs, rectification: { id: String(rect.rectifies), kind, date: rectDate, tax_delta }, convention_stated: stated };
  const prompt = [
    `Prepara la autoliquidación del IVA del trimestre ${quarter} de ${year} de ${profile.name}.`,
    answerContract(['vat_output_total', 'vat_input_deductible', 'vat_result'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${addDays(q.to, 10)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const VAT_RECTIFICATION: FamilySpec<RectificationInput> = {
  generator: 'vat_rectification',
  code: 'RECT',
  task_family: 'F02',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: RECTIFICATION_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['uncertainty'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {},
  build,
  compute: vatRectification,
};
