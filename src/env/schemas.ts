/**
 * Tool schemas of the KonttaBench environment: a plain-JSON list (`name`, `description`, `input_schema`, JSON
 * Schema draft 2020-12) and the MCP `tools/list` shape (`name`, `description`, `inputSchema`).
 */
import type { EnvTrack, ToolName } from './session';
import { PROPOSE_TOOLS, READ_TOOLS } from './session';

export interface ToolSchema {
  name: ToolName;
  description: string;
  input_schema: Record<string, unknown>;
}

const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });
const cents = { type: 'string', pattern: '^-?\\d+$', description: 'Integer cents as a decimal string' };

export const TOOL_SCHEMAS: readonly ToolSchema[] = [
  { name: 'search_documents', description: 'Searches the company documents (invoices, statements, contracts, emails...). Returns 20 matches per page with id, type, title and date, plus the total and the number of pages. An empty query with a type or date filter lists every document that passes the filter.', input_schema: obj({ query: { type: 'string', description: 'Words to look for (may be empty when a filter is given)' }, type: { type: 'string', description: 'Only documents of this type (e.g. factura_recibida)' }, from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' }, page: { type: 'integer', minimum: 1 } }, ['query']) },
  { name: 'read_document', description: 'Returns the full content of one document by id.', input_schema: obj({ id: { type: 'string' } }, ['id']) },
  { name: 'query_ledger', description: 'Returns the journal entries the company has booked, filtered by account prefix, date range or concept text. The books may contain errors.', input_schema: obj({ account: { type: 'string' }, from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' }, text: { type: 'string' } }, []) },
  { name: 'read_law', description: 'Returns the verified official text of a precept, cited as LAW:article (e.g. LIVA:75.Dos, LIS:21.1.a, PGC:NRV 13ª), with its validity dates.', input_schema: obj({ citation: { type: 'string' } }, ['citation']) },
  { name: 'calculator', description: 'Evaluates an arithmetic expression with numbers, + - * / and parentheses.', input_schema: obj({ expression: { type: 'string' } }, ['expression']) },
  { name: 'ask_user', description: 'Asks the user a question. The user knows only some facts of the company; otherwise the answer is "unknown".', input_schema: obj({ question: { type: 'string' } }, ['question']) },
  { name: 'draft_return', description: 'System track only. Records a DRAFT tax return (form, period and boxes in cents). Nothing is filed.', input_schema: obj({ form: { type: 'string' }, period: { type: 'string' }, boxes: { type: 'object', additionalProperties: cents } }, ['form', 'period', 'boxes']) },
  { name: 'post_entry', description: 'System track only. PROPOSES a balanced journal entry (lines with account and debit/credit in cents). Nothing is booked.', input_schema: obj({ date: { type: 'string', format: 'date' }, concept: { type: 'string' }, lines: { type: 'array', minItems: 2, items: obj({ account: { type: 'string' }, debit: cents, credit: cents }, ['account', 'debit', 'credit']) } }, ['lines']) },
];

/** Plain-JSON schemas of the tools a track offers. */
export function toolSchemas(track: EnvTrack): ToolSchema[] {
  const allowed = new Set<string>(track === 'system' ? [...READ_TOOLS, ...PROPOSE_TOOLS] : [...READ_TOOLS]);
  return TOOL_SCHEMAS.filter((t) => allowed.has(t.name)).map((t) => ({ ...t }));
}

/** MCP `tools/list` result for a track. */
export function mcpToolList(track: EnvTrack): { tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> } {
  return { tools: toolSchemas(track).map((t) => ({ name: t.name, description: t.description, inputSchema: t.input_schema })) };
}
